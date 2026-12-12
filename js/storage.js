/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/storage.js
 * Descripción: Capa de almacenamiento dual desacoplada para MIS NOTAS v2.0:
 *              1) File System Access API (carpeta local / OneDrive con un JSON
 *                 por nota, `categorias.json`, `configuracion.json` y `backups/`).
 *              2) IndexedDB (`MisNotasRecoveryDB`) como copia espejo rápida y
 *                 almacén de recuperación ante desconexión o errores de disco.
 * Responsabilidades:
 *   - Conectar carpeta de datos con `window.showDirectoryPicker`.
 *   - Crear automáticamente subcarpetas `notas/` y `backups/`.
 *   - Detectar conflictos de modificación externa comparando `lastModified`
 *     antes de sobrescribir `<nota-id>.json`, guardando copia de conflicto
 *     `<nota-id>_conflicto_<timestamp>.json` y notificando vía bus de eventos.
 *   - Mantener respaldo espejo en IndexedDB (`MisNotasRecoveryDB`).
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.Migrations
 * Namespace destino: window.MisNotas.Storage
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Storage';

  var IDB_NAME = 'MisNotasRecoveryDB';
  var IDB_VERSION = 1;
  var STORE_NOTES = 'notes';
  var STORE_META = 'meta';

  var FILE_SETTINGS = 'configuracion.json';
  var FILE_CATEGORIES = 'categorias.json';
  var DIR_NOTES = 'notas';
  var DIR_BACKUPS = 'backups';
  var CONFLICT_TOLERANCE_MS = 1000;
  var LAST_FOLDER_STORAGE_KEY = 'mis_notas_v2_last_folder';

  /** Estado de conexión File System Access API */
  var fsState = {
    rootHandle: null,
    notesDirHandle: null,
    backupsDirHandle: null,
    folderName: '',
    pendingHandle: null
  };

  /** Mapa de último `lastModified` conocido por archivo de nota en disco */
  var fileLastModifiedMap = Object.create(null);

  /** Registro en sesión de conflictos detectados */
  var conflictLog = [];

  /** Instancia abierta de IndexedDB */
  var idbInstance = null;

  /* ==========================================================================
   * [02_UTILIDADES_INTERNAS]
   * ========================================================================== */

  /* [02.1_HELPERS_SEGURIDAD_Y_TIEMPO] */
  function sanitizeFilename(rawId) {
    return String(rawId || 'nota').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  }

  function formatTimestampForFile() {
    var d = new Date();
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return (
      d.getFullYear() +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) + '_' +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds())
    );
  }

  function emitEvent(name, payload) {
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit(name, payload);
    }
  }

  function isFileSystemSupported() {
    return typeof global.showDirectoryPicker === 'function';
  }

  function isConnected() {
    return Boolean(fsState.rootHandle && fsState.notesDirHandle && fsState.backupsDirHandle);
  }

  function getFolderName() {
    return fsState.folderName;
  }

  function getLastKnownFolderName() {
    if (fsState.pendingHandle && fsState.pendingHandle.name) {
      return fsState.pendingHandle.name;
    }
    try {
      return global.localStorage.getItem(LAST_FOLDER_STORAGE_KEY) || '';
    } catch (_err) {
      return '';
    }
  }

  function saveLastKnownFolderName(name) {
    try {
      if (name) {
        global.localStorage.setItem(LAST_FOLDER_STORAGE_KEY, name);
      }
    } catch (_err) {
      // Ignorar si localStorage no está disponible
    }
  }

  function hasPendingHandle() {
    return Boolean(fsState.pendingHandle);
  }

  /* ==========================================================================
   * [03_INDEXEDDB_RECOVERY]
   * ========================================================================== */

  /* [03.1_OPEN_INDEXEDDB] */
  function initRecoveryDB() {
    return new Promise(function (resolve) {
      if (idbInstance) {
        resolve(true);
        return;
      }
      if (!global.indexedDB) {
        resolve(false);
        return;
      }

      try {
        var req = global.indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = function (evt) {
          var db = evt.target.result;
          if (!db.objectStoreNames.contains(STORE_NOTES)) {
            db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: 'key' });
          }
        };
        req.onsuccess = function (evt) {
          idbInstance = evt.target.result;
          resolve(true);
        };
        req.onerror = function () {
          console.warn('[MisNotas.Storage] No se pudo abrir IndexedDB de recuperación.');
          resolve(false);
        };
      } catch (_err) {
        resolve(false);
      }
    });
  }

  /* [03.2_GUARDAR_NOTA_Y_META_IDB] */
  function saveRecoveryNote(note) {
    if (!idbInstance || !note || !note.id) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction(STORE_NOTES, 'readwrite');
        tx.objectStore(STORE_NOTES).put(note);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (_err) {
        resolve(false);
      }
    });
  }

  function deleteRecoveryNote(noteId) {
    if (!idbInstance || !noteId) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction(STORE_NOTES, 'readwrite');
        tx.objectStore(STORE_NOTES).delete(noteId);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (_err) {
        resolve(false);
      }
    });
  }

  function saveRecoveryMeta(key, value) {
    if (!idbInstance || !key) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction(STORE_META, 'readwrite');
        tx.objectStore(STORE_META).put({
          key: key,
          value: value,
          updatedAt: new Date().toISOString()
        });
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (_err) {
        resolve(false);
      }
    });
  }

  /* [03.3_SNAPSHOT_COMPLETO_IDB] */
  function saveRecoverySnapshot(payload) {
    if (!idbInstance || !payload) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction([STORE_NOTES, STORE_META], 'readwrite');
        var notesStore = tx.objectStore(STORE_NOTES);
        var metaStore = tx.objectStore(STORE_META);

        if (Array.isArray(payload.notes)) {
          notesStore.clear();
          for (var i = 0; i < payload.notes.length; i++) {
            notesStore.put(payload.notes[i]);
          }
        }
        if (Array.isArray(payload.categories)) {
          metaStore.put({ key: 'categories', value: payload.categories, updatedAt: new Date().toISOString() });
        }
        if (payload.settings) {
          metaStore.put({ key: 'settings', value: payload.settings, updatedAt: new Date().toISOString() });
        }

        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (_err) {
        resolve(false);
      }
    });
  }

  function loadRecoverySnapshot() {
    if (!idbInstance) {
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction([STORE_NOTES, STORE_META], 'readonly');
        var notesReq = tx.objectStore(STORE_NOTES).getAll();
        var catReq = tx.objectStore(STORE_META).get('categories');
        var setReq = tx.objectStore(STORE_META).get('settings');

        tx.oncomplete = function () {
          var notesList = Array.isArray(notesReq.result) ? notesReq.result : [];
          var categoriesList = catReq.result && Array.isArray(catReq.result.value) ? catReq.result.value : null;
          var settingsObj = setReq.result && setReq.result.value ? setReq.result.value : null;

          resolve({
            hasData: notesList.length > 0 || Boolean(categoriesList),
            notes: notesList,
            categories: categoriesList,
            settings: settingsObj
          });
        };
        tx.onerror = function () { resolve(null); };
      } catch (_err) {
        resolve(null);
      }
    });
  }

  /* ==========================================================================
   * [04_FILE_SYSTEM_ACCESS_API]
   * ========================================================================== */

  /* [04.1_CONNECT_FOLDER_Y_RECONEXION] */
  function activateDirectoryHandle(rootHandle) {
    return Promise.all([
      rootHandle.getDirectoryHandle(DIR_NOTES, { create: true }),
      rootHandle.getDirectoryHandle(DIR_BACKUPS, { create: true })
    ]).then(function (dirs) {
      fsState.rootHandle = rootHandle;
      fsState.notesDirHandle = dirs[0];
      fsState.backupsDirHandle = dirs[1];
      fsState.folderName = rootHandle.name || 'datos';
      fsState.pendingHandle = null;
      fileLastModifiedMap = Object.create(null);

      saveLastKnownFolderName(fsState.folderName);
      saveRecoveryMeta('directoryHandle', rootHandle);
      emitEvent('storage:connected', { folderName: fsState.folderName });
      return { ok: true, folderName: fsState.folderName };
    });
  }

  function connectFolder() {
    if (!isFileSystemSupported()) {
      return Promise.resolve({
        ok: false,
        error: 'Este navegador no soporta File System Access API. Usa Microsoft Edge o Google Chrome.'
      });
    }

    return global.showDirectoryPicker({ id: 'mis-notas-datos', mode: 'readwrite' })
      .then(activateDirectoryHandle)
      .catch(function (err) {
        if (err && err.name === 'AbortError') {
          return { ok: false, cancelled: true };
        }
        return {
          ok: false,
          error: 'No se pudo acceder a la carpeta seleccionada: ' + (err && err.message ? err.message : 'Error desconocido')
        };
      });
  }

  function tryRestoreSavedFolder() {
    if (!isFileSystemSupported() || !idbInstance) {
      var remembered = getLastKnownFolderName();
      return Promise.resolve({
        status: remembered ? 'needs-picker' : 'none',
        folderName: remembered
      });
    }

    return new Promise(function (resolve) {
      try {
        var tx = idbInstance.transaction(STORE_META, 'readonly');
        var req = tx.objectStore(STORE_META).get('directoryHandle');
        req.onsuccess = function () {
          var handle = req.result && req.result.value ? req.result.value : null;
          if (!handle || typeof handle.queryPermission !== 'function') {
            var rememberedName = getLastKnownFolderName();
            resolve({
              status: rememberedName ? 'needs-picker' : 'none',
              folderName: rememberedName
            });
            return;
          }

          handle.queryPermission({ mode: 'readwrite' }).then(function (perm) {
            if (perm === 'granted') {
              activateDirectoryHandle(handle).then(function (actRes) {
                resolve({ status: 'connected', folderName: actRes.folderName });
              }).catch(function () {
                fsState.pendingHandle = handle;
                resolve({ status: 'needs-permission', folderName: handle.name || getLastKnownFolderName() });
              });
            } else {
              fsState.pendingHandle = handle;
              resolve({ status: 'needs-permission', folderName: handle.name || getLastKnownFolderName() });
            }
          }).catch(function () {
            fsState.pendingHandle = handle;
            resolve({ status: 'needs-permission', folderName: handle.name || getLastKnownFolderName() });
          });
        };
        req.onerror = function () {
          var rememberedName = getLastKnownFolderName();
          resolve({ status: rememberedName ? 'needs-picker' : 'none', folderName: rememberedName });
        };
      } catch (_err) {
        var rememberedName = getLastKnownFolderName();
        resolve({ status: rememberedName ? 'needs-picker' : 'none', folderName: rememberedName });
      }
    });
  }

  function reconnectSavedFolder() {
    if (!fsState.pendingHandle || typeof fsState.pendingHandle.requestPermission !== 'function') {
      return connectFolder();
    }

    var handle = fsState.pendingHandle;
    return handle.requestPermission({ mode: 'readwrite' })
      .then(function (perm) {
        if (perm === 'granted') {
          return activateDirectoryHandle(handle);
        }
        return { ok: false, error: 'Permiso denegado para reconectar la carpeta "' + (handle.name || '') + '".' };
      })
      .catch(function () {
        return connectFolder();
      });
  }

  /* [04.2_LEER_Y_ESCRIBIR_JSON_EN_DISCO] */
  function readJSONFile(dirHandle, filename) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    return dirHandle.getFileHandle(filename, { create: false })
      .then(function (fileHandle) {
        return fileHandle.getFile();
      })
      .then(function (file) {
        return file.text().then(function (text) {
          var parsed = validation ? validation.safeJSONParse(text, null) : JSON.parse(text);
          return { exists: true, data: parsed, lastModified: file.lastModified };
        });
      })
      .catch(function (err) {
        if (err && err.name === 'NotFoundError') {
          return { exists: false, data: null, lastModified: 0 };
        }
        throw err;
      });
  }

  function writeJSONFile(dirHandle, filename, dataObj) {
    var serialized = JSON.stringify(dataObj, null, 2);
    return dirHandle.getFileHandle(filename, { create: true })
      .then(function (fileHandle) {
        return fileHandle.createWritable().then(function (writable) {
          return writable.write(serialized)
            .then(function () { return writable.close(); })
            .then(function () { return fileHandle.getFile(); });
        });
      })
      .then(function (writtenFile) {
        return { ok: true, lastModified: writtenFile.lastModified };
      });
  }

  /* [04.3_GUARDAR_NOTA_CON_CONTROL_DE_CONFLICTOS] */
  function saveNoteToFolder(note) {
    if (!isConnected() || !note || !note.id) {
      return Promise.resolve({ ok: false, skipped: true });
    }

    var safeId = sanitizeFilename(note.id);
    var filename = safeId + '.json';
    var knownLastModified = fileLastModifiedMap[note.id] || 0;

    return fsState.notesDirHandle.getFileHandle(filename, { create: false })
      .then(function (existingHandle) {
        return existingHandle.getFile().then(function (existingFile) {
          return { exists: true, lastModified: existingFile.lastModified };
        });
      })
      .catch(function (err) {
        if (err && err.name === 'NotFoundError') {
          return { exists: false, lastModified: 0 };
        }
        throw err;
      })
      .then(function (diskInfo) {
        // Protección contra sobrescritura: si el archivo en disco cambió externamente
        if (diskInfo.exists && knownLastModified > 0 && diskInfo.lastModified > knownLastModified + CONFLICT_TOLERANCE_MS) {
          var conflictFilename = safeId + '_conflicto_' + formatTimestampForFile() + '.json';
          return writeJSONFile(fsState.notesDirHandle, conflictFilename, note).then(function () {
            var conflictPayload = {
              noteId: note.id,
              titulo: note.titulo || 'Nota sin título',
              originalFilename: filename,
              conflictFilename: conflictFilename,
              diskLastModified: diskInfo.lastModified,
              knownLastModified: knownLastModified,
              detectedAt: new Date().toISOString()
            };
            conflictLog.unshift(conflictPayload);
            emitEvent('storage:conflict', conflictPayload);
            return { ok: false, conflict: true, conflictFilename: conflictFilename };
          });
        }

        return writeJSONFile(fsState.notesDirHandle, filename, note).then(function (writeRes) {
          fileLastModifiedMap[note.id] = writeRes.lastModified;
          return { ok: true, lastModified: writeRes.lastModified };
        });
      });
  }

  function deleteNoteFromFolder(noteId) {
    if (!isConnected() || !noteId) {
      return Promise.resolve({ ok: false, skipped: true });
    }
    var filename = sanitizeFilename(noteId) + '.json';
    delete fileLastModifiedMap[noteId];

    return fsState.notesDirHandle.removeEntry(filename)
      .then(function () { return { ok: true }; })
      .catch(function (err) {
        if (err && err.name === 'NotFoundError') {
          return { ok: true };
        }
        throw err;
      });
  }

  function pruneRemovedNotesFromFolder(validNoteIds) {
    if (!isConnected()) {
      return Promise.resolve({ ok: false, skipped: true, removedCount: 0 });
    }

    var keepFilenames = Object.create(null);
    if (Array.isArray(validNoteIds)) {
      for (var i = 0; i < validNoteIds.length; i++) {
        keepFilenames[sanitizeFilename(validNoteIds[i]) + '.json'] = true;
      }
    }

    var removedCount = 0;
    var iterator = fsState.notesDirHandle.values();

    function processNext() {
      return iterator.next().then(function (step) {
        if (step.done) {
          fileLastModifiedMap = Object.create(null);
          return { ok: true, removedCount: removedCount };
        }

        var entry = step.value;
        if (
          entry.kind === 'file' &&
          entry.name.toLowerCase().endsWith('.json') &&
          entry.name.indexOf('_conflicto_') === -1 &&
          !keepFilenames[entry.name]
        ) {
          return fsState.notesDirHandle.removeEntry(entry.name)
            .then(function () { removedCount++; })
            .catch(function (err) {
              console.warn('[MisNotas.Storage] No se pudo limpiar nota obsoleta:', entry.name, err);
            })
            .then(processNext);
        }

        return processNext();
      });
    }

    return processNext();
  }

  /* [04.4_GUARDAR_CATEGORIAS_CONFIG_Y_BACKUP] */
  function saveCategoriesToFolder(categoriesList) {
    if (!isConnected()) {
      return Promise.resolve({ ok: false, skipped: true });
    }
    return writeJSONFile(fsState.rootHandle, FILE_CATEGORIES, categoriesList);
  }

  function saveSettingsToFolder(settingsObj) {
    if (!isConnected()) {
      return Promise.resolve({ ok: false, skipped: true });
    }
    return writeJSONFile(fsState.rootHandle, FILE_SETTINGS, settingsObj);
  }

  function saveBackupToFolder(filename, backupObj) {
    if (!isConnected()) {
      return Promise.resolve({ ok: false, skipped: true });
    }
    var safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    return writeJSONFile(fsState.backupsDirHandle, safeName, backupObj);
  }

  /* [04.5_CARGAR_TODO_DESDE_CARPETA] */
  function loadAllFromFolder() {
    if (!isConnected()) {
      return Promise.resolve({ ok: false, error: 'No hay carpeta conectada.' });
    }

    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var migrations = ns.Migrations;

    return Promise.all([
      readJSONFile(fsState.rootHandle, FILE_SETTINGS),
      readJSONFile(fsState.rootHandle, FILE_CATEGORIES)
    ]).then(function (metaResults) {
      var settingsRes = metaResults[0];
      var categoriesRes = metaResults[1];
      var loadedNotes = [];
      var conflictFiles = [];

      var iterator = fsState.notesDirHandle.values();

      function readNextEntry() {
        return iterator.next().then(function (step) {
          if (step.done) {
            for (var cf = 0; cf < conflictFiles.length; cf++) {
              var existsInLog = conflictLog.some(function (item) {
                return item.conflictFilename === conflictFiles[cf];
              });
              if (!existsInLog) {
                conflictLog.push({
                  noteId: '',
                  titulo: 'Archivo de conflicto en disco',
                  originalFilename: '',
                  conflictFilename: conflictFiles[cf],
                  detectedAt: new Date().toISOString()
                });
              }
            }
            var hasData = settingsRes.exists || categoriesRes.exists || loadedNotes.length > 0;
            return {
              ok: true,
              hasData: hasData,
              settings: settingsRes.exists ? settingsRes.data : null,
              categories: categoriesRes.exists && Array.isArray(categoriesRes.data) ? categoriesRes.data : null,
              notes: loadedNotes,
              conflictFiles: conflictFiles
            };
          }

          var entry = step.value;
          if (entry.kind !== 'file' || !entry.name.toLowerCase().endsWith('.json')) {
            return readNextEntry();
          }

          if (entry.name.indexOf('_conflicto_') !== -1) {
            conflictFiles.push(entry.name);
            return readNextEntry();
          }

          return entry.getFile().then(function (file) {
            return file.text().then(function (text) {
              var parsed = validation ? validation.safeJSONParse(text, null) : JSON.parse(text);
              var migrated = migrations ? migrations.migrateNote(parsed) : parsed;
              if (migrated && (!validation || validation.validateNoteSchema(migrated).valid)) {
                fileLastModifiedMap[migrated.id] = file.lastModified;
                loadedNotes.push(migrated);
              }
            });
          }).catch(function (readErr) {
            console.warn('[MisNotas.Storage] No se pudo leer nota:', entry.name, readErr);
          }).then(readNextEntry);
        });
      }

      return readNextEntry();
    });
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      IDB_NAME: IDB_NAME,
      isFileSystemSupported: isFileSystemSupported,
      isConnected: isConnected,
      getFolderName: getFolderName,
      getLastKnownFolderName: getLastKnownFolderName,
      hasPendingHandle: hasPendingHandle,
      initRecoveryDB: initRecoveryDB,
      saveRecoveryNote: saveRecoveryNote,
      deleteRecoveryNote: deleteRecoveryNote,
      saveRecoveryMeta: saveRecoveryMeta,
      saveRecoverySnapshot: saveRecoverySnapshot,
      loadRecoverySnapshot: loadRecoverySnapshot,
      connectFolder: connectFolder,
      tryRestoreSavedFolder: tryRestoreSavedFolder,
      reconnectSavedFolder: reconnectSavedFolder,
      loadAllFromFolder: loadAllFromFolder,
      saveNoteToFolder: saveNoteToFolder,
      deleteNoteFromFolder: deleteNoteFromFolder,
      pruneRemovedNotesFromFolder: pruneRemovedNotesFromFolder,
      saveCategoriesToFolder: saveCategoriesToFolder,
      saveSettingsToFolder: saveSettingsToFolder,
      saveBackupToFolder: saveBackupToFolder,
      getConflicts: function () { return conflictLog.slice(); }
    });
  } catch (initError) {
    console.error('[MisNotas.Storage] Error crítico al registrar el módulo Storage:', initError);
  }
})(window);

/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/autosave.js
 * Descripción: Orquestador de guardado automático (debounce 800 ms), guardado
 *              manual inmediato (Ctrl+S), cola de reintentos ante bloqueos de
 *              OneDrive y gestión de estados en la barra de estado.
 * Responsabilidades:
 *   - Agrupar cambios pendientes (notas modificadas/eliminadas, categorías y
 *     configuración) y disparar guardado tras 800 ms de inactividad.
 *   - Interceptar Ctrl+S para guardado manual inmediato sin diálogo del navegador.
 *   - Reintentar escrituras fallidas si OneDrive mantiene un archivo bloqueado.
 *   - Mantener IndexedDB (`MisNotasRecoveryDB`) siempre sincronizado como espejo.
 *   - Emitir estados claros en `autosave:status` sin afirmar subida a la nube.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Storage
 *   - window.MisNotas.Notes
 *   - window.MisNotas.Categories
 *   - window.MisNotas.Settings
 * Namespace destino: window.MisNotas.Autosave
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Autosave';

  var DEBOUNCE_MS = 800;
  var activeDebounceMs = DEBOUNCE_MS;
  var RETRY_DELAYS_MS = Object.freeze([1200, 2500, 4500, 7000]);

  var STATUS_MESSAGES = Object.freeze({
    disconnected: 'Sin carpeta conectada (guardado en navegador)',
    writing: 'Escribiendo en disco...',
    savedLocal: 'Guardado en carpeta local (pendiente sincronización OneDrive)',
    retrying: 'Archivo bloqueado, reintentando guardado...',
    conflict: 'Conflicto detectado (copia guardada en carpeta)',
    error: 'Error al escribir en disco (respaldo en navegador)'
  });

  /** Cola de cambios pendientes de persistir */
  var dirtyState = {
    noteIds: Object.create(null),
    deletedNoteIds: Object.create(null),
    categories: false,
    settings: false
  };

  var debounceTimer = null;
  var retryTimer = null;
  var retryAttempt = 0;
  var isFlushing = false;
  var initialized = false;
  var currentStatus = {
    code: 'disconnected',
    message: STATUS_MESSAGES.disconnected
  };

  /* ==========================================================================
   * [02_ESTADOS_Y_NOTIFICACION]
   * ========================================================================== */

  /* [02.1_SET_STATUS] */
  function setStatus(code, customMessage) {
    var message = customMessage || STATUS_MESSAGES[code] || STATUS_MESSAGES.disconnected;
    currentStatus = { code: code, message: message };

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('autosave:status', currentStatus);
    }
  }

  function getStatus() {
    return Object.freeze({
      code: currentStatus.code,
      message: currentStatus.message
    });
  }

  function hasPendingChanges() {
    return (
      dirtyState.categories ||
      dirtyState.settings ||
      Object.keys(dirtyState.noteIds).length > 0 ||
      Object.keys(dirtyState.deletedNoteIds).length > 0
    );
  }

  /* ==========================================================================
   * [03_ENCOLADO_Y_DEBOUNCE]
   * ========================================================================== */

  /* [03.1_MARCAR_CAMBIOS_PENDIENTES] */
  function queueNoteSave(noteId) {
    if (!noteId) return;
    delete dirtyState.deletedNoteIds[noteId];
    dirtyState.noteIds[noteId] = true;
    scheduleDebouncedFlush();
  }

  function queueNoteDelete(noteId) {
    if (!noteId) return;
    delete dirtyState.noteIds[noteId];
    dirtyState.deletedNoteIds[noteId] = true;
    scheduleDebouncedFlush();
  }

  function queueCategoriesSave() {
    dirtyState.categories = true;
    scheduleDebouncedFlush();
  }

  function queueSettingsSave() {
    dirtyState.settings = true;
    scheduleDebouncedFlush();
  }

  /* [03.2_DEBOUNCE_CONFIGURABLE] */
  function scheduleDebouncedFlush() {
    if (debounceTimer) {
      global.clearTimeout(debounceTimer);
    }
    debounceTimer = global.setTimeout(function () {
      debounceTimer = null;
      flushNow();
    }, activeDebounceMs);
  }

  /* [03.3_REINTENTOS_CONTROLADOS] */
  function scheduleRetry() {
    if (retryAttempt >= RETRY_DELAYS_MS.length) {
      setStatus('error');
      return;
    }

    var delay = RETRY_DELAYS_MS[retryAttempt];
    retryAttempt++;
    setStatus('retrying');

    if (retryTimer) {
      global.clearTimeout(retryTimer);
    }
    retryTimer = global.setTimeout(function () {
      retryTimer = null;
      flushNow();
    }, delay);
  }

  /* ==========================================================================
   * [04_EJECUCION_DE_GUARDADO]
   * ========================================================================== */

  /* [04.1_GUARDAR_ESPEJO_IDB] */
  function persistRecoveryMirror(noteIdsToSave, deletedIds, saveCats, saveSets) {
    var ns = global[NAMESPACE_KEY];
    var tasks = [];

    for (var i = 0; i < noteIdsToSave.length; i++) {
      var n = ns.Notes.getById(noteIdsToSave[i]);
      if (n) {
        tasks.push(ns.Storage.saveRecoveryNote(n));
      }
    }
    for (var j = 0; j < deletedIds.length; j++) {
      tasks.push(ns.Storage.deleteRecoveryNote(deletedIds[j]));
    }
    if (saveCats) {
      tasks.push(ns.Storage.saveRecoveryMeta('categories', ns.Categories.getAll()));
    }
    if (saveSets) {
      tasks.push(ns.Storage.saveRecoveryMeta('settings', ns.Settings.getAll()));
    }

    return Promise.all(tasks);
  }

  /* [04.2_FLUSH_NOW] */
  function flushNow() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.Storage || !ns.Notes || !ns.Categories || !ns.Settings) {
      return Promise.resolve({ ok: false });
    }

    if (debounceTimer) {
      global.clearTimeout(debounceTimer);
      debounceTimer = null;
    }

    if (isFlushing) {
      return Promise.resolve({ ok: true, busy: true });
    }

    // Emitir evento previo para que la UI vuelque cambios de inputs en curso
    if (ns.Events) {
      ns.Events.emit('autosave:before-flush', {});
    }

    if (!hasPendingChanges()) {
      setStatus(ns.Storage.isConnected() ? 'savedLocal' : 'disconnected');
      return Promise.resolve({ ok: true, empty: true });
    }

    isFlushing = true;

    // Capturar snapshot de pendientes y limpiar cola activa
    var noteIdsToSave = Object.keys(dirtyState.noteIds);
    var deletedIds = Object.keys(dirtyState.deletedNoteIds);
    var saveCats = dirtyState.categories;
    var saveSets = dirtyState.settings;

    dirtyState.noteIds = Object.create(null);
    dirtyState.deletedNoteIds = Object.create(null);
    dirtyState.categories = false;
    dirtyState.settings = false;

    return persistRecoveryMirror(noteIdsToSave, deletedIds, saveCats, saveSets)
      .then(function () {
        if (!ns.Storage.isConnected()) {
          retryAttempt = 0;
          setStatus('disconnected');
          return { ok: true, target: 'browser' };
        }

        setStatus('writing');
        var hadConflict = false;
        var failedNoteIds = [];
        var failedDeletedIds = [];
        var failedCats = false;
        var failedSets = false;

        var chain = Promise.resolve();

        // 1. Escribir cada nota individualmente
        noteIdsToSave.forEach(function (id) {
          chain = chain.then(function () {
            var noteObj = ns.Notes.getById(id);
            if (!noteObj) return;
            return ns.Storage.saveNoteToFolder(noteObj)
              .then(function (res) {
                if (res && res.conflict) {
                  hadConflict = true;
                }
              })
              .catch(function (err) {
                console.warn('[MisNotas.Autosave] Error escribiendo nota (se reintentará):', id, err);
                failedNoteIds.push(id);
              });
          });
        });

        // 2. Eliminar archivos de notas borradas definitivamente
        deletedIds.forEach(function (id) {
          chain = chain.then(function () {
            return ns.Storage.deleteNoteFromFolder(id).catch(function (err) {
              console.warn('[MisNotas.Autosave] Error eliminando nota en disco:', id, err);
              failedDeletedIds.push(id);
            });
          });
        });

        // 3. Escribir categorias.json
        if (saveCats) {
          chain = chain.then(function () {
            return ns.Storage.saveCategoriesToFolder(ns.Categories.getAll()).catch(function (err) {
              console.warn('[MisNotas.Autosave] Error escribiendo categorias.json:', err);
              failedCats = true;
            });
          });
        }

        // 4. Escribir configuracion.json
        if (saveSets) {
          chain = chain.then(function () {
            return ns.Storage.saveSettingsToFolder(ns.Settings.getAll()).catch(function (err) {
              console.warn('[MisNotas.Autosave] Error escribiendo configuracion.json:', err);
              failedSets = true;
            });
          });
        }

        return chain.then(function () {
          var hasFailures = failedNoteIds.length > 0 || failedDeletedIds.length > 0 || failedCats || failedSets;
          if (hasFailures) {
            for (var f = 0; f < failedNoteIds.length; f++) dirtyState.noteIds[failedNoteIds[f]] = true;
            for (var d = 0; d < failedDeletedIds.length; d++) dirtyState.deletedNoteIds[failedDeletedIds[d]] = true;
            if (failedCats) dirtyState.categories = true;
            if (failedSets) dirtyState.settings = true;
            scheduleRetry();
            return { ok: false, retrying: true };
          }

          retryAttempt = 0;
          if (hadConflict) {
            setStatus('conflict');
          } else {
            setStatus('savedLocal');
          }
          return { ok: true, target: 'folder', conflict: hadConflict };
        });
      })
      .finally(function () {
        isFlushing = false;
        if (hasPendingChanges() && !retryTimer && !debounceTimer) {
          scheduleDebouncedFlush();
        }
      });
  }

  /* [04.3_SYNC_ALL_TO_FOLDER] */
  function syncAllToFolder() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.Notes || !ns.Categories || !ns.Settings) {
      return Promise.resolve({ ok: false });
    }
    var allNotes = ns.Notes.getAll();
    for (var i = 0; i < allNotes.length; i++) {
      dirtyState.noteIds[allNotes[i].id] = true;
    }
    dirtyState.categories = true;
    dirtyState.settings = true;
    return flushNow();
  }

  /* ==========================================================================
   * [05_INICIALIZACION_Y_ATAJO_CTRL_S]
   * ========================================================================== */

  /* [05.1_INIT] */
  function init() {
    if (initialized) return;
    initialized = true;

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.on('notes:created', function (p) {
        if (p && p.note) queueNoteSave(p.note.id);
      });
      ns.Events.on('notes:updated', function (p) {
        if (p && p.note) queueNoteSave(p.note.id);
      });
      ns.Events.on('notes:deleted', function (p) {
        if (p && p.noteId) queueNoteDelete(p.noteId);
      });
      ns.Events.on('notes:trash-emptied', function (p) {
        if (p && Array.isArray(p.removedIds)) {
          for (var i = 0; i < p.removedIds.length; i++) {
            queueNoteDelete(p.removedIds[i]);
          }
        }
      });
      ns.Events.on('categories:changed', function () {
        queueCategoriesSave();
      });
      ns.Events.on('settings:theme-changed', function () {
        queueSettingsSave();
      });
      ns.Events.on('settings:updated', function (cfg) {
        if (cfg && typeof cfg.autosaveIntervalMs === 'number') {
          activeDebounceMs = cfg.autosaveIntervalMs;
        }
        queueSettingsSave();
      });
      ns.Events.on('settings:hydrated', function (cfg) {
        if (cfg && typeof cfg.autosaveIntervalMs === 'number') {
          activeDebounceMs = cfg.autosaveIntervalMs;
        }
      });
    }

    if (ns.Settings) {
      var initialCfg = ns.Settings.getAll();
      if (initialCfg && typeof initialCfg.autosaveIntervalMs === 'number') {
        activeDebounceMs = initialCfg.autosaveIntervalMs;
      }
    }

    // Atajo global Ctrl+S / Cmd+S para guardado manual inmediato
    global.document.addEventListener('keydown', function (evt) {
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 's') {
        evt.preventDefault();
        flushNow();
      }
    });

    // Volcar cambios pendientes si el usuario cambia de pestaña o cierra la ventana
    global.document.addEventListener('visibilitychange', function () {
      if (global.document.visibilityState === 'hidden' && hasPendingChanges()) {
        flushNow();
      }
    });

    global.addEventListener('pagehide', function () {
      if (hasPendingChanges()) {
        flushNow();
      }
    });

    setStatus(ns.Storage && ns.Storage.isConnected() ? 'savedLocal' : 'disconnected');
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      DEBOUNCE_MS: DEBOUNCE_MS,
      STATUS_MESSAGES: STATUS_MESSAGES,
      init: init,
      getStatus: getStatus,
      setStatus: setStatus,
      hasPendingChanges: hasPendingChanges,
      queueNoteSave: queueNoteSave,
      queueNoteDelete: queueNoteDelete,
      queueCategoriesSave: queueCategoriesSave,
      queueSettingsSave: queueSettingsSave,
      flushNow: flushNow,
      syncAllToFolder: syncAllToFolder
    });
  } catch (initError) {
    console.error('[MisNotas.Autosave] Error al registrar el módulo Autosave:', initError);
  }
})(window);

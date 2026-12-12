/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/backup.js
 * Descripción: Exportación e importación de copias de seguridad completas en
 *              formato JSON versionado (100 % offline) con soporte de migración.
 * Responsabilidades:
 *   - Construir un paquete JSON completo (configuración, categorías y notas).
 *   - Descargar el archivo `.json` en local y, si hay carpeta conectada,
 *     guardar además una copia en la subcarpeta `backups/`.
 *   - Importar backups JSON validándolos y migrando esquemas antiguos mediante
 *     `core/migrations.js` y `core/validation.js`.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.Migrations
 *   - window.MisNotas.Settings
 *   - window.MisNotas.Categories
 *   - window.MisNotas.Notes
 *   - window.MisNotas.Storage
 *   - window.MisNotas.Autosave
 * Namespace destino: window.MisNotas.Backup
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Backup';
  var APP_SIGNATURE = 'MIS_NOTAS_V2';

  /* ==========================================================================
   * [02_CONSTRUCCION_Y_EXPORTACION]
   * ========================================================================== */

  /* [02.1_FORMATEAR_NOMBRE_ARCHIVO] */
  function buildBackupFilename() {
    var d = new Date();
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return (
      'backup_mis_notas_' +
      d.getFullYear() +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) + '_' +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds()) +
      '.json'
    );
  }

  /* [02.2_BUILD_BACKUP_PAYLOAD] */
  function buildBackupPayload() {
    var ns = global[NAMESPACE_KEY] || {};
    return {
      app: APP_SIGNATURE,
      backupVersion: ns.Migrations ? ns.Migrations.CURRENT_BACKUP_VERSION : 1,
      schemaVersion: ns.Migrations ? ns.Migrations.CURRENT_NOTE_SCHEMA_VERSION : 1,
      exportedAt: new Date().toISOString(),
      settings: ns.Settings ? ns.Settings.getAll() : { theme: 'light' },
      categories: ns.Categories ? ns.Categories.getAll() : [],
      notes: ns.Notes ? ns.Notes.getAll() : []
    };
  }

  /* [02.3_EXPORT_BACKUP] */
  function exportBackup() {
    var ns = global[NAMESPACE_KEY] || {};
    var payload = buildBackupPayload();
    var filename = buildBackupFilename();
    var serialized = JSON.stringify(payload, null, 2);

    // 1. Descarga directa en navegador (100% offline)
    try {
      var blob = new Blob([serialized], { type: 'application/json;charset=utf-8' });
      var url = global.URL.createObjectURL(blob);
      var link = global.document.createElement('a');
      link.href = url;
      link.download = filename;
      global.document.body.appendChild(link);
      link.click();
      global.document.body.removeChild(link);
      global.setTimeout(function () {
        global.URL.revokeObjectURL(url);
      }, 1500);
    } catch (downloadErr) {
      console.error('[MisNotas.Backup] Error descargando archivo backup:', downloadErr);
      return Promise.resolve({ ok: false, error: 'No se pudo generar la descarga del respaldo.' });
    }

    // 2. Si hay carpeta conectada, guardar copia también en backups/
    var folderPromise = ns.Storage && ns.Storage.isConnected()
      ? ns.Storage.saveBackupToFolder(filename, payload).catch(function () { return { ok: false }; })
      : Promise.resolve({ ok: false, skipped: true });

    return folderPromise.then(function (folderRes) {
      if (ns.Events) {
        ns.Events.emit('backup:exported', {
          filename: filename,
          savedInFolder: Boolean(folderRes && folderRes.ok),
          notesCount: payload.notes.length
        });
      }
      return {
        ok: true,
        filename: filename,
        savedInFolder: Boolean(folderRes && folderRes.ok),
        notesCount: payload.notes.length,
        categoriesCount: payload.categories.length
      };
    });
  }

  /* ==========================================================================
   * [03_IMPORTACION_Y_MIGRACION]
   * ========================================================================== */

  /* [03.1_IMPORT_FROM_TEXT] */
  function importBackupFromText(rawText) {
    var ns = global[NAMESPACE_KEY] || {};
    var parsed = ns.Validation ? ns.Validation.safeJSONParse(rawText, null) : null;
    if (!parsed) {
      return Promise.resolve({ ok: false, error: 'El archivo seleccionado no es un JSON válido.' });
    }

    var migrated = ns.Migrations
      ? ns.Migrations.migrateBackupPayload(parsed)
      : { ok: true, data: parsed };

    if (!migrated.ok) {
      return Promise.resolve({ ok: false, error: migrated.error });
    }

    var data = migrated.data;
    if (data.settings && ns.Settings && typeof ns.Settings.hydrate === 'function') {
      ns.Settings.hydrate(data.settings);
    }
    if (Array.isArray(data.categories) && data.categories.length > 0 && ns.Categories) {
      ns.Categories.hydrate(data.categories);
    }
    if (Array.isArray(data.notes) && ns.Notes) {
      ns.Notes.hydrate(data.notes);
    }

    var snapshotPromise = ns.Storage
      ? ns.Storage.saveRecoverySnapshot({
        notes: ns.Notes.getAll(),
        categories: ns.Categories.getAll(),
        settings: ns.Settings.getAll()
      })
      : Promise.resolve(false);

    return snapshotPromise.then(function () {
      if (ns.Storage && ns.Storage.isConnected() && ns.Autosave) {
        var validIds = ns.Notes.getAll().map(function (n) { return n.id; });
        return ns.Storage.pruneRemovedNotesFromFolder(validIds).then(function () {
          return ns.Autosave.syncAllToFolder();
        });
      }
      return { ok: true };
    }).then(function () {
      if (ns.Events) {
        ns.Events.emit('backup:imported', {
          notesCount: data.notes.length,
          categoriesCount: data.categories.length
        });
      }
      return {
        ok: true,
        notesCount: data.notes.length,
        categoriesCount: data.categories.length
      };
    });
  }

  /* [03.2_IMPORT_FROM_FILE] */
  function importBackupFromFile(file) {
    if (!file) {
      return Promise.resolve({ ok: false, error: 'No se seleccionó ningún archivo.' });
    }
    if (typeof file.text === 'function') {
      return file.text().then(importBackupFromText);
    }
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function (evt) {
        importBackupFromText(String(evt.target.result || '')).then(resolve);
      };
      reader.onerror = function () {
        resolve({ ok: false, error: 'No se pudo leer el archivo seleccionado.' });
      };
      reader.readAsText(file);
    });
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      exportBackup: exportBackup,
      importBackupFromText: importBackupFromText,
      importBackupFromFile: importBackupFromFile
    });
  } catch (initError) {
    console.error('[MisNotas.Backup] Error al registrar el módulo Backup:', initError);
  }
})(window);

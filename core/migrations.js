/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: core/migrations.js
 * Descripción: Motor de migraciones de esquema por versión para notas,
 *              categorías y paquetes de backup JSON de MIS NOTAS v2.0.
 * Responsabilidades:
 *   - Definir la versión actual de esquema (`CURRENT_NOTE_SCHEMA_VERSION = 1`).
 *   - Registrar y ejecutar migradores secuenciales desde versiones antiguas.
 *   - Normalizar y sanear notas o backups importados antes de validarlos.
 * Dependencias internas:
 *   - window.MisNotas.Validation
 * Namespace destino: window.MisNotas.Migrations
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Migrations';

  var APP_VERSION = '2.0.0';
  var CURRENT_NOTE_SCHEMA_VERSION = 1;
  var CURRENT_MODULE_SCHEMA_VERSION = 1;
  var CURRENT_TEMPLATE_SCHEMA_VERSION = 1;
  var CURRENT_BACKUP_VERSION = 1;

  /** @type {Object<number, Function>} */
  var noteMigrators = Object.create(null);

  /** @type {boolean} */
  var preMigrationBackupDone = false;

  /* [01.1_BACKUP_PRE_MIGRACION] */
  function triggerPreMigrationBackup(reason, samplePayload) {
    if (preMigrationBackupDone) return;
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.Storage || !ns.Storage.isConnected()) return;

    preMigrationBackupDone = true;
    var d = new Date();
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    var ts = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' +
      pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
    var filename = 'pre_migracion_' + String(reason || 'schema').replace(/[^a-z0-9_-]/gi, '_') + '_' + ts + '.json';

    ns.Storage.saveBackupToFolder(filename, {
      appVersion: APP_VERSION,
      reason: reason || 'schema-upgrade',
      createdAt: d.toISOString(),
      snapshot: samplePayload
    }).catch(function (err) {
      console.warn('[MisNotas.Migrations] No se pudo guardar backup pre-migración:', err);
    });
  }

  /* ==========================================================================
   * [02_REGISTRO_DE_MIGRADORES]
   * ========================================================================== */

  /* [02.1_REGISTER_NOTE_MIGRATION] */
  function registerNoteMigration(fromVersion, migratorFn) {
    if (typeof fromVersion !== 'number' || typeof migratorFn !== 'function') {
      return false;
    }
    noteMigrators[fromVersion] = migratorFn;
    return true;
  }

  /* [02.2_MIGRADOR_V0_A_V1] */
  registerNoteMigration(0, function migrateV0ToV1(raw) {
    var nowIso = new Date().toISOString();
    return {
      schemaVersion: 1,
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : ('note-' + Date.now()),
      titulo: typeof raw.titulo === 'string' ? raw.titulo : (typeof raw.title === 'string' ? raw.title : 'Nota importada'),
      contenido: typeof raw.contenido === 'string' ? raw.contenido : (typeof raw.content === 'string' ? raw.content : ''),
      tipoEditor: raw.tipoEditor === 'codigo' || raw.tipoEditor === 'edi' ? raw.tipoEditor : 'texto',
      lenguaje: typeof raw.lenguaje === 'string' ? raw.lenguaje : '',
      categoriaId: typeof raw.categoriaId === 'string' && raw.categoriaId.trim() ? raw.categoriaId.trim() : 'cat-general',
      moduloId: typeof raw.moduloId === 'string' ? raw.moduloId : null,
      plantillaId: typeof raw.plantillaId === 'string' ? raw.plantillaId : null,
      favorito: Boolean(raw.favorito !== undefined ? raw.favorito : raw.favorite),
      enPapelera: Boolean(raw.enPapelera !== undefined ? raw.enPapelera : raw.trashed),
      color: typeof raw.color === 'string' ? raw.color : '',
      fechaCreacion: typeof raw.fechaCreacion === 'string' ? raw.fechaCreacion : nowIso,
      fechaModificacion: typeof raw.fechaModificacion === 'string' ? raw.fechaModificacion : nowIso
    };
  });

  /* ==========================================================================
   * [03_EJECUCION_DE_MIGRACIONES]
   * ========================================================================== */

  /* [03.1_MIGRATE_NOTE] */
  function migrateNote(rawNote) {
    if (!rawNote || typeof rawNote !== 'object' || Array.isArray(rawNote)) {
      return null;
    }

    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    var current = Object.assign({}, rawNote);
    var version = typeof current.schemaVersion === 'number' ? current.schemaVersion : 0;

    if (version < CURRENT_NOTE_SCHEMA_VERSION) {
      triggerPreMigrationBackup('nota_v' + version + '_a_v' + CURRENT_NOTE_SCHEMA_VERSION, rawNote);
    }

    while (version < CURRENT_NOTE_SCHEMA_VERSION) {
      var fn = noteMigrators[version];
      if (typeof fn !== 'function') {
        break;
      }
      current = fn(current);
      version = typeof current.schemaVersion === 'number' ? current.schemaVersion : (version + 1);
    }

    // Saneamiento defensivo tras migración
    if (validation) {
      current.titulo = validation.sanitizeText(current.titulo || '', 200);
      current.contenido = validation.sanitizeMultiline(current.contenido || '');
      current.lenguaje = validation.sanitizeText(current.lenguaje || '', 40);
      current.color = current.color ? validation.sanitizeHexColor(current.color, '') : '';
    }

    return current;
  }

  /* [03.2_MIGRATE_NOTES_LIST] */
  function migrateNotesList(rawList) {
    if (!Array.isArray(rawList)) {
      return [];
    }
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var migrated = [];

    for (var i = 0; i < rawList.length; i++) {
      var candidate = migrateNote(rawList[i]);
      if (candidate && (!validation || validation.validateNoteSchema(candidate).valid)) {
        migrated.push(candidate);
      }
    }
    return migrated;
  }

  /* [03.3_MIGRATE_BACKUP_PAYLOAD] */
  function migrateBackupPayload(rawBackup) {
    if (!rawBackup || typeof rawBackup !== 'object' || Array.isArray(rawBackup)) {
      return { ok: false, error: 'El archivo de respaldo no contiene un objeto JSON válido.' };
    }

    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    var rawCategories = Array.isArray(rawBackup.categories)
      ? rawBackup.categories
      : (Array.isArray(rawBackup.categorias) ? rawBackup.categorias : []);

    var validCategories = [];
    for (var i = 0; i < rawCategories.length; i++) {
      var c = rawCategories[i];
      if (c && typeof c === 'object' && (!validation || validation.validateCategorySchema(c).valid)) {
        validCategories.push({
          id: c.id,
          nombre: validation ? validation.sanitizeText(c.nombre, 60) : c.nombre,
          color: validation ? validation.sanitizeHexColor(c.color, '#64748b') : c.color,
          icono: validation ? validation.sanitizeText(c.icono || 'folder', 30) : (c.icono || 'folder'),
          orden: typeof c.orden === 'number' && isFinite(c.orden) ? c.orden : i
        });
      }
    }

    var rawNotes = Array.isArray(rawBackup.notes)
      ? rawBackup.notes
      : (Array.isArray(rawBackup.notas) ? rawBackup.notas : []);

    var validNotes = migrateNotesList(rawNotes);

    var settings = rawBackup.settings && typeof rawBackup.settings === 'object'
      ? rawBackup.settings
      : (rawBackup.configuracion && typeof rawBackup.configuracion === 'object' ? rawBackup.configuracion : null);

    if (settings && validation && !validation.validateSettingsSchema(settings).valid) {
      settings = null;
    }

    return {
      ok: true,
      data: {
        backupVersion: CURRENT_BACKUP_VERSION,
        schemaVersion: CURRENT_NOTE_SCHEMA_VERSION,
        categories: validCategories,
        notes: validNotes,
        settings: settings
      }
    };
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      APP_VERSION: APP_VERSION,
      CURRENT_NOTE_SCHEMA_VERSION: CURRENT_NOTE_SCHEMA_VERSION,
      CURRENT_MODULE_SCHEMA_VERSION: CURRENT_MODULE_SCHEMA_VERSION,
      CURRENT_TEMPLATE_SCHEMA_VERSION: CURRENT_TEMPLATE_SCHEMA_VERSION,
      CURRENT_BACKUP_VERSION: CURRENT_BACKUP_VERSION,
      getVersionInfo: function () {
        return Object.freeze({
          appVersion: APP_VERSION,
          noteSchemaVersion: CURRENT_NOTE_SCHEMA_VERSION,
          moduleSchemaVersion: CURRENT_MODULE_SCHEMA_VERSION,
          templateSchemaVersion: CURRENT_TEMPLATE_SCHEMA_VERSION,
          backupVersion: CURRENT_BACKUP_VERSION
        });
      },
      registerNoteMigration: registerNoteMigration,
      migrateNote: migrateNote,
      migrateNotesList: migrateNotesList,
      migrateBackupPayload: migrateBackupPayload
    });
  } catch (initError) {
    console.error('[MisNotas.Migrations] Error al registrar el módulo de migraciones:', initError);
  }
})(window);

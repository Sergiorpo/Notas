/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/notes.js
 * Descripción: Motor CRUD de notas técnicas con modelo de datos versionado
 *              (schemaVersion: 1), filtrado por vistas, papelera y ordenación.
 * Responsabilidades:
 *   - Crear, editar, duplicar, enviar a papelera, restaurar y eliminar notas.
 *   - Marcar/desmarcar favoritos y reasignar categorías.
 *   - Filtrar por vista (Todas, Favoritos, Papelera, Categoría) y búsqueda.
 *   - Ordenar por fecha de modificación, fecha de creación o título A-Z.
 *   - Reasignar notas a "General" si se elimina su categoría (via Events).
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.Categories
 * Namespace destino: window.MisNotas.Notes
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Notes';
  var STORAGE_KEY = 'mis_notas_v2_notes';
  var SCHEMA_VERSION = 1;
  var ALLOWED_EDITOR_TYPES = Object.freeze(['texto', 'codigo', 'edi']);

  /** @type {Array<Object>} */
  var notes = [];

  /** @type {boolean} */
  var eventsBound = false;

  /* ==========================================================================
   * [02_DATOS_INICIALES_Y_UTILIDADES]
   * ========================================================================== */

  /* [02.1_GENERAR_ID_UNICO] */
  function generateNoteId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return 'note-' + global.crypto.randomUUID();
    }
    var rand = Math.floor(Math.random() * 1e9).toString(36);
    return 'note-' + Date.now().toString(36) + '-' + rand;
  }

  /* [02.2_CLONAR_NOTA] */
  function cloneNote(note) {
    return {
      schemaVersion: note.schemaVersion,
      id: note.id,
      titulo: note.titulo,
      contenido: note.contenido,
      tipoEditor: note.tipoEditor,
      lenguaje: note.lenguaje,
      categoriaId: note.categoriaId,
      moduloId: note.moduloId,
      plantillaId: note.plantillaId,
      favorito: Boolean(note.favorito),
      enPapelera: Boolean(note.enPapelera),
      color: note.color,
      fechaCreacion: note.fechaCreacion,
      fechaModificacion: note.fechaModificacion
    };
  }

  /* [02.3_CREAR_NOTAS_SEMILLA] */
  function buildSeedNotes() {
    var now = Date.now();
    return [
      {
        schemaVersion: SCHEMA_VERSION,
        id: 'note-seed-sap-01',
        titulo: 'SAP IDoc WE02 / BD87 — Diagnóstico de errores estado 51',
        contenido:
          '# Diagnóstico rápido de IDocs en estado 51\n\n' +
          '1. Abrir transacción WE02 o WE05 filtrando por fecha y tipo base (ORDERS05, INVOIC02).\n' +
          '2. Revisar el segmento de estado (Status Record) para identificar el mensaje de error funcional.\n' +
          '3. Comprobar perfil de interlocutor en WE20 y puertos RFC en WE21 / SM59.\n' +
          '4. Reprocesar en lote mediante BD87 una vez corregido el dato maestro.',
        tipoEditor: 'texto',
        lenguaje: 'abap',
        categoriaId: 'cat-sap',
        moduloId: null,
        plantillaId: null,
        favorito: true,
        enPapelera: false,
        color: '',
        fechaCreacion: new Date(now - 86400000 * 3).toISOString(),
        fechaModificacion: new Date(now - 3600000 * 2).toISOString()
      },
      {
        schemaVersion: SCHEMA_VERSION,
        id: 'note-seed-edi-02',
        titulo: 'EDI EDIFACT DESADV D96A — Segmentos clave de albarán',
        contenido:
          'UNB+UNOC:3+EMISOR:14+RECEPTOR:14+261211:1030+000001\'\n' +
          'UNH+1+DESADV:D:96A:UN\'\n' +
          'BGM+351+ALB-2026-0045+9\'\n' +
          'DTM+137:20261211:102\'\n' +
          'NAD+BY+8412345000011::9\'\n' +
          'NAD+DP+8412345000028::9\'\n' +
          'CPS+1\'\n' +
          'PAC+10++201\'\n' +
          'LIN+1++8400000123456:EN\'\n' +
          'QTY+12:24:PCE\'\n' +
          'UNT+10+1\'\n' +
          'UNZ+1+000001\'',
        tipoEditor: 'edi',
        lenguaje: 'edifact',
        categoriaId: 'cat-edi',
        moduloId: null,
        plantillaId: null,
        favorito: true,
        enPapelera: false,
        color: '',
        fechaCreacion: new Date(now - 86400000 * 2).toISOString(),
        fechaModificacion: new Date(now - 3600000 * 8).toISOString()
      },
      {
        schemaVersion: SCHEMA_VERSION,
        id: 'note-seed-redes-03',
        titulo: 'Redes — Checklist de VLAN Trunk 802.1Q y diagnóstico OSPF',
        contenido:
          '# Checklist rápido de Switching y Routing\n\n' +
          '## Enlaces Trunk 802.1Q\n' +
          '- Verificar coincidencia de Native VLAN en ambos extremos.\n' +
          '- Confirmar lista de VLANs permitidas (switchport trunk allowed vlan).\n' +
          '- Comprobar estado STP (root bridge, portfast, bpduguard).\n\n' +
          '## Vecindad OSPF atascada en EXSTART / INIT\n' +
          '- Revisar coincidencia de MTU en interfaz.\n' +
          '- Validar área, timers Hello/Dead y máscara de subred.',
        tipoEditor: 'texto',
        lenguaje: 'cisco',
        categoriaId: 'cat-redes',
        moduloId: null,
        plantillaId: null,
        favorito: false,
        enPapelera: false,
        color: '',
        fechaCreacion: new Date(now - 86400000 * 5).toISOString(),
        fechaModificacion: new Date(now - 86400000 * 1).toISOString()
      },
      {
        schemaVersion: SCHEMA_VERSION,
        id: 'note-seed-prog-04',
        titulo: 'Arquitectura Frontend Offline — Patrón Namespace IIFE',
        contenido:
          '(function (global) {\n' +
          '  \'use strict\';\n' +
          '  global.MisNotas = global.MisNotas || {};\n' +
          '  // Compatible 100% con protocolo file:// sin CORS ni bundlers\n' +
          '})(window);',
        tipoEditor: 'codigo',
        lenguaje: 'javascript',
        categoriaId: 'cat-programacion',
        moduloId: null,
        plantillaId: null,
        favorito: false,
        enPapelera: false,
        color: '',
        fechaCreacion: new Date(now - 86400000 * 4).toISOString(),
        fechaModificacion: new Date(now - 86400000 * 2).toISOString()
      }
    ];
  }

  /* [02.4_PERSISTENCIA_LOCALSTORAGE] */
  function saveToStorage() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function loadFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      var parsed = validation ? validation.safeJSONParse(raw, null) : JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return null;
      }

      var validList = [];
      for (var i = 0; i < parsed.length; i++) {
        if (!validation || validation.validateNoteSchema(parsed[i]).valid) {
          validList.push(cloneNote(parsed[i]));
        }
      }
      return validList;
    } catch (_err) {
      return null;
    }
  }

  function emitEvent(eventName, payload) {
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit(eventName, payload);
    }
  }

  function getDefaultCategoryId() {
    var ns = global[NAMESPACE_KEY] || {};
    return ns.Categories ? ns.Categories.DEFAULT_CATEGORY_ID : 'cat-general';
  }

  /* ==========================================================================
   * [03_OPERACIONES_CRUD]
   * ========================================================================== */

  /* [03.1_GET_BY_ID_Y_INDEX] */
  function findIndexById(noteId) {
    for (var i = 0; i < notes.length; i++) {
      if (notes[i].id === noteId) {
        return i;
      }
    }
    return -1;
  }

  function getById(noteId) {
    var idx = findIndexById(noteId);
    return idx !== -1 ? cloneNote(notes[idx]) : null;
  }

  function getAll() {
    return notes.map(cloneNote);
  }

  /* [03.2_CREATE] */
  function create(data) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var input = data && typeof data === 'object' ? data : {};
    var nowIso = new Date().toISOString();

    var tipoEditor = ALLOWED_EDITOR_TYPES.indexOf(input.tipoEditor) !== -1
      ? input.tipoEditor
      : 'texto';

    var rawColor = typeof input.color === 'string' && input.color.trim()
      ? (validation ? validation.sanitizeHexColor(input.color, '') : input.color.trim())
      : '';

    var newNote = {
      schemaVersion: SCHEMA_VERSION,
      id: generateNoteId(),
      titulo: validation
        ? validation.sanitizeText(input.titulo !== undefined ? input.titulo : 'Nueva nota técnica', 200)
        : String(input.titulo || 'Nueva nota técnica'),
      contenido: validation
        ? validation.sanitizeMultiline(input.contenido || '')
        : String(input.contenido || ''),
      tipoEditor: tipoEditor,
      lenguaje: validation ? validation.sanitizeText(input.lenguaje || '', 40) : String(input.lenguaje || ''),
      categoriaId: typeof input.categoriaId === 'string' && input.categoriaId.trim()
        ? input.categoriaId.trim()
        : getDefaultCategoryId(),
      moduloId: typeof input.moduloId === 'string' ? input.moduloId : null,
      plantillaId: typeof input.plantillaId === 'string' ? input.plantillaId : null,
      favorito: Boolean(input.favorito),
      enPapelera: false,
      color: rawColor,
      fechaCreacion: nowIso,
      fechaModificacion: nowIso
    };

    if (validation) {
      var check = validation.validateNoteSchema(newNote);
      if (!check.valid) {
        return { ok: false, error: check.errors[0] };
      }
    }

    notes.unshift(newNote);
    saveToStorage();

    var createdCopy = cloneNote(newNote);
    emitEvent('notes:created', { note: createdCopy });
    emitEvent('notes:changed', { action: 'create', note: createdCopy });

    return { ok: true, note: createdCopy };
  }

  /* [03.3_UPDATE] */
  function update(noteId, patch) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var idx = findIndexById(noteId);

    if (idx === -1) {
      return { ok: false, error: 'Nota no encontrada.' };
    }

    var current = notes[idx];
    var input = patch && typeof patch === 'object' ? patch : {};

    var updated = cloneNote(current);

    if (input.titulo !== undefined) {
      updated.titulo = validation ? validation.sanitizeText(input.titulo, 200) : String(input.titulo);
    }
    if (input.contenido !== undefined) {
      updated.contenido = validation ? validation.sanitizeMultiline(input.contenido) : String(input.contenido);
    }
    if (input.tipoEditor !== undefined && ALLOWED_EDITOR_TYPES.indexOf(input.tipoEditor) !== -1) {
      updated.tipoEditor = input.tipoEditor;
    }
    if (input.lenguaje !== undefined) {
      updated.lenguaje = validation ? validation.sanitizeText(input.lenguaje, 40) : String(input.lenguaje);
    }
    if (input.categoriaId !== undefined && typeof input.categoriaId === 'string' && input.categoriaId.trim()) {
      updated.categoriaId = input.categoriaId.trim();
    }
    if (input.favorito !== undefined) {
      updated.favorito = Boolean(input.favorito);
    }
    if (input.enPapelera !== undefined) {
      updated.enPapelera = Boolean(input.enPapelera);
    }
    if (input.color !== undefined) {
      updated.color = input.color === ''
        ? ''
        : (validation ? validation.sanitizeHexColor(input.color, '') : String(input.color));
    }

    updated.fechaModificacion = new Date().toISOString();

    if (validation) {
      var check = validation.validateNoteSchema(updated);
      if (!check.valid) {
        return { ok: false, error: check.errors[0] };
      }
    }

    notes[idx] = updated;
    saveToStorage();

    var updatedCopy = cloneNote(updated);
    emitEvent('notes:updated', { note: updatedCopy });
    emitEvent('notes:changed', { action: 'update', note: updatedCopy });

    return { ok: true, note: updatedCopy };
  }

  /* [03.4_DUPLICATE] */
  function duplicate(noteId) {
    var original = getById(noteId);
    if (!original) {
      return { ok: false, error: 'Nota original no encontrada.' };
    }

    var copyTitle = original.titulo ? (original.titulo + ' (copia)') : 'Nota sin título (copia)';
    return create({
      titulo: copyTitle.slice(0, 200),
      contenido: original.contenido,
      tipoEditor: original.tipoEditor,
      lenguaje: original.lenguaje,
      categoriaId: original.categoriaId,
      moduloId: original.moduloId,
      plantillaId: original.plantillaId,
      favorito: false,
      color: original.color
    });
  }

  /* [03.5_FAVORITO_CATEGORIA_PAPELERA] */
  function toggleFavorite(noteId) {
    var note = getById(noteId);
    if (!note) {
      return { ok: false, error: 'Nota no encontrada.' };
    }
    return update(noteId, { favorito: !note.favorito });
  }

  function changeCategory(noteId, categoriaId) {
    return update(noteId, { categoriaId: categoriaId });
  }

  function moveToTrash(noteId) {
    return update(noteId, { enPapelera: true });
  }

  function restoreFromTrash(noteId) {
    return update(noteId, { enPapelera: false });
  }

  /* [03.6_ELIMINACION_DEFINITIVA_Y_VACIAR_PAPELERA] */
  function deletePermanent(noteId) {
    var idx = findIndexById(noteId);
    if (idx === -1) {
      return { ok: false, error: 'Nota no encontrada.' };
    }

    var removed = cloneNote(notes[idx]);
    notes.splice(idx, 1);
    saveToStorage();

    emitEvent('notes:deleted', { noteId: removed.id });
    emitEvent('notes:changed', { action: 'delete', note: removed });

    return { ok: true, note: removed };
  }

  function emptyTrash() {
    var removedIds = [];
    notes = notes.filter(function (note) {
      if (note.enPapelera) {
        removedIds.push(note.id);
        return false;
      }
      return true;
    });

    if (removedIds.length > 0) {
      saveToStorage();
      emitEvent('notes:trash-emptied', { removedCount: removedIds.length, removedIds: removedIds });
      emitEvent('notes:changed', { action: 'empty-trash', removedCount: removedIds.length });
    }

    return { ok: true, removedCount: removedIds.length, removedIds: removedIds };
  }

  /* ==========================================================================
   * [04_FILTRADO_ORDENACION_Y_CONTADORES]
   * ========================================================================== */

  /* [04.1_QUERY] */
  function query(options) {
    var opts = options && typeof options === 'object' ? options : {};
    var view = opts.view || 'all';
    var categoriaId = opts.categoriaId || '';
    var search = typeof opts.search === 'string' ? opts.search.trim().toLowerCase() : '';
    var sortBy = opts.sortBy || 'fechaModificacion';

    var result = notes.filter(function (note) {
      if (view === 'trash') {
        if (!note.enPapelera) return false;
      } else {
        if (note.enPapelera) return false;
        if (view === 'favorites' && !note.favorito) return false;
        if (view === 'category' && categoriaId && note.categoriaId !== categoriaId) return false;
      }

      if (!search) {
        return true;
      }

      var inTitle = note.titulo.toLowerCase().indexOf(search) !== -1;
      var inContent = note.contenido.toLowerCase().indexOf(search) !== -1;
      var inLang = note.lenguaje.toLowerCase().indexOf(search) !== -1;
      var inType = note.tipoEditor.toLowerCase().indexOf(search) !== -1;
      return inTitle || inContent || inLang || inType;
    }).map(cloneNote);

    result.sort(function (a, b) {
      if (sortBy === 'titulo') {
        return (a.titulo || '').localeCompare(b.titulo || '', 'es', { sensitivity: 'base' });
      }
      if (sortBy === 'fechaCreacion') {
        return new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime();
      }
      return new Date(b.fechaModificacion).getTime() - new Date(a.fechaModificacion).getTime();
    });

    return result;
  }

  /* [04.2_GET_COUNTS] */
  function getCounts() {
    var byCategory = Object.create(null);
    var allCount = 0;
    var favCount = 0;
    var trashCount = 0;

    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (n.enPapelera) {
        trashCount++;
      } else {
        allCount++;
        if (n.favorito) favCount++;
        byCategory[n.categoriaId] = (byCategory[n.categoriaId] || 0) + 1;
      }
    }

    return {
      all: allCount,
      favorites: favCount,
      trash: trashCount,
      byCategory: byCategory
    };
  }

  /* ==========================================================================
   * [05_INICIALIZACION_Y_EVENTOS]
   * ========================================================================== */

  /* [05.1_REASIGNAR_CATEGORIA_ELIMINADA] */
  function handleCategoryDeleted(payload) {
    if (!payload || !payload.categoryId) return;
    var fallbackId = payload.fallbackCategoryId || getDefaultCategoryId();
    var modified = false;

    for (var i = 0; i < notes.length; i++) {
      if (notes[i].categoriaId === payload.categoryId) {
        notes[i].categoriaId = fallbackId;
        modified = true;
      }
    }

    if (modified) {
      saveToStorage();
      emitEvent('notes:changed', { action: 'category-reassigned', categoryId: fallbackId });
    }
  }

  /* [05.2_INIT] */
  function init() {
    var stored = loadFromStorage();
    if (stored !== null) {
      notes = stored;
    } else {
      notes = buildSeedNotes();
      saveToStorage();
    }

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events && !eventsBound) {
      ns.Events.on('categories:deleted', handleCategoryDeleted);
      eventsBound = true;
    }

    emitEvent('notes:loaded', { count: notes.length });
    return getAll();
  }

  /* [05.3_HYDRATE_DESDE_ALMACENAMIENTO] */
  function hydrate(externalNotes) {
    var ns = global[NAMESPACE_KEY] || {};
    var migrations = ns.Migrations;
    var validation = ns.Validation;

    if (!Array.isArray(externalNotes)) {
      return getAll();
    }

    var normalized = migrations
      ? migrations.migrateNotesList(externalNotes)
      : externalNotes.filter(function (n) {
        return !validation || validation.validateNoteSchema(n).valid;
      }).map(cloneNote);

    notes = normalized;
    saveToStorage();
    emitEvent('notes:hydrated', { count: notes.length });
    return getAll();
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      SCHEMA_VERSION: SCHEMA_VERSION,
      init: init,
      hydrate: hydrate,
      getAll: getAll,
      getById: getById,
      create: create,
      update: update,
      duplicate: duplicate,
      toggleFavorite: toggleFavorite,
      changeCategory: changeCategory,
      moveToTrash: moveToTrash,
      restoreFromTrash: restoreFromTrash,
      deletePermanent: deletePermanent,
      emptyTrash: emptyTrash,
      query: query,
      getCounts: getCounts
    });
  } catch (initError) {
    console.error('[MisNotas.Notes] Error al registrar el módulo de notas:', initError);
  }
})(window);

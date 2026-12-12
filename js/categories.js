/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/categories.js
 * Descripción: Gestión CRUD completa de categorías de notas técnicas.
 * Responsabilidades:
 *   - Proveer categorías iniciales por defecto ("General", "SAP", "EDI",
 *     "Redes", "Programación") si no existen datos persistidos.
 *   - Crear, editar (nombre, color, icono, orden) y eliminar categorías.
 *   - Proteger la categoría base "General" frente a borrado accidental.
 *   - Persistir cambios en localStorage como fallback local hasta Fase 3.
 *   - Emitir eventos de ciclo de vida en `window.MisNotas.Events`.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 * Namespace destino: window.MisNotas.Categories
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Categories';
  var STORAGE_KEY = 'mis_notas_v2_categories';
  var DEFAULT_CATEGORY_ID = 'cat-general';

  var DEFAULT_CATEGORIES = Object.freeze([
    { id: 'cat-general', nombre: 'General', color: '#64748b', icono: 'folder', orden: 0 },
    { id: 'cat-sap', nombre: 'SAP', color: '#0ea5e9', icono: 'database', orden: 1 },
    { id: 'cat-edi', nombre: 'EDI', color: '#8b5cf6', icono: 'swap', orden: 2 },
    { id: 'cat-redes', nombre: 'Redes', color: '#10b981', icono: 'network', orden: 3 },
    { id: 'cat-programacion', nombre: 'Programación', color: '#2563eb', icono: 'code', orden: 4 }
  ]);

  /** @type {Array<Object>} */
  var categories = [];

  /* ==========================================================================
   * [02_UTILIDADES_Y_PERSISTENCIA]
   * ========================================================================== */

  /* [02.1_CLONAR_CATEGORIA] */
  function cloneCategory(cat) {
    return {
      id: cat.id,
      nombre: cat.nombre,
      color: cat.color,
      icono: cat.icono,
      orden: cat.orden
    };
  }

  /* [02.2_GENERAR_ID] */
  function generateCategoryId() {
    var rand = Math.floor(Math.random() * 100000).toString(36);
    return 'cat-' + Date.now().toString(36) + '-' + rand;
  }

  /* [02.3_PERSISTIR_EN_LOCALSTORAGE] */
  function saveToStorage() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(categories));
      return true;
    } catch (_err) {
      return false;
    }
  }

  /* [02.4_LEER_DE_LOCALSTORAGE] */
  function loadFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      var parsed = validation ? validation.safeJSONParse(raw, null) : JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return null;
      }

      var validList = [];
      for (var i = 0; i < parsed.length; i++) {
        if (!validation || validation.validateCategorySchema(parsed[i]).valid) {
          validList.push(cloneCategory(parsed[i]));
        }
      }
      return validList.length > 0 ? validList : null;
    } catch (_err) {
      return null;
    }
  }

  /* [02.5_ORDENAR_Y_EMITIR] */
  function sortCategories() {
    categories.sort(function (a, b) {
      if (a.orden !== b.orden) {
        return a.orden - b.orden;
      }
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }

  function emitEvent(eventName, payload) {
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit(eventName, payload);
    }
  }

  /* ==========================================================================
   * [03_OPERACIONES_CRUD]
   * ========================================================================== */

  /* [03.1_GET_ALL_Y_GET_BY_ID] */
  function getAll() {
    return categories.map(cloneCategory);
  }

  function getById(categoryId) {
    for (var i = 0; i < categories.length; i++) {
      if (categories[i].id === categoryId) {
        return cloneCategory(categories[i]);
      }
    }
    return null;
  }

  /* [03.2_CREATE] */
  function create(data) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var input = data && typeof data === 'object' ? data : {};

    var nombre = validation
      ? validation.sanitizeText(input.nombre || '', 60)
      : String(input.nombre || '').trim();

    if (!nombre) {
      return { ok: false, error: 'El nombre de la categoría es obligatorio.' };
    }

    var duplicate = categories.some(function (cat) {
      return cat.nombre.toLowerCase() === nombre.toLowerCase();
    });
    if (duplicate) {
      return { ok: false, error: 'Ya existe una categoría con ese nombre.' };
    }

    var maxOrden = categories.reduce(function (acc, item) {
      return item.orden > acc ? item.orden : acc;
    }, -1);

    var newCategory = {
      id: generateCategoryId(),
      nombre: nombre,
      color: validation ? validation.sanitizeHexColor(input.color, '#2563eb') : (input.color || '#2563eb'),
      icono: validation ? validation.sanitizeText(input.icono || 'tag', 30) : 'tag',
      orden: typeof input.orden === 'number' && isFinite(input.orden) ? input.orden : maxOrden + 1
    };

    if (validation) {
      var check = validation.validateCategorySchema(newCategory);
      if (!check.valid) {
        return { ok: false, error: check.errors[0] };
      }
    }

    categories.push(newCategory);
    sortCategories();
    saveToStorage();

    var createdCopy = cloneCategory(newCategory);
    emitEvent('categories:created', { category: createdCopy });
    emitEvent('categories:changed', { action: 'create', category: createdCopy });

    return { ok: true, category: createdCopy };
  }

  /* [03.3_UPDATE] */
  function update(categoryId, patch) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var input = patch && typeof patch === 'object' ? patch : {};

    var targetIndex = -1;
    for (var i = 0; i < categories.length; i++) {
      if (categories[i].id === categoryId) {
        targetIndex = i;
        break;
      }
    }

    if (targetIndex === -1) {
      return { ok: false, error: 'Categoría no encontrada.' };
    }

    var current = categories[targetIndex];
    var nextNombre = input.nombre !== undefined
      ? (validation ? validation.sanitizeText(input.nombre, 60) : String(input.nombre).trim())
      : current.nombre;

    if (!nextNombre) {
      return { ok: false, error: 'El nombre de la categoría no puede estar vacío.' };
    }

    var duplicate = categories.some(function (cat, idx) {
      return idx !== targetIndex && cat.nombre.toLowerCase() === nextNombre.toLowerCase();
    });
    if (duplicate) {
      return { ok: false, error: 'Ya existe otra categoría con ese nombre.' };
    }

    var updated = {
      id: current.id,
      nombre: nextNombre,
      color: input.color !== undefined
        ? (validation ? validation.sanitizeHexColor(input.color, current.color) : input.color)
        : current.color,
      icono: input.icono !== undefined
        ? (validation ? validation.sanitizeText(input.icono, 30) : current.icono)
        : current.icono,
      orden: typeof input.orden === 'number' && isFinite(input.orden) ? input.orden : current.orden
    };

    if (validation) {
      var check = validation.validateCategorySchema(updated);
      if (!check.valid) {
        return { ok: false, error: check.errors[0] };
      }
    }

    categories[targetIndex] = updated;
    sortCategories();
    saveToStorage();

    var updatedCopy = cloneCategory(updated);
    emitEvent('categories:updated', { category: updatedCopy });
    emitEvent('categories:changed', { action: 'update', category: updatedCopy });

    return { ok: true, category: updatedCopy };
  }

  /* [03.4_REMOVE] */
  function remove(categoryId) {
    if (categoryId === DEFAULT_CATEGORY_ID) {
      return { ok: false, error: 'La categoría "General" es obligatoria y no puede eliminarse.' };
    }

    var targetIndex = -1;
    for (var i = 0; i < categories.length; i++) {
      if (categories[i].id === categoryId) {
        targetIndex = i;
        break;
      }
    }

    if (targetIndex === -1) {
      return { ok: false, error: 'Categoría no encontrada.' };
    }

    var removed = cloneCategory(categories[targetIndex]);
    categories.splice(targetIndex, 1);
    saveToStorage();

    emitEvent('categories:deleted', { categoryId: removed.id, fallbackCategoryId: DEFAULT_CATEGORY_ID });
    emitEvent('categories:changed', { action: 'delete', category: removed });

    return { ok: true, category: removed };
  }

  /* ==========================================================================
   * [04_INICIALIZACION]
   * ========================================================================== */

  /* [04.1_INIT] */
  function init() {
    var stored = loadFromStorage();
    if (stored) {
      categories = stored;
    } else {
      categories = DEFAULT_CATEGORIES.map(cloneCategory);
      saveToStorage();
    }

    // Garantizar que siempre exista la categoría base General
    var hasGeneral = categories.some(function (cat) {
      return cat.id === DEFAULT_CATEGORY_ID;
    });
    if (!hasGeneral) {
      categories.unshift(cloneCategory(DEFAULT_CATEGORIES[0]));
      saveToStorage();
    }

    sortCategories();
    emitEvent('categories:loaded', { count: categories.length });
    return getAll();
  }

  /* [04.2_HYDRATE_DESDE_ALMACENAMIENTO] */
  function hydrate(externalCategories) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    if (!Array.isArray(externalCategories) || externalCategories.length === 0) {
      return getAll();
    }

    var validList = [];
    for (var i = 0; i < externalCategories.length; i++) {
      if (!validation || validation.validateCategorySchema(externalCategories[i]).valid) {
        validList.push(cloneCategory(externalCategories[i]));
      }
    }

    if (validList.length === 0) {
      return getAll();
    }

    categories = validList;
    var hasGeneral = categories.some(function (cat) {
      return cat.id === DEFAULT_CATEGORY_ID;
    });
    if (!hasGeneral) {
      categories.unshift(cloneCategory(DEFAULT_CATEGORIES[0]));
    }

    sortCategories();
    saveToStorage();
    emitEvent('categories:hydrated', { count: categories.length });
    return getAll();
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      DEFAULT_CATEGORY_ID: DEFAULT_CATEGORY_ID,
      init: init,
      hydrate: hydrate,
      getAll: getAll,
      getById: getById,
      create: create,
      update: update,
      remove: remove
    });
  } catch (initError) {
    console.error('[MisNotas.Categories] Error al registrar el módulo de categorías:', initError);
  }
})(window);

/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/template-manager.js
 * Descripción: Gestor CRUD de plantillas técnicas de MIS NOTAS v2.0.
 *              Las plantillas se almacenan completamente separadas de las notas:
 *              editar o eliminar una plantilla jamás modifica notas ya creadas.
 * Responsabilidades:
 *   - Registrar plantillas predeterminadas aportadas por módulos (SAP, EDI, etc.).
 *   - Crear, editar, duplicar y eliminar plantillas desde la interfaz.
 *   - Generar payloads de nueva nota estructurada a partir de una plantilla
 *     (apartados o texto inicial, editor asociado, lenguaje y color).
 *   - Persistir plantillas en localStorage y espejo IndexedDB.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.Storage (opcional para espejo IDB)
 * Namespace destino: window.MisNotas.TemplateManager
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'TemplateManager';
  var STORAGE_KEY = 'mis_notas_v2_templates';
  var ALLOWED_EDITORS = Object.freeze(['texto', 'codigo', 'edi']);

  /** @type {Array<Object>} */
  var templates = [];

  /** @type {Array<Object>} */
  var builtinQueue = [];

  /* ==========================================================================
   * [02_NORMALIZACION_Y_PERSISTENCIA]
   * ========================================================================== */

  /* [02.1_GENERAR_ID_Y_CLONAR] */
  function generateTemplateId() {
    var rand = Math.floor(Math.random() * 1e7).toString(36);
    return 'tpl-' + Date.now().toString(36) + '-' + rand;
  }

  function cloneTemplate(tpl) {
    return {
      id: tpl.id,
      nombre: tpl.nombre,
      descripcion: tpl.descripcion,
      moduloId: tpl.moduloId,
      categoriaId: tpl.categoriaId,
      tituloPredeterminado: tpl.tituloPredeterminado,
      apartados: Array.isArray(tpl.apartados) ? tpl.apartados.slice() : [],
      textoInicial: tpl.textoInicial,
      tipoEditor: tpl.tipoEditor,
      lenguaje: tpl.lenguaje,
      color: tpl.color,
      origen: tpl.origen
    };
  }

  /* [02.2_NORMALIZAR_PLANTILLA] */
  function normalizeTemplate(input, forceId) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    var src = input && typeof input === 'object' ? input : {};

    var nombre = validation
      ? validation.sanitizeText(src.nombre || '', 80)
      : String(src.nombre || '').trim();

    if (!nombre) {
      return { ok: false, error: 'El nombre de la plantilla es obligatorio.' };
    }

    var apartadosRaw = Array.isArray(src.apartados)
      ? src.apartados
      : (typeof src.apartados === 'string'
        ? src.apartados.split(/\r?\n/)
        : []);

    var apartados = [];
    for (var i = 0; i < apartadosRaw.length; i++) {
      var cleanItem = validation
        ? validation.sanitizeText(String(apartadosRaw[i] || ''), 120)
        : String(apartadosRaw[i] || '').trim();
      if (cleanItem) {
        apartados.push(cleanItem);
      }
    }

    var tipoEditor = ALLOWED_EDITORS.indexOf(src.tipoEditor) !== -1 ? src.tipoEditor : 'texto';
    var rawColor = typeof src.color === 'string' && src.color.trim()
      ? (validation ? validation.sanitizeHexColor(src.color, '#2563eb') : src.color.trim())
      : '#2563eb';

    var normalized = {
      id: forceId || (typeof src.id === 'string' && src.id.trim() ? src.id.trim() : generateTemplateId()),
      nombre: nombre,
      descripcion: validation ? validation.sanitizeText(src.descripcion || '', 240) : String(src.descripcion || ''),
      moduloId: typeof src.moduloId === 'string' && src.moduloId.trim() ? src.moduloId.trim() : null,
      categoriaId: typeof src.categoriaId === 'string' && src.categoriaId.trim() ? src.categoriaId.trim() : 'cat-general',
      tituloPredeterminado: validation
        ? validation.sanitizeText(src.tituloPredeterminado || nombre, 200)
        : String(src.tituloPredeterminado || nombre),
      apartados: apartados,
      textoInicial: validation ? validation.sanitizeMultiline(src.textoInicial || '') : String(src.textoInicial || ''),
      tipoEditor: tipoEditor,
      lenguaje: validation ? validation.sanitizeText(src.lenguaje || '', 40) : String(src.lenguaje || ''),
      color: rawColor,
      origen: src.origen === 'modulo' ? 'modulo' : 'usuario'
    };

    return { ok: true, template: normalized };
  }

  /* [02.3_PERSISTENCIA_SEPARADA_DE_NOTAS] */
  function saveToStorage() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
    } catch (_err) {
      // Fallback silencioso
    }
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Storage && typeof ns.Storage.saveRecoveryMeta === 'function') {
      ns.Storage.saveRecoveryMeta('templates', templates);
    }
  }

  function loadFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = validation ? validation.safeJSONParse(raw, null) : JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;

      var list = [];
      for (var i = 0; i < parsed.length; i++) {
        var norm = normalizeTemplate(parsed[i], parsed[i] && parsed[i].id);
        if (norm.ok) list.push(norm.template);
      }
      return list;
    } catch (_err) {
      return null;
    }
  }

  function emitEvent(name, payload) {
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit(name, payload);
    }
  }

  /* ==========================================================================
   * [03_OPERACIONES_CRUD]
   * ========================================================================== */

  /* [03.1_CONSULTAS] */
  function getAll() {
    return templates.map(cloneTemplate);
  }

  function getById(templateId) {
    for (var i = 0; i < templates.length; i++) {
      if (templates[i].id === templateId) {
        return cloneTemplate(templates[i]);
      }
    }
    return null;
  }

  function getByModule(moduloId) {
    return templates.filter(function (t) {
      return t.moduloId === moduloId;
    }).map(cloneTemplate);
  }

  /* [03.2_CREATE_UPDATE_DUPLICATE_REMOVE] */
  function create(data) {
    var res = normalizeTemplate(data, null);
    if (!res.ok) return res;

    templates.push(res.template);
    saveToStorage();

    var copy = cloneTemplate(res.template);
    emitEvent('templates:created', { template: copy });
    emitEvent('templates:changed', { action: 'create', template: copy });
    return { ok: true, template: copy };
  }

  function update(templateId, patch) {
    var idx = -1;
    for (var i = 0; i < templates.length; i++) {
      if (templates[i].id === templateId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      return { ok: false, error: 'Plantilla no encontrada.' };
    }

    var merged = Object.assign({}, templates[idx], patch || {});
    var res = normalizeTemplate(merged, templates[idx].id);
    if (!res.ok) return res;

    templates[idx] = res.template;
    saveToStorage();

    var copy = cloneTemplate(res.template);
    emitEvent('templates:updated', { template: copy });
    emitEvent('templates:changed', { action: 'update', template: copy });
    return { ok: true, template: copy };
  }

  function duplicate(templateId) {
    var original = getById(templateId);
    if (!original) {
      return { ok: false, error: 'Plantilla no encontrada.' };
    }
    var copyData = cloneTemplate(original);
    delete copyData.id;
    copyData.nombre = (original.nombre + ' (copia)').slice(0, 80);
    copyData.origen = 'usuario';
    return create(copyData);
  }

  function remove(templateId) {
    var idx = -1;
    for (var i = 0; i < templates.length; i++) {
      if (templates[i].id === templateId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      return { ok: false, error: 'Plantilla no encontrada.' };
    }

    var removed = cloneTemplate(templates[idx]);
    templates.splice(idx, 1);
    saveToStorage();

    emitEvent('templates:deleted', { templateId: removed.id });
    emitEvent('templates:changed', { action: 'delete', template: removed });
    return { ok: true, template: removed };
  }

  /* ==========================================================================
   * [04_GENERACION_DE_CONTENIDO_DE_NOTA]
   * ========================================================================== */

  /* [04.1_BUILD_NOTE_PAYLOAD] */
  function buildNotePayload(templateId) {
    var tpl = getById(templateId);
    if (!tpl) {
      return null;
    }

    var content = '';
    if (tpl.textoInicial && tpl.textoInicial.trim()) {
      content = tpl.textoInicial;
    } else if (tpl.apartados.length > 0) {
      var sections = [];
      for (var i = 0; i < tpl.apartados.length; i++) {
        sections.push('## ' + tpl.apartados[i] + '\n\n');
      }
      content = sections.join('\n').trimEnd() + '\n';
    }

    return {
      titulo: tpl.tituloPredeterminado || tpl.nombre,
      contenido: content,
      tipoEditor: tpl.tipoEditor,
      lenguaje: tpl.lenguaje,
      categoriaId: tpl.categoriaId,
      moduloId: tpl.moduloId,
      plantillaId: tpl.id,
      color: tpl.color
    };
  }

  /* [04.2_REGISTRAR_PLANTILLAS_DE_MODULO] */
  function registerModuleTemplates(moduleTemplates, moduloId) {
    if (!Array.isArray(moduleTemplates)) return;

    for (var i = 0; i < moduleTemplates.length; i++) {
      var item = Object.assign({}, moduleTemplates[i], {
        moduloId: moduloId || moduleTemplates[i].moduloId || null,
        origen: 'modulo'
      });

      var exists = templates.some(function (existing) {
        return existing.id === item.id;
      });
      if (!exists) {
        var norm = normalizeTemplate(item, item.id);
        if (norm.ok) {
          templates.push(norm.template);
        }
      }
    }
    saveToStorage();
    emitEvent('templates:changed', { action: 'register-module', moduloId: moduloId });
  }

  function queueBuiltinTemplates(list) {
    if (Array.isArray(list)) {
      for (var i = 0; i < list.length; i++) {
        builtinQueue.push(list[i]);
      }
    }
  }

  /* ==========================================================================
   * [05_INICIALIZACION]
   * ========================================================================== */

  /* [05.1_INIT] */
  function init() {
    var stored = loadFromStorage();
    templates = Array.isArray(stored) ? stored : [];

    // Garantizar plantillas base si es la primera vez (sin sobrescribir las editadas)
    if (builtinQueue.length > 0 && templates.length === 0) {
      for (var i = 0; i < builtinQueue.length; i++) {
        var norm = normalizeTemplate(builtinQueue[i], builtinQueue[i].id);
        if (norm.ok) {
          templates.push(norm.template);
        }
      }
      saveToStorage();
    }

    emitEvent('templates:loaded', { count: templates.length });
    return getAll();
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      init: init,
      getAll: getAll,
      getById: getById,
      getByModule: getByModule,
      create: create,
      update: update,
      duplicate: duplicate,
      remove: remove,
      buildNotePayload: buildNotePayload,
      registerModuleTemplates: registerModuleTemplates,
      queueBuiltinTemplates: queueBuiltinTemplates
    });
  } catch (initError) {
    console.error('[MisNotas.TemplateManager] Error al registrar TemplateManager:', initError);
  }
})(window);

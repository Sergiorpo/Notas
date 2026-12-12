/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/module-manager.js
 * Descripción: Gestor de Módulos de MIS NOTAS v2.0 con aislamiento de fallos,
 *              inyección segura de CSS opcional, creación de módulos desde la
 *              interfaz sin código, y exportación/importación JSON.
 * Responsabilidades:
 *   - Gestionar el ciclo de vida de módulos integrados y personalizados:
 *     `id`, `nombre`, `descripcion`, `icono`, `color`, `version`, `activo`,
 *     `configuracion`, `plantillas` y `cssOpcional`.
 *   - Registrar/desmontar módulos activos mediante `core/module-api.js`.
 *   - Aislar cualquier error de inicialización o JSON inválido en `try/catch`
 *     para que un módulo defectuoso nunca bloquee el núcleo ni otros módulos.
 *   - Importar y exportar definiciones de módulos en JSON (100% offline).
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.ModuleAPI
 *   - window.MisNotas.TemplateManager
 * Namespace destino: window.MisNotas.ModuleManager
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'ModuleManager';
  var STORAGE_KEY = 'mis_notas_v2_modules';

  /** @type {Array<Object>} */
  var modules = [];

  /** @type {Array<Object>} */
  var builtinDefinitions = [];

  /* ==========================================================================
   * [02_SANITIZACION_CSS_Y_VALIDACION]
   * ========================================================================== */

  /* [02.1_SANITIZAR_CSS_MODULO] */
  function sanitizeScopedCSS(rawCss) {
    if (typeof rawCss !== 'string' || !rawCss.trim()) {
      return '';
    }
    // Bloquear cierre de etiqueta style, @import externos y URLs remotas
    return rawCss
      .replace(/<\/style/gi, '')
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/url\s*\(\s*['"]?\s*(https?:|javascript:|data:)/gi, 'url(blocked:')
      .replace(/expression\s*\(/gi, 'blocked(')
      .slice(0, 12000);
  }

  /* [02.2_APLICAR_Y_RETIRAR_CSS_AISLADO] */
  function applyModuleCSS(mod) {
    removeModuleCSS(mod.id);
    if (!mod.activo || !mod.cssOpcional) return;
    var safeCss = sanitizeScopedCSS(mod.cssOpcional);
    if (!safeCss) return;

    try {
      var styleEl = global.document.createElement('style');
      styleEl.setAttribute('data-module-css', mod.id);
      styleEl.textContent = safeCss;
      global.document.head.appendChild(styleEl);
    } catch (err) {
      console.warn('[MisNotas.ModuleManager] No se pudo inyectar CSS del módulo:', mod.id, err);
    }
  }

  function removeModuleCSS(moduleId) {
    try {
      var existing = global.document.querySelector('style[data-module-css="' + moduleId + '"]');
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    } catch (_err) {
      // Ignorar errores de selector
    }
  }

  /* [02.3_CLONAR_Y_VALIDAR_DEFINICION] */
  function cloneModule(mod) {
    return {
      id: mod.id,
      nombre: mod.nombre,
      descripcion: mod.descripcion,
      icono: mod.icono,
      color: mod.color,
      version: mod.version,
      activo: Boolean(mod.activo),
      configuracion: mod.configuracion && typeof mod.configuracion === 'object'
        ? Object.assign({}, mod.configuracion)
        : {},
      plantillas: Array.isArray(mod.plantillas) ? mod.plantillas.slice() : [],
      cssOpcional: mod.cssOpcional || '',
      origen: mod.origen || 'personalizado',
      errorEstado: mod.errorEstado || null
    };
  }

  function buildSlugId(name) {
    var slug = String(name || 'modulo')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return 'mod-' + (slug || ('custom-' + Date.now().toString(36)));
  }

  function normalizeModuleDef(rawDef) {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    if (!rawDef || typeof rawDef !== 'object' || Array.isArray(rawDef)) {
      return { ok: false, error: 'Definición de módulo JSON inválida.' };
    }

    var nombre = validation
      ? validation.sanitizeText(rawDef.nombre || rawDef.name || '', 60)
      : String(rawDef.nombre || rawDef.name || '').trim();
    if (!nombre) {
      return { ok: false, error: 'El campo "nombre" del módulo es obligatorio.' };
    }

    var rawId = typeof rawDef.id === 'string' && rawDef.id.trim()
      ? rawDef.id.trim().toLowerCase()
      : buildSlugId(nombre);

    if (!/^[a-z0-9][a-z0-9_-]{1,48}$/.test(rawId)) {
      return { ok: false, error: 'El "id" del módulo debe ser alfanumérico en minúsculas (ej. mod-sap).' };
    }

    var version = typeof rawDef.version === 'string' && /^\d+\.\d+\.\d+$/.test(rawDef.version.trim())
      ? rawDef.version.trim()
      : '1.0.0';

    var normalized = {
      id: rawId,
      nombre: nombre,
      descripcion: validation ? validation.sanitizeText(rawDef.descripcion || rawDef.description || '', 240) : '',
      icono: validation ? validation.sanitizeText(rawDef.icono || 'puzzle', 30) : 'puzzle',
      color: validation ? validation.sanitizeHexColor(rawDef.color, '#2563eb') : '#2563eb',
      version: version,
      activo: rawDef.activo !== false,
      configuracion: rawDef.configuracion && typeof rawDef.configuracion === 'object' && !Array.isArray(rawDef.configuracion)
        ? Object.assign({}, rawDef.configuracion)
        : {},
      plantillas: Array.isArray(rawDef.plantillas) ? rawDef.plantillas.slice() : [],
      cssOpcional: sanitizeScopedCSS(rawDef.cssOpcional || ''),
      origen: rawDef.origen === 'integrado' ? 'integrado' : 'personalizado',
      errorEstado: null
    };

    return { ok: true, module: normalized };
  }

  /* ==========================================================================
   * [03_PERSISTENCIA_Y_AISLAMIENTO_EN_MODULE_API]
   * ========================================================================== */

  /* [03.1_PERSISTIR_MODULOS] */
  function saveToStorage() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(modules));
    } catch (_err) {
      // Fallback silencioso
    }
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Storage && typeof ns.Storage.saveRecoveryMeta === 'function') {
      ns.Storage.saveRecoveryMeta('modules', modules);
    }
  }

  function loadFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = validation ? validation.safeJSONParse(raw, null) : JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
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

  /* [03.2_ACTIVAR_CON_AISLAMIENTO_DE_FALLOS] */
  function mountInCoreAPI(mod) {
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.ModuleAPI) return;

    try {
      // Desmontar versión previa si existía
      ns.ModuleAPI.unregisterModule(mod.id);

      if (!mod.activo) {
        removeModuleCSS(mod.id);
        return;
      }

      var regRes = ns.ModuleAPI.registerModule({
        id: mod.id,
        name: mod.nombre,
        version: mod.version,
        description: mod.descripcion,
        category: mod.id,
        init: function (scopedApi) {
          scopedApi.log.info('Módulo activado v' + mod.version);
        },
        destroy: function () {
          removeModuleCSS(mod.id);
        }
      });

      if (!regRes.ok) {
        throw new Error((regRes.errors || []).join(' '));
      }

      applyModuleCSS(mod);
      mod.errorEstado = null;
    } catch (err) {
      // Aislamiento estricto: desactivar solo el módulo con fallo sin afectar al núcleo
      mod.activo = false;
      mod.errorEstado = err && err.message ? err.message : 'Fallo interno al inicializar el módulo.';
      removeModuleCSS(mod.id);
      console.error('[MisNotas.ModuleManager] Módulo aislado por fallo:', mod.id, err);
      emitEvent('modules:error', { moduleId: mod.id, error: mod.errorEstado });
    }
  }

  /* ==========================================================================
   * [04_API_PUBLICA_DE_GESTION_DE_MODULOS]
   * ========================================================================== */

  /* [04.1_REGISTER_BUILTIN_MODULE] */
  function registerBuiltinModule(rawDef) {
    var norm = normalizeModuleDef(Object.assign({}, rawDef, { origen: 'integrado' }));
    if (norm.ok) {
      builtinDefinitions.push(norm.module);
    }
  }

  /* [04.2_CONSULTAS] */
  function getAll() {
    return modules.map(cloneModule);
  }

  function getById(moduleId) {
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].id === moduleId) {
        return cloneModule(modules[i]);
      }
    }
    return null;
  }

  function getActiveModules() {
    return modules.filter(function (m) { return m.activo; }).map(cloneModule);
  }

  /* [04.3_TOGGLE_CREATE_REMOVE] */
  function toggleModule(moduleId) {
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].id === moduleId) {
        modules[i].activo = !modules[i].activo;
        modules[i].errorEstado = null;
        mountInCoreAPI(modules[i]);
        saveToStorage();
        var copy = cloneModule(modules[i]);
        emitEvent('modules:changed', { action: 'toggle', module: copy });
        return { ok: true, module: copy };
      }
    }
    return { ok: false, error: 'Módulo no encontrado.' };
  }

  function createCustomModule(data) {
    var norm = normalizeModuleDef(Object.assign({}, data, { origen: 'personalizado' }));
    if (!norm.ok) return norm;

    var mod = norm.module;
    var exists = modules.some(function (m) { return m.id === mod.id; });
    if (exists) {
      return { ok: false, error: 'Ya existe un módulo con el identificador "' + mod.id + '".' };
    }

    modules.push(mod);
    mountInCoreAPI(mod);

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.TemplateManager && mod.plantillas.length > 0) {
      ns.TemplateManager.registerModuleTemplates(mod.plantillas, mod.id);
    }

    saveToStorage();
    var copy = cloneModule(mod);
    emitEvent('modules:changed', { action: 'create', module: copy });
    return { ok: true, module: copy };
  }

  function removeCustomModule(moduleId) {
    var idx = -1;
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].id === moduleId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      return { ok: false, error: 'Módulo no encontrado.' };
    }
    if (modules[idx].origen === 'integrado') {
      return { ok: false, error: 'Los módulos integrados pueden desactivarse, pero no eliminarse.' };
    }

    var removed = cloneModule(modules[idx]);
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.ModuleAPI) ns.ModuleAPI.unregisterModule(removed.id);
    removeModuleCSS(removed.id);

    modules.splice(idx, 1);
    saveToStorage();
    emitEvent('modules:changed', { action: 'delete', module: removed });
    return { ok: true, module: removed };
  }

  /* [04.4_EXPORTAR_E_IMPORTAR_JSON] */
  function exportModuleJSON(moduleId) {
    var mod = getById(moduleId);
    if (!mod) {
      return { ok: false, error: 'Módulo no encontrado.' };
    }

    var ns = global[NAMESPACE_KEY] || {};
    var modTemplates = ns.TemplateManager ? ns.TemplateManager.getByModule(mod.id) : mod.plantillas;
    var exportObj = {
      format: 'MIS_NOTAS_MODULE_V2',
      exportedAt: new Date().toISOString(),
      id: mod.id,
      nombre: mod.nombre,
      descripcion: mod.descripcion,
      icono: mod.icono,
      color: mod.color,
      version: mod.version,
      activo: mod.activo,
      configuracion: mod.configuracion,
      cssOpcional: mod.cssOpcional,
      plantillas: modTemplates
    };

    try {
      var filename = mod.id + '_v' + mod.version + '.json';
      var blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json;charset=utf-8' });
      var url = global.URL.createObjectURL(blob);
      var link = global.document.createElement('a');
      link.href = url;
      link.download = filename;
      global.document.body.appendChild(link);
      link.click();
      global.document.body.removeChild(link);
      global.setTimeout(function () { global.URL.revokeObjectURL(url); }, 1500);
      return { ok: true, filename: filename };
    } catch (_err) {
      return { ok: false, error: 'No se pudo descargar el archivo JSON del módulo.' };
    }
  }

  function importModuleJSON(rawText) {
    var ns = global[NAMESPACE_KEY] || {};
    var parsed = ns.Validation ? ns.Validation.safeJSONParse(rawText, null) : null;
    if (!parsed) {
      return { ok: false, error: 'El archivo no contiene un JSON de módulo válido.' };
    }

    var norm = normalizeModuleDef(Object.assign({}, parsed, { origen: 'personalizado' }));
    if (!norm.ok) {
      return norm;
    }

    var incoming = norm.module;
    var existingIdx = -1;
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].id === incoming.id) {
        existingIdx = i;
        break;
      }
    }

    if (existingIdx !== -1) {
      // Actualizar módulo existente preservando origen integrado si aplica
      incoming.origen = modules[existingIdx].origen;
      modules[existingIdx] = incoming;
    } else {
      modules.push(incoming);
    }

    mountInCoreAPI(incoming);
    if (ns.TemplateManager && incoming.plantillas.length > 0) {
      ns.TemplateManager.registerModuleTemplates(incoming.plantillas, incoming.id);
    }

    saveToStorage();
    var copy = cloneModule(incoming);
    emitEvent('modules:changed', { action: 'import', module: copy });
    return { ok: true, module: copy };
  }

  /* ==========================================================================
   * [05_INICIALIZACION]
   * ========================================================================== */

  /* [05.1_INIT] */
  function init() {
    var ns = global[NAMESPACE_KEY] || {};
    var stored = loadFromStorage();
    var storedMap = Object.create(null);

    if (Array.isArray(stored)) {
      for (var s = 0; s < stored.length; s++) {
        var normStored = normalizeModuleDef(stored[s]);
        if (normStored.ok) {
          storedMap[normStored.module.id] = normStored.module;
        }
      }
    }

    modules = [];

    // 1. Cargar módulos integrados respetando estado activo/inactivo guardado
    for (var b = 0; b < builtinDefinitions.length; b++) {
      var def = cloneModule(builtinDefinitions[b]);
      if (storedMap[def.id]) {
        def.activo = storedMap[def.id].activo;
        def.configuracion = storedMap[def.id].configuracion;
        delete storedMap[def.id];
      }
      modules.push(def);
    }

    // 2. Añadir módulos personalizados persistidos
    var customIds = Object.keys(storedMap);
    for (var c = 0; c < customIds.length; c++) {
      modules.push(storedMap[customIds[c]]);
    }

    // 3. Montar cada módulo con aislamiento de fallos y registrar sus plantillas
    for (var i = 0; i < modules.length; i++) {
      mountInCoreAPI(modules[i]);
      if (ns.TemplateManager && modules[i].plantillas.length > 0) {
        ns.TemplateManager.registerModuleTemplates(modules[i].plantillas, modules[i].id);
      }
    }

    saveToStorage();
    emitEvent('modules:loaded', { count: modules.length });
    return getAll();
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      registerBuiltinModule: registerBuiltinModule,
      init: init,
      getAll: getAll,
      getById: getById,
      getActiveModules: getActiveModules,
      toggleModule: toggleModule,
      createCustomModule: createCustomModule,
      removeCustomModule: removeCustomModule,
      exportModuleJSON: exportModuleJSON,
      importModuleJSON: importModuleJSON
    });
  } catch (initError) {
    console.error('[MisNotas.ModuleManager] Error al registrar ModuleManager:', initError);
  }
})(window);

/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: core/module-api.js
 * Descripción: API pública, aislada y controlada que expondrá el núcleo hacia
 *              módulos externos/extensiones (ej. analizador EDI, visor SAP, etc.).
 * Responsabilidades:
 *   - Registrar, validar, inicializar y desmontar módulos externos.
 *   - Entregar a cada módulo un contexto aislado (scoped API) sin exponer
 *     estructuras internas mutables del núcleo.
 *   - Notificar mediante el bus de eventos cuando un módulo se registra o desmonta.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 * Namespace destino: window.MisNotas.ModuleAPI
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'ModuleAPI';
  var API_VERSION = '2.0.0';

  /** @type {Object<string, Object>} */
  var registry = Object.create(null);

  /** @type {Object<string, Array<Function>>} */
  var moduleUnsubscribers = Object.create(null);

  /* ==========================================================================
   * [02_DEPENDENCIAS_INTERNAS]
   * ========================================================================== */

  /* [02.1_GET_CORE_SERVICES] */
  function getCore() {
    var ns = global[NAMESPACE_KEY] || {};
    return {
      events: ns.Events || null,
      validation: ns.Validation || null
    };
  }

  /* ==========================================================================
   * [03_CONTEXTO_AISLADO_PARA_MODULOS]
   * ========================================================================== */

  /* [03.1_CREAR_CONTEXTO_SCOPED] */
  function createScopedContext(moduleId) {
    var core = getCore();
    moduleUnsubscribers[moduleId] = moduleUnsubscribers[moduleId] || [];

    return Object.freeze({
      apiVersion: API_VERSION,
      moduleId: moduleId,
      events: Object.freeze({
        on: function (eventName, handler) {
          if (!core.events) {
            return function noop() {};
          }
          var unsub = core.events.on(eventName, handler);
          moduleUnsubscribers[moduleId].push(unsub);
          return unsub;
        },
        emit: function (eventName, payload) {
          if (!core.events) {
            return 0;
          }
          return core.events.emit('module:' + moduleId + ':' + eventName, payload);
        }
      }),
      validation: Object.freeze({
        escapeHTML: core.validation ? core.validation.escapeHTML : function (v) { return String(v || ''); },
        sanitizeText: core.validation ? core.validation.sanitizeText : function (v) { return String(v || ''); },
        sanitizeURL: core.validation ? core.validation.sanitizeURL : function () { return ''; }
      }),
      log: Object.freeze({
        info: function (msg) {
          console.info('[Módulo:' + moduleId + ']', msg);
        },
        warn: function (msg) {
          console.warn('[Módulo:' + moduleId + ']', msg);
        },
        error: function (msg, err) {
          console.error('[Módulo:' + moduleId + ']', msg, err || '');
        }
      })
    });
  }

  /* ==========================================================================
   * [04_GESTION_DEL_CICLO_DE_VIDA_DE_MODULOS]
   * ========================================================================== */

  /* [04.1_REGISTER_MODULE] */
  function registerModule(manifest) {
    var core = getCore();
    if (!core.validation) {
      return { ok: false, errors: ['Servicio Validation no disponible.'] };
    }

    var check = core.validation.validateModuleManifest(manifest);
    if (!check.valid) {
      return { ok: false, errors: check.errors };
    }

    if (registry[manifest.id]) {
      return { ok: false, errors: ['Ya existe un módulo registrado con id "' + manifest.id + '".'] };
    }

    var record = {
      id: manifest.id,
      name: core.validation.sanitizeText(manifest.name, 80),
      version: manifest.version,
      description: core.validation.sanitizeText(manifest.description || '', 240),
      category: core.validation.sanitizeText(manifest.category || 'general', 40),
      enabled: true,
      destroy: typeof manifest.destroy === 'function' ? manifest.destroy : null
    };

    try {
      var scopedApi = createScopedContext(record.id);
      manifest.init(scopedApi);
      registry[record.id] = record;

      if (core.events) {
        core.events.emit('modules:registered', { id: record.id, name: record.name, version: record.version });
      }
      return { ok: true, id: record.id };
    } catch (err) {
      cleanupSubscriptions(record.id);
      console.error('[MisNotas.ModuleAPI] Error inicializando módulo "' + record.id + '":', err);
      return { ok: false, errors: ['Excepción en init() del módulo.'] };
    }
  }

  /* [04.2_CLEANUP_Y_UNREGISTER] */
  function cleanupSubscriptions(moduleId) {
    var unsubs = moduleUnsubscribers[moduleId];
    if (Array.isArray(unsubs)) {
      for (var i = 0; i < unsubs.length; i++) {
        try {
          unsubs[i]();
        } catch (_err) {
          // Ignorar errores en limpieza defensiva
        }
      }
    }
    delete moduleUnsubscribers[moduleId];
  }

  function unregisterModule(moduleId) {
    var record = registry[moduleId];
    if (!record) {
      return false;
    }

    if (record.destroy) {
      try {
        record.destroy();
      } catch (err) {
        console.error('[MisNotas.ModuleAPI] Error en destroy() de "' + moduleId + '":', err);
      }
    }

    cleanupSubscriptions(moduleId);
    delete registry[moduleId];

    var core = getCore();
    if (core.events) {
      core.events.emit('modules:unregistered', { id: moduleId });
    }
    return true;
  }

  /* [04.3_CONSULTA_DE_MODULOS] */
  function getModules() {
    return Object.keys(registry).map(function (id) {
      var item = registry[id];
      return Object.freeze({
        id: item.id,
        name: item.name,
        version: item.version,
        description: item.description,
        category: item.category,
        enabled: item.enabled
      });
    });
  }

  function getModuleCount() {
    return Object.keys(registry).length;
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      version: API_VERSION,
      registerModule: registerModule,
      unregisterModule: unregisterModule,
      getModules: getModules,
      getModuleCount: getModuleCount
    });
  } catch (initError) {
    console.error('[MisNotas.ModuleAPI] Fallo crítico al inicializar ModuleAPI:', initError);
  }
})(window);

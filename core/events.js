/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: core/events.js
 * Descripción: Bus de eventos interno basado en patrón Pub/Sub para desacoplar
 *              la comunicación entre el núcleo, la UI y los módulos futuros.
 * Responsabilidades:
 *   - Registrar suscriptores a eventos con `on` y `once`.
 *   - Eliminar suscripciones con `off` o función de limpieza devuelta.
 *   - Emitir eventos de forma segura (`emit`) aislando excepciones por listener.
 *   - Proveer utilidades de introspección (`listEvents`, `clear`).
 * Dependencias internas: Ninguna (primer script cargado en index.html).
 * Namespace destino: window.MisNotas.Events
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Events';
  var MAX_LISTENERS_WARN = 50;

  /** @type {Object<string, Array<Function>>} */
  var listenersMap = Object.create(null);

  /** @type {boolean} */
  var debugMode = false;

  /* ==========================================================================
   * [02_VALIDACION_INTERNA]
   * ========================================================================== */

  /* [02.1_VALIDAR_EVENTO] */
  function isValidEventName(eventName) {
    return typeof eventName === 'string' && eventName.trim().length > 0;
  }

  /* [02.2_VALIDAR_CALLBACK] */
  function isValidHandler(handler) {
    return typeof handler === 'function';
  }

  /* ==========================================================================
   * [03_SUSCRIPCION_Y_DESUSCRIPCION]
   * ========================================================================== */

  /* [03.1_ON] */
  function on(eventName, handler) {
    if (!isValidEventName(eventName) || !isValidHandler(handler)) {
      console.warn('[MisNotas.Events] Parámetros inválidos en on():', eventName);
      return function noop() {};
    }

    var key = eventName.trim();
    if (!listenersMap[key]) {
      listenersMap[key] = [];
    }

    if (listenersMap[key].indexOf(handler) === -1) {
      listenersMap[key].push(handler);
      if (listenersMap[key].length > MAX_LISTENERS_WARN) {
        console.warn('[MisNotas.Events] Posible fuga de memoria en evento:', key);
      }
    }

    return function unsubscribe() {
      off(key, handler);
    };
  }

  /* [03.2_ONCE] */
  function once(eventName, handler) {
    if (!isValidEventName(eventName) || !isValidHandler(handler)) {
      return function noop() {};
    }

    function wrappedHandler(payload) {
      off(eventName, wrappedHandler);
      handler(payload);
    }

    return on(eventName, wrappedHandler);
  }

  /* [03.3_OFF] */
  function off(eventName, handler) {
    if (!isValidEventName(eventName)) {
      return;
    }

    var key = eventName.trim();
    var list = listenersMap[key];
    if (!list || list.length === 0) {
      return;
    }

    if (!isValidHandler(handler)) {
      delete listenersMap[key];
      return;
    }

    listenersMap[key] = list.filter(function (fn) {
      return fn !== handler;
    });

    if (listenersMap[key].length === 0) {
      delete listenersMap[key];
    }
  }

  /* ==========================================================================
   * [04_EMISION_Y_UTILIDADES]
   * ========================================================================== */

  /* [04.1_EMIT] */
  function emit(eventName, payload) {
    if (!isValidEventName(eventName)) {
      return 0;
    }

    var key = eventName.trim();
    var list = listenersMap[key];
    if (!list || list.length === 0) {
      return 0;
    }

    // Copia defensiva por si un handler se desuscribe durante la iteración
    var snapshot = list.slice();
    var invoked = 0;

    for (var i = 0; i < snapshot.length; i++) {
      try {
        snapshot[i](payload);
        invoked++;
      } catch (err) {
        console.error('[MisNotas.Events] Error en listener de "' + key + '":', err);
      }
    }

    if (debugMode) {
      console.info('[MisNotas.Events] emit:', key, '-> listeners:', invoked);
    }

    return invoked;
  }

  /* [04.2_CLEAR_Y_LIST] */
  function clear(eventName) {
    if (isValidEventName(eventName)) {
      delete listenersMap[eventName.trim()];
      return;
    }
    listenersMap = Object.create(null);
  }

  function listEvents() {
    return Object.keys(listenersMap);
  }

  function setDebug(enabled) {
    debugMode = Boolean(enabled);
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      on: on,
      once: once,
      off: off,
      emit: emit,
      clear: clear,
      listEvents: listEvents,
      setDebug: setDebug
    });
  } catch (initError) {
    console.error('[MisNotas.Events] Fallo crítico al inicializar el bus de eventos:', initError);
  }
})(window);

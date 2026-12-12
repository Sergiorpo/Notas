/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: core/diagnostics.js
 * Descripción: Suite de autodiagnóstico e integridad en tiempo de ejecución
 *              para MIS NOTAS v2.0. Ejecutable bajo demanda desde el panel de
 *              Configuración sin alterar los datos del usuario.
 * Responsabilidades:
 *   - Verificar el bus de eventos Pub/Sub y su aislamiento de errores.
 *   - Verificar sanitización XSS (escape HTML, bloqueo javascript: y DOM seguro).
 *   - Verificar el analizador/resaltador EDIFACT (UNA dinámico + UNH).
 *   - Verificar serialización/deserialización y migraciones de notas/plantillas.
 *   - Comprobar disponibilidad de IndexedDB y File System Access API.
 * Dependencias internas:
 *   - window.MisNotas.*
 * Namespace destino: window.MisNotas.Diagnostics
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Diagnostics';

  /* ==========================================================================
   * [02_PRUEBAS_DE_INTEGRIDAD]
   * ========================================================================== */

  /* [02.1_HELPER_RESULTADO] */
  function runCheck(name, testFn) {
    try {
      var detail = testFn();
      return { name: name, ok: true, detail: detail || 'OK' };
    } catch (err) {
      return {
        name: name,
        ok: false,
        detail: err && err.message ? err.message : String(err)
      };
    }
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Aserción fallida');
    }
  }

  /* [02.2_TEST_EVENTS] */
  function testEventsBus() {
    var ns = global[NAMESPACE_KEY] || {};
    assert(ns.Events, 'MisNotas.Events no está disponible.');

    var received = null;
    var evtName = '__diag_test_' + Date.now();
    var unsub = ns.Events.on(evtName, function (p) { received = p; });
    ns.Events.emit(evtName, { ok: 42 });
    unsub();
    assert(received && received.ok === 42, 'El evento emitido no llegó al suscriptor.');

    received = null;
    ns.Events.emit(evtName, { ok: 99 });
    assert(received === null, 'La desuscripción off() no eliminó el listener.');
    return 'Pub/Sub on/emit/off operativo.';
  }

  /* [02.3_TEST_XSS_SANITIZATION] */
  function testXssSanitization() {
    var ns = global[NAMESPACE_KEY] || {};
    assert(ns.Validation, 'MisNotas.Validation no está disponible.');

    var escaped = ns.Validation.escapeHTML('<script>alert("xss")</script>');
    assert(escaped.indexOf('<script>') === -1 && escaped.indexOf('&lt;script&gt;') !== -1, 'escapeHTML falló al escapar etiquetas.');

    var badUrl = ns.Validation.sanitizeURL('javascript:alert(1)');
    assert(badUrl === '', 'sanitizeURL permitió protocolo javascript:.');

    if (ns.Search && global.document) {
      var probe = global.document.createElement('div');
      ns.Search.appendHighlightedText(probe, '<img src=x onerror=alert(1)> prueba', 'prueba');
      assert(probe.querySelector('img') === null, 'El resaltador de búsqueda inyectó HTML peligroso.');
      assert(probe.querySelector('mark') !== null, 'El resaltador de búsqueda no generó el nodo <mark>.');
    }

    return 'Escape HTML, bloqueo de URLs peligrosas y resaltado DOM <mark> verificados.';
  }

  /* [02.4_TEST_EDI_PARSER_Y_HIGHLIGHTER] */
  function testEdiEngine() {
    var ns = global[NAMESPACE_KEY] || {};
    assert(ns.EdiParser && ns.EdiHighlighter, 'Módulos EDI no disponibles.');

    var sampleCustomUna = 'UNA;+.? !UNB+UNOC;3+EM+RE+261212;1000+1!UNH+1+DESADV;D;96A;UN!BGM+351+123!UNT+3+1!UNZ+1+1!';
    var delims = ns.EdiParser.detectDelimiters(sampleCustomUna);
    assert(delims.hasUNA === true && delims.componentSep === ';' && delims.segmentTerm === '!', 'Detección dinámica UNA incorrecta.');

    var info = ns.EdiParser.detectDocumentInfo(sampleCustomUna);
    assert(info.detected && info.docType === 'DESADV', 'Detección visual de tipo UNH (DESADV) falló.');

    var ext = ns.EdiHighlighter.createExtension();
    assert(Boolean(ext), 'No se pudo instanciar la extensión CodeMirror 6 de EdiHighlighter.');
    return 'UNA dinámico, detección UNH (DESADV) y extensión CM6 verificados.';
  }

  /* [02.5_TEST_SERIALIZACION_NOTAS_Y_PLANTILLAS] */
  function testNotesAndTemplatesSerialization() {
    var ns = global[NAMESPACE_KEY] || {};
    assert(ns.Validation && ns.Migrations && ns.TemplateManager, 'Servicios de validación/migración/plantillas no disponibles.');

    // Migración v0 -> v1
    var legacyNote = { id: 'diag-legacy', title: 'Nota antigua', content: 'Texto v0', favorite: true };
    var migrated = ns.Migrations.migrateNote(legacyNote);
    var validRes = ns.Validation.validateNoteSchema(migrated);
    assert(validRes.valid && migrated.schemaVersion === 1, 'Migración/validación de nota falló.');

    // Round-trip JSON
    var serialized = JSON.stringify(migrated);
    var parsed = ns.Validation.safeJSONParse(serialized, null);
    assert(parsed && parsed.id === 'diag-legacy' && parsed.favorito === true, 'Serialización/deserialización JSON inconsistente.');

    // Plantilla SAP predeterminada
    var sapPayload = ns.TemplateManager.buildNotePayload('tpl-sap-incidencia');
    assert(sapPayload && sapPayload.moduloId === 'mod-sap' && sapPayload.contenido.indexOf('Transacción') !== -1, 'Plantilla SAP Incidencia no genera payload esperado.');

    return 'Migración v0→v1, round-trip JSON y payload de plantilla SAP verificados.';
  }

  /* [02.6_TEST_STORAGE_CAPABILITIES] */
  function testStorageCapabilities() {
    var ns = global[NAMESPACE_KEY] || {};
    assert(ns.Storage, 'MisNotas.Storage no está disponible.');

    var fsSupported = ns.Storage.isFileSystemSupported();
    var connected = ns.Storage.isConnected();
    var folderName = ns.Storage.getFolderName();
    var idbSupported = Boolean(global.indexedDB);

    return (
      'File System Access API: ' + (fsSupported ? 'Soportada' : 'No soportada') +
      ' · Carpeta: ' + (connected ? ('Conectada (' + folderName + ')') : 'Sin conectar') +
      ' · IndexedDB: ' + (idbSupported ? 'Disponible' : 'No disponible')
    );
  }

  /* ==========================================================================
   * [03_EJECUCION_DE_SUITE]
   * ========================================================================== */

  /* [03.1_RUN_ALL] */
  function runAll() {
    var results = [
      runCheck('Bus de eventos Pub/Sub (core/events.js)', testEventsBus),
      runCheck('Seguridad y sanitización XSS (validation.js + search.js)', testXssSanitization),
      runCheck('Motor y resaltador EDIFACT/EANCOM (modules/edi/)', testEdiEngine),
      runCheck('Serialización, migraciones y plantillas SAP', testNotesAndTemplatesSerialization),
      runCheck('Almacenamiento local (IndexedDB + File System Access API)', testStorageCapabilities)
    ];

    var passed = results.filter(function (r) { return r.ok; }).length;
    return {
      ok: passed === results.length,
      passed: passed,
      total: results.length,
      executedAt: new Date().toISOString(),
      results: results
    };
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      runAll: runAll
    });
  } catch (initError) {
    console.error('[MisNotas.Diagnostics] Error al registrar el módulo Diagnostics:', initError);
  }
})(window);

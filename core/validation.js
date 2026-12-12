/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: core/validation.js
 * Descripción: Sanitización estricta contra XSS y validación de esquemas JSON
 *              para notas (schemaVersion 1), categorías, configuración y módulos.
 * Responsabilidades:
 *   - Escapar HTML y limpiar cadenas introducidas por el usuario.
 *   - Validar URLs seguras y colores hexadecimales.
 *   - Validar integridad estructural de objetos JSON antes de persistir o renderizar.
 *   - Parseo JSON seguro con control de errores.
 * Dependencias internas: Ninguna.
 * Namespace destino: window.MisNotas.Validation
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Validation';

  var HTML_ESCAPE_MAP = Object.freeze({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '/': '&#x2F;',
    '`': '&#x60;',
    '=': '&#x3D;'
  });

  var ALLOWED_THEMES = Object.freeze(['light', 'dark']);
  var ALLOWED_EDITOR_TYPES = Object.freeze(['texto', 'codigo', 'edi']);
  var ALLOWED_PROTOCOLS = Object.freeze(['http:', 'https:', 'mailto:']);
  var HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  var MAX_TITLE_LENGTH = 200;
  var MAX_CAT_NAME_LENGTH = 60;
  var MAX_LANG_LENGTH = 40;

  /* ==========================================================================
   * [02_SANITIZACION_XSS]
   * ========================================================================== */

  /* [02.1_ESCAPE_HTML] */
  function escapeHTML(value) {
    if (value === null || value === undefined) {
      return '';
    }
    return String(value).replace(/[&<>"'`=\/]/g, function (char) {
      return HTML_ESCAPE_MAP[char];
    });
  }

  /* [02.2_SANITIZE_TEXT] */
  function sanitizeText(value, maxLength) {
    if (typeof value !== 'string') {
      return '';
    }
    var cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (typeof maxLength === 'number' && maxLength > 0 && cleaned.length > maxLength) {
      return cleaned.slice(0, maxLength);
    }
    return cleaned;
  }

  /* [02.3_SANITIZE_MULTILINE] */
  function sanitizeMultiline(value) {
    if (typeof value !== 'string') {
      return '';
    }
    return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }

  /* [02.4_SANITIZE_COLOR_Y_URL] */
  function sanitizeHexColor(value, fallbackHex) {
    var fallback = typeof fallbackHex === 'string' ? fallbackHex : '#64748b';
    if (typeof value !== 'string') {
      return fallback;
    }
    var trimmed = value.trim();
    return HEX_COLOR_REGEX.test(trimmed) ? trimmed : fallback;
  }

  function sanitizeURL(rawUrl) {
    if (typeof rawUrl !== 'string') {
      return '';
    }
    var trimmed = rawUrl.trim();
    if (!trimmed) {
      return '';
    }
    try {
      var parsed = new URL(trimmed);
      if (ALLOWED_PROTOCOLS.indexOf(parsed.protocol) === -1) {
        return '';
      }
      return parsed.href;
    } catch (_err) {
      return '';
    }
  }

  /* ==========================================================================
   * [03_VALIDACION_DE_ESQUEMAS_JSON]
   * ========================================================================== */

  /* [03.1_HELPER_RESULTADO] */
  function buildResult(valid, errors) {
    return {
      valid: Boolean(valid),
      errors: Array.isArray(errors) ? errors : []
    };
  }

  /* [03.2_VALIDATE_NOTE_SCHEMA] */
  function validateNoteSchema(note) {
    var errors = [];
    if (!note || typeof note !== 'object' || Array.isArray(note)) {
      return buildResult(false, ['La nota debe ser un objeto JSON válido.']);
    }

    if (typeof note.schemaVersion !== 'number' || note.schemaVersion < 1) {
      errors.push('El campo "schemaVersion" debe ser un número entero >= 1.');
    }
    if (typeof note.id !== 'string' || !note.id.trim()) {
      errors.push('El campo "id" es obligatorio.');
    }
    if (typeof note.titulo !== 'string') {
      errors.push('El campo "titulo" debe ser una cadena de texto.');
    } else if (note.titulo.length > MAX_TITLE_LENGTH) {
      errors.push('El campo "titulo" excede el máximo de ' + MAX_TITLE_LENGTH + ' caracteres.');
    }
    if (typeof note.contenido !== 'string') {
      errors.push('El campo "contenido" debe ser una cadena de texto.');
    }
    if (ALLOWED_EDITOR_TYPES.indexOf(note.tipoEditor) === -1) {
      errors.push('El campo "tipoEditor" debe ser texto, codigo o edi.');
    }
    if (typeof note.lenguaje !== 'string' || note.lenguaje.length > MAX_LANG_LENGTH) {
      errors.push('El campo "lenguaje" debe ser texto válido.');
    }
    if (typeof note.categoriaId !== 'string' || !note.categoriaId.trim()) {
      errors.push('El campo "categoriaId" es obligatorio.');
    }
    if (note.moduloId !== null && typeof note.moduloId !== 'string') {
      errors.push('El campo "moduloId" debe ser string o null.');
    }
    if (note.plantillaId !== null && typeof note.plantillaId !== 'string') {
      errors.push('El campo "plantillaId" debe ser string o null.');
    }
    if (typeof note.favorito !== 'boolean') {
      errors.push('El campo "favorito" debe ser booleano.');
    }
    if (typeof note.enPapelera !== 'boolean') {
      errors.push('El campo "enPapelera" debe ser booleano.');
    }
    if (typeof note.color !== 'string' || (note.color !== '' && !HEX_COLOR_REGEX.test(note.color))) {
      errors.push('El campo "color" debe estar vacío o ser un color hexadecimal.');
    }
    if (typeof note.fechaCreacion !== 'string' || !note.fechaCreacion.trim()) {
      errors.push('El campo "fechaCreacion" es obligatorio.');
    }
    if (typeof note.fechaModificacion !== 'string' || !note.fechaModificacion.trim()) {
      errors.push('El campo "fechaModificacion" es obligatorio.');
    }

    return buildResult(errors.length === 0, errors);
  }

  /* [03.3_VALIDATE_CATEGORY_SCHEMA] */
  function validateCategorySchema(category) {
    var errors = [];
    if (!category || typeof category !== 'object' || Array.isArray(category)) {
      return buildResult(false, ['La categoría debe ser un objeto JSON válido.']);
    }

    if (typeof category.id !== 'string' || !category.id.trim()) {
      errors.push('El campo "id" de la categoría es obligatorio.');
    }
    if (typeof category.nombre !== 'string' || !category.nombre.trim()) {
      errors.push('El campo "nombre" de la categoría es obligatorio.');
    } else if (category.nombre.length > MAX_CAT_NAME_LENGTH) {
      errors.push('El nombre de la categoría excede ' + MAX_CAT_NAME_LENGTH + ' caracteres.');
    }
    if (typeof category.color !== 'string' || !HEX_COLOR_REGEX.test(category.color)) {
      errors.push('El campo "color" debe ser un código hexadecimal válido (ej. #2563eb).');
    }
    if (typeof category.icono !== 'string') {
      errors.push('El campo "icono" debe ser una cadena de texto.');
    }
    if (typeof category.orden !== 'number' || !isFinite(category.orden)) {
      errors.push('El campo "orden" debe ser numérico.');
    }

    return buildResult(errors.length === 0, errors);
  }

  /* [03.4_VALIDATE_SETTINGS_SCHEMA] */
  function validateSettingsSchema(settings) {
    var errors = [];
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return buildResult(false, ['La configuración debe ser un objeto JSON válido.']);
    }

    if (settings.theme !== undefined) {
      if (typeof settings.theme !== 'string' || !/^[a-z0-9][a-z0-9_-]{1,40}$/.test(settings.theme)) {
        errors.push('Identificador de tema inválido.');
      }
    }
    if (settings.editorFontSize !== undefined) {
      if (typeof settings.editorFontSize !== 'number' || !isFinite(settings.editorFontSize) || settings.editorFontSize < 11 || settings.editorFontSize > 24) {
        errors.push('El tamaño de fuente del editor debe estar entre 11 y 24 px.');
      }
    }
    if (settings.autosaveIntervalMs !== undefined) {
      if (typeof settings.autosaveIntervalMs !== 'number' || !isFinite(settings.autosaveIntervalMs) || settings.autosaveIntervalMs < 300 || settings.autosaveIntervalMs > 10000) {
        errors.push('El intervalo de autoguardado debe estar entre 300 y 10000 ms.');
      }
    }

    return buildResult(errors.length === 0, errors);
  }

  /* [03.5_VALIDATE_MODULE_MANIFEST] */
  function validateModuleManifest(manifest) {
    var errors = [];
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return buildResult(false, ['El manifiesto del módulo debe ser un objeto válido.']);
    }

    var idPattern = /^[a-z0-9][a-z0-9_-]{1,48}$/;
    if (typeof manifest.id !== 'string' || !idPattern.test(manifest.id)) {
      errors.push('El "id" del módulo debe ser minúsculas alfanuméricas (2-49 chars).');
    }
    if (typeof manifest.name !== 'string' || !manifest.name.trim()) {
      errors.push('El campo "name" del módulo es obligatorio.');
    }
    if (typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)) {
      errors.push('El campo "version" debe cumplir formato semver (ej. 1.0.0).');
    }
    if (typeof manifest.init !== 'function') {
      errors.push('El módulo debe definir una función "init(api)".');
    }

    return buildResult(errors.length === 0, errors);
  }

  /* ==========================================================================
   * [04_PARSEO_JSON_SEGURO]
   * ========================================================================== */

  /* [04.1_SAFE_JSON_PARSE] */
  function safeJSONParse(rawString, fallbackValue) {
    if (typeof rawString !== 'string' || !rawString.trim()) {
      return fallbackValue;
    }
    try {
      return JSON.parse(rawString);
    } catch (_err) {
      return fallbackValue;
    }
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      escapeHTML: escapeHTML,
      sanitizeText: sanitizeText,
      sanitizeMultiline: sanitizeMultiline,
      sanitizeHexColor: sanitizeHexColor,
      sanitizeURL: sanitizeURL,
      validateNoteSchema: validateNoteSchema,
      validateCategorySchema: validateCategorySchema,
      validateSettingsSchema: validateSettingsSchema,
      validateModuleManifest: validateModuleManifest,
      safeJSONParse: safeJSONParse
    });
  } catch (initError) {
    console.error('[MisNotas.Validation] Error al registrar el módulo de validación:', initError);
  }
})(window);

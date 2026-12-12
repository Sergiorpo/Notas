/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/edi/edi-parser.js
 * Descripción: Analizador léxico ligero y no destructivo para mensajes
 *              EDIFACT / EANCOM. Detecta dinámicamente el segmento UNA,
 *              tokeniza segmentos/separadores respetando el carácter de escape
 *              y extrae información visual del tipo de documento desde UNH.
 * Responsabilidades:
 *   - Detectar separadores dinámicos a partir del segmento UNA si existe.
 *   - Clasificar etiquetas de segmento (cabecera/cierre, negocio, estándar)
 *     y separadores con sus offsets exactos (sin alterar jamás el texto).
 *   - Extraer tipo de mensaje (ORDERS, ORDRSP, INVOIC, DESADV, RECADV, etc.)
 *     y versión desde el segmento UNH para visualización informativa.
 * Dependencias internas: Ninguna.
 * Namespace destino: window.MisNotas.EdiParser
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'EdiParser';

  var DEFAULT_DELIMITERS = Object.freeze({
    hasUNA: false,
    componentSep: ':',
    elementSep: '+',
    decimalMark: '.',
    releaseChar: '?',
    reserved: ' ',
    segmentTerm: '\''
  });

  var ENVELOPE_SEGMENTS = Object.freeze({
    UNA: true,
    UNB: true,
    UNH: true,
    UNT: true,
    UNZ: true,
    UNG: true,
    UNE: true
  });

  var BUSINESS_SEGMENTS = Object.freeze({
    BGM: true,
    DTM: true,
    NAD: true,
    LIN: true,
    QTY: true,
    PRI: true,
    TAX: true,
    PIA: true,
    IMD: true,
    MOA: true,
    RFF: true,
    CPS: true,
    PAC: true,
    PCI: true,
    GIN: true,
    CUX: true,
    ALC: true
  });

  var KNOWN_DOC_TYPES = Object.freeze({
    ORDERS: 'Pedido de compra',
    ORDRSP: 'Respuesta de pedido',
    INVOIC: 'Factura',
    DESADV: 'Aviso de expedición (Albarán)',
    RECADV: 'Aviso de recepción',
    PRICAT: 'Catálogo de precios',
    SLSRPT: 'Informe de ventas',
    INVRPT: 'Informe de inventario',
    REMADV: 'Aviso de pago'
  });

  /* ==========================================================================
   * [02_DETECCION_DE_SEPARADORES_UNA]
   * ========================================================================== */

  /* [02.1_DETECT_DELIMITERS] */
  function detectDelimiters(text) {
    if (typeof text !== 'string' || text.length < 9) {
      return Object.assign({}, DEFAULT_DELIMITERS);
    }

    // Saltar posible BOM o espacios iniciales sin modificar el texto
    var startIdx = 0;
    while (startIdx < text.length && (text.charCodeAt(startIdx) === 0xFEFF || text[startIdx] === ' ' || text[startIdx] === '\r' || text[startIdx] === '\n' || text[startIdx] === '\t')) {
      startIdx++;
    }

    if (text.slice(startIdx, startIdx + 3) === 'UNA' && startIdx + 9 <= text.length) {
      return {
        hasUNA: true,
        componentSep: text[startIdx + 3],
        elementSep: text[startIdx + 4],
        decimalMark: text[startIdx + 5],
        releaseChar: text[startIdx + 6],
        reserved: text[startIdx + 7],
        segmentTerm: text[startIdx + 8]
      };
    }

    return Object.assign({}, DEFAULT_DELIMITERS);
  }

  /* [02.2_CLASIFICAR_ETIQUETA_SEGMENTO] */
  function classifySegmentTag(tag) {
    if (ENVELOPE_SEGMENTS[tag]) {
      return 'envelope';
    }
    if (BUSINESS_SEGMENTS[tag]) {
      return 'business';
    }
    return 'segment';
  }

  /* ==========================================================================
   * [03_TOKENIZACION_NO_DESTRUCTIVA]
   * ========================================================================== */

  /* [03.1_TOKENIZE_EDI] */
  function tokenizeEdi(text) {
    var delimiters = detectDelimiters(text);
    var tokens = [];
    if (typeof text !== 'string' || text.length === 0) {
      return { delimiters: delimiters, tokens: tokens, segmentCount: 0 };
    }

    var len = text.length;
    var i = 0;
    var atSegmentStart = true;
    var segmentCount = 0;

    while (i < len) {
      var ch = text[i];

      // Saltar saltos de línea y espacios entre segmentos
      if (atSegmentStart && (ch === '\n' || ch === '\r' || ch === ' ' || ch === '\t' || text.charCodeAt(i) === 0xFEFF)) {
        i++;
        continue;
      }

      if (atSegmentStart) {
        // Caso especial: segmento UNA completo (9 caracteres exactos)
        if (text.slice(i, i + 3) === 'UNA' && i + 9 <= len) {
          tokens.push({ from: i, to: i + 3, kind: 'envelope', tag: 'UNA' });
          tokens.push({ from: i + 3, to: i + 8, kind: 'sep-component' });
          tokens.push({ from: i + 8, to: i + 9, kind: 'sep-segment' });
          segmentCount++;
          i += 9;
          atSegmentStart = true;
          continue;
        }

        // Detectar etiqueta de segmento estándar (3 caracteres alfanuméricos mayúsculos)
        var candidateTag = text.slice(i, i + 3);
        var nextChar = i + 3 < len ? text[i + 3] : '';
        if (
          /^[A-Z0-9]{3}$/.test(candidateTag) &&
          (nextChar === delimiters.elementSep || nextChar === delimiters.segmentTerm || nextChar === '' || nextChar === '\r' || nextChar === '\n')
        ) {
          tokens.push({
            from: i,
            to: i + 3,
            kind: classifySegmentTag(candidateTag),
            tag: candidateTag
          });
          segmentCount++;
          i += 3;
          atSegmentStart = false;
          continue;
        }

        atSegmentStart = false;
      }

      // Carácter de escape (por defecto '?')
      if (delimiters.releaseChar && ch === delimiters.releaseChar && i + 1 < len) {
        tokens.push({ from: i, to: i + 2, kind: 'escape' });
        i += 2;
        continue;
      }

      // Terminador de segmento (por defecto ')
      if (ch === delimiters.segmentTerm) {
        tokens.push({ from: i, to: i + 1, kind: 'sep-segment' });
        atSegmentStart = true;
        i++;
        continue;
      }

      // Separador de elemento (por defecto +)
      if (ch === delimiters.elementSep) {
        tokens.push({ from: i, to: i + 1, kind: 'sep-element' });
        i++;
        continue;
      }

      // Separador de subelemento (por defecto :)
      if (ch === delimiters.componentSep) {
        tokens.push({ from: i, to: i + 1, kind: 'sep-component' });
        i++;
        continue;
      }

      i++;
    }

    return {
      delimiters: delimiters,
      tokens: tokens,
      segmentCount: segmentCount
    };
  }

  /* ==========================================================================
   * [04_DETECCION_VISUAL_DE_DOCUMENTO_UNH]
   * ========================================================================== */

  /* [04.1_SPLIT_CON_ESCAPE] */
  function splitEscaped(str, sep, releaseChar) {
    var parts = [];
    var current = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (releaseChar && ch === releaseChar && i + 1 < str.length) {
        current += str[i + 1];
        i++;
        continue;
      }
      if (ch === sep) {
        parts.push(current);
        current = '';
        continue;
      }
      current += ch;
    }
    parts.push(current);
    return parts;
  }

  /* [04.2_DETECT_DOCUMENT_INFO] */
  function detectDocumentInfo(text) {
    var delimiters = detectDelimiters(text);
    if (typeof text !== 'string' || !text.trim()) {
      return {
        detected: false,
        docType: null,
        docLabel: '',
        version: '',
        hasUNA: delimiters.hasUNA,
        delimiters: delimiters,
        segmentCount: 0
      };
    }

    var rawSegments = splitEscaped(text, delimiters.segmentTerm, delimiters.releaseChar);
    var segmentCount = 0;
    var docType = null;
    var version = '';

    for (var i = 0; i < rawSegments.length; i++) {
      var seg = rawSegments[i].replace(/^[\r\n\s\uFEFF]+/, '');
      if (!seg) continue;
      segmentCount++;

      if (!docType && seg.slice(0, 3) === 'UNH' && seg[3] === delimiters.elementSep) {
        var elements = splitEscaped(seg, delimiters.elementSep, delimiters.releaseChar);
        if (elements.length >= 3 && elements[2]) {
          var components = splitEscaped(elements[2], delimiters.componentSep, delimiters.releaseChar);
          if (components[0]) {
            docType = components[0].trim().toUpperCase();
          }
          if (components.length >= 3) {
            version = (components[1] || '').trim() + (components[2] || '').trim();
          }
        }
      }
    }

    return {
      detected: Boolean(docType),
      docType: docType,
      docLabel: docType ? (KNOWN_DOC_TYPES[docType] || 'Mensaje EDIFACT') : '',
      version: version,
      hasUNA: delimiters.hasUNA,
      delimiters: delimiters,
      segmentCount: segmentCount
    };
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      DEFAULT_DELIMITERS: DEFAULT_DELIMITERS,
      KNOWN_DOC_TYPES: KNOWN_DOC_TYPES,
      detectDelimiters: detectDelimiters,
      tokenizeEdi: tokenizeEdi,
      detectDocumentInfo: detectDocumentInfo
    });
  } catch (initError) {
    console.error('[MisNotas.EdiParser] Error al registrar el analizador EDI:', initError);
  }
})(window);

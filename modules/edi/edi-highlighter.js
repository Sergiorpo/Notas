/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: modules/edi/edi-highlighter.js
 * Descripción: Extensión de resaltado visual EDIFACT / EANCOM para CodeMirror 6.
 *              Aplica decoraciones de color diferenciadas para cabeceras/cierres,
 *              segmentos de negocio, segmentos estándar y separadores sin alterar
 *              jamás ningún carácter del contenido original.
 * Responsabilidades:
 *   - Construir un `ViewPlugin` de CodeMirror 6 apoyado en `EdiParser`.
 *   - Recalcular decoraciones dinámicamente cuando el documento cambia (incluido
 *     si el usuario añade o modifica el segmento `UNA`).
 *   - Respetar el tema claro y oscuro mediante clases CSS semánticas.
 * Dependencias internas:
 *   - window.CM6
 *   - window.MisNotas.EdiParser
 * Namespace destino: window.MisNotas.EdiHighlighter
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'EdiHighlighter';

  /** Cache de marcas de decoración para evitar recrear objetos en cada frame */
  var decorationMarks = null;

  /* ==========================================================================
   * [02_DECORACIONES_Y_CONSTRUCCION]
   * ========================================================================== */

  /* [02.1_OBTENER_MARCAS] */
  function getMarks() {
    if (decorationMarks) {
      return decorationMarks;
    }
    var cm6 = global.CM6;
    if (!cm6 || !cm6.view || !cm6.view.Decoration) {
      return null;
    }
    var Decoration = cm6.view.Decoration;
    decorationMarks = Object.freeze({
      envelope: Decoration.mark({ class: 'cm-edi-envelope' }),
      business: Decoration.mark({ class: 'cm-edi-business' }),
      segment: Decoration.mark({ class: 'cm-edi-segment' }),
      'sep-segment': Decoration.mark({ class: 'cm-edi-sep-segment' }),
      'sep-element': Decoration.mark({ class: 'cm-edi-sep-element' }),
      'sep-component': Decoration.mark({ class: 'cm-edi-sep-component' }),
      escape: Decoration.mark({ class: 'cm-edi-escape' })
    });
    return decorationMarks;
  }

  /* [02.2_BUILD_DECORATIONS] */
  function buildDecorations(view) {
    var cm6 = global.CM6;
    var ns = global[NAMESPACE_KEY] || {};
    var marks = getMarks();
    if (!cm6 || !ns.EdiParser || !marks) {
      return cm6 && cm6.view ? cm6.view.Decoration.none : null;
    }

    var builder = new cm6.state.RangeSetBuilder();
    var fullText = view.state.doc.toString();
    var result = ns.EdiParser.tokenizeEdi(fullText);
    var tokens = result.tokens;

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      var mark = marks[tok.kind];
      if (mark && tok.to > tok.from && tok.to <= fullText.length) {
        builder.add(tok.from, tok.to, mark);
      }
    }

    return builder.finish();
  }

  /* ==========================================================================
   * [03_EXTENSION_CODEMIRROR_6]
   * ========================================================================== */

  /* [03.1_CREATE_EXTENSION] */
  function createExtension() {
    var cm6 = global.CM6;
    if (!cm6 || !cm6.view || !cm6.view.ViewPlugin) {
      return [];
    }

    function EdiHighlightPlugin(view) {
      this.decorations = buildDecorations(view);
    }

    EdiHighlightPlugin.prototype.update = function (update) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view);
      }
    };

    return cm6.view.ViewPlugin.fromClass(EdiHighlightPlugin, {
      decorations: function (plugin) {
        return plugin.decorations;
      }
    });
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      createExtension: createExtension
    });
  } catch (initError) {
    console.error('[MisNotas.EdiHighlighter] Error al registrar el resaltador EDI:', initError);
  }
})(window);

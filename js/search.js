/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/search.js
 * Descripción: Motor de búsqueda instantánea y filtrado combinable para
 *              MIS NOTAS v2.0. Busca sobre título, contenido, lenguaje, módulo
 *              y plantilla, ordena resultados y resalta coincidencias usando
 *              exclusivamente DOM APIs seguras (`<mark>` y nodos de texto).
 * Responsabilidades:
 *   - Filtrar notas combinando vista, categoría, módulo y tipo de editor.
 *   - Buscar coincidencias en título, contenido, módulo, plantilla y lenguaje.
 *   - Ordenar por fecha de modificación, fecha de creación, título A-Z o categoría.
 *   - Generar fragmentos contextuales y resaltar coincidencias sin `innerHTML`.
 * Dependencias internas:
 *   - window.MisNotas.Categories (opcional)
 *   - window.MisNotas.ModuleManager (opcional)
 *   - window.MisNotas.TemplateManager (opcional)
 * Namespace destino: window.MisNotas.Search
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Search';
  var DEFAULT_SNIPPET_LENGTH = 140;

  /* ==========================================================================
   * [02_RESOLUCION_DE_METADATOS_Y_COINCIDENCIAS]
   * ========================================================================== */

  /* [02.1_RESOLVER_NOMBRES_ASOCIADOS] */
  function getAssociatedNames(note) {
    var ns = global[NAMESPACE_KEY] || {};
    var catName = 'General';
    var modName = '';
    var tplName = '';

    if (ns.Categories && note.categoriaId) {
      var cat = ns.Categories.getById(note.categoriaId);
      if (cat && cat.nombre) catName = cat.nombre;
    }
    if (ns.ModuleManager && note.moduloId) {
      var mod = ns.ModuleManager.getById(note.moduloId);
      if (mod && mod.nombre) modName = mod.nombre;
    }
    if (ns.TemplateManager && note.plantillaId) {
      var tpl = ns.TemplateManager.getById(note.plantillaId);
      if (tpl && tpl.nombre) tplName = tpl.nombre;
    }

    return {
      categoria: catName,
      modulo: modName,
      plantilla: tplName
    };
  }

  /* [02.2_COMPROBAR_COINCIDENCIA_DE_TEXTO] */
  function matchesQuery(note, normalizedQuery, names) {
    if (!normalizedQuery) return true;

    var haystack = [
      note.titulo || '',
      note.contenido || '',
      note.lenguaje || '',
      note.tipoEditor || '',
      names.categoria || '',
      names.modulo || '',
      names.plantilla || ''
    ].join(' ').toLowerCase();

    return haystack.indexOf(normalizedQuery) !== -1;
  }

  /* ==========================================================================
   * [03_FILTRADO_COMBINABLE_Y_ORDENACION]
   * ========================================================================== */

  /* [03.1_SEARCH_AND_FILTER] */
  function searchAndFilter(notesList, criteria) {
    if (!Array.isArray(notesList)) {
      return [];
    }

    var opts = criteria && typeof criteria === 'object' ? criteria : {};
    var view = opts.view || 'all';
    var categoriaId = opts.categoriaId || '';
    var moduloId = opts.moduloId || '';
    var tipoEditor = opts.tipoEditor || '';
    var normalizedQuery = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';
    var sortBy = opts.sortBy || 'fechaModificacion';

    var decorated = [];

    for (var i = 0; i < notesList.length; i++) {
      var note = notesList[i];
      if (!note) continue;

      // 1. Filtro por vista principal
      if (view === 'trash') {
        if (!note.enPapelera) continue;
      } else {
        if (note.enPapelera) continue;
        if (view === 'favorites' && !note.favorito) continue;
        if (view === 'category' && categoriaId && note.categoriaId !== categoriaId) continue;
      }

      // 2. Filtros combinables adicionales
      if (view !== 'category' && categoriaId && note.categoriaId !== categoriaId) {
        continue;
      }
      if (moduloId && note.moduloId !== moduloId) {
        continue;
      }
      if (tipoEditor && note.tipoEditor !== tipoEditor) {
        continue;
      }

      // 3. Búsqueda instantánea multi-campo
      var names = getAssociatedNames(note);
      if (!matchesQuery(note, normalizedQuery, names)) {
        continue;
      }

      decorated.push({ note: note, names: names });
    }

    // 4. Ordenación
    decorated.sort(function (a, b) {
      if (sortBy === 'titulo') {
        return (a.note.titulo || '').localeCompare(b.note.titulo || '', 'es', { sensitivity: 'base' });
      }
      if (sortBy === 'categoria') {
        var cmpCat = (a.names.categoria || '').localeCompare(b.names.categoria || '', 'es', { sensitivity: 'base' });
        if (cmpCat !== 0) return cmpCat;
        return new Date(b.note.fechaModificacion).getTime() - new Date(a.note.fechaModificacion).getTime();
      }
      if (sortBy === 'fechaCreacion') {
        return new Date(b.note.fechaCreacion).getTime() - new Date(a.note.fechaCreacion).getTime();
      }
      return new Date(b.note.fechaModificacion).getTime() - new Date(a.note.fechaModificacion).getTime();
    });

    return decorated.map(function (item) {
      return item.note;
    });
  }

  /* ==========================================================================
   * [04_FRAGMENTOS_Y_RESALTADO_SEGURO_DOM]
   * ========================================================================== */

  /* [04.1_BUILD_SNIPPET] */
  function buildSnippet(content, query, maxLen) {
    var limit = typeof maxLen === 'number' && maxLen > 20 ? maxLen : DEFAULT_SNIPPET_LENGTH;
    var clean = String(content || '').replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'Sin contenido todavía...';

    var q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    if (!q) {
      return clean.length > limit ? (clean.slice(0, limit) + '…') : clean;
    }

    var idx = clean.toLowerCase().indexOf(q);
    if (idx === -1) {
      return clean.length > limit ? (clean.slice(0, limit) + '…') : clean;
    }

    var start = Math.max(0, idx - 36);
    var end = Math.min(clean.length, start + limit);
    var prefix = start > 0 ? '…' : '';
    var suffix = end < clean.length ? '…' : '';
    return prefix + clean.slice(start, end) + suffix;
  }

  /* [04.2_APPEND_HIGHLIGHTED_TEXT_SEGURO] */
  function appendHighlightedText(containerEl, rawText, query) {
    if (!containerEl) return;
    var doc = global.document;
    var text = String(rawText || '');
    var q = typeof query === 'string' ? query.trim() : '';

    while (containerEl.firstChild) {
      containerEl.removeChild(containerEl.firstChild);
    }

    if (!q || !text) {
      containerEl.appendChild(doc.createTextNode(text));
      return;
    }

    var lowerText = text.toLowerCase();
    var lowerQuery = q.toLowerCase();
    var queryLen = lowerQuery.length;
    var cursor = 0;

    while (cursor < text.length) {
      var matchIdx = lowerText.indexOf(lowerQuery, cursor);
      if (matchIdx === -1) {
        containerEl.appendChild(doc.createTextNode(text.slice(cursor)));
        break;
      }

      if (matchIdx > cursor) {
        containerEl.appendChild(doc.createTextNode(text.slice(cursor, matchIdx)));
      }

      var mark = doc.createElement('mark');
      mark.className = 'search-highlight';
      mark.textContent = text.slice(matchIdx, matchIdx + queryLen);
      containerEl.appendChild(mark);

      cursor = matchIdx + queryLen;
    }
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      searchAndFilter: searchAndFilter,
      buildSnippet: buildSnippet,
      appendHighlightedText: appendHighlightedText
    });
  } catch (initError) {
    console.error('[MisNotas.Search] Error al registrar el módulo de búsqueda:', initError);
  }
})(window);

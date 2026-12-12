/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/exporters.js
 * Descripción: Motor de exportación offline para notas técnicas de MIS NOTAS v2.0
 *              en formatos TXT, Markdown (.md) y PDF imprimible (@media print).
 *              Preparado con estructura extensible para futura exportación en lote.
 * Responsabilidades:
 *   - Generar nombres de archivo seguros a partir del título de la nota.
 *   - Exportar a TXT preservando saltos de línea exactos y metadatos opcionales.
 *   - Exportar a Markdown (.md) con cabecera, metadatos y bloques de código
 *     cercados automáticos para notas de Código o EDI sin alterar el contenido.
 *   - Renderizar hoja imprimible segura (sin innerHTML) para PDF vía window.print()
 *     con opciones de numeración de líneas y colores de sintaxis.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Categories
 *   - window.MisNotas.ModuleManager (opcional)
 *   - window.MisNotas.EdiParser (opcional, para coloreado EDI en PDF)
 * Namespace destino: window.MisNotas.Exporters
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Exporters';

  /* ==========================================================================
   * [02_UTILIDADES_DE_ARCHIVO_Y_METADATOS]
   * ========================================================================== */

  /* [02.1_SANITIZAR_NOMBRE_ARCHIVO] */
  function buildSafeFilename(title, extension) {
    var base = String(title || 'nota_tecnica')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80);

    if (!base) {
      base = 'nota_tecnica';
    }
    return base + '.' + extension;
  }

  /* [02.2_RESOLVER_METADATOS_NOTA] */
  function resolveNoteMeta(note) {
    var ns = global[NAMESPACE_KEY] || {};
    var catObj = ns.Categories && note.categoriaId ? ns.Categories.getById(note.categoriaId) : null;
    var modObj = ns.ModuleManager && note.moduloId ? ns.ModuleManager.getById(note.moduloId) : null;

    function fmtDate(iso) {
      if (!iso) return '—';
      try {
        var d = new Date(iso);
        return isNaN(d.getTime()) ? String(iso) : d.toLocaleString('es-ES');
      } catch (_err) {
        return String(iso);
      }
    }

    return {
      titulo: note.titulo || 'Nota sin título',
      categoria: catObj ? catObj.nombre : 'General',
      modulo: modObj ? modObj.nombre : '',
      tipoEditor: note.tipoEditor || 'texto',
      lenguaje: note.lenguaje || '',
      fechaCreacion: fmtDate(note.fechaCreacion),
      fechaModificacion: fmtDate(note.fechaModificacion)
    };
  }

  /* [02.3_DESCARGAR_TEXTO_LOCAL] */
  function triggerTextDownload(content, filename, mimeType) {
    try {
      var blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
      var url = global.URL.createObjectURL(blob);
      var link = global.document.createElement('a');
      link.href = url;
      link.download = filename;
      global.document.body.appendChild(link);
      link.click();
      global.document.body.removeChild(link);
      global.setTimeout(function () {
        global.URL.revokeObjectURL(url);
      }, 1500);
      return { ok: true, filename: filename };
    } catch (err) {
      console.error('[MisNotas.Exporters] Error al descargar archivo:', err);
      return { ok: false, error: 'No se pudo descargar el archivo.' };
    }
  }

  /* [02.4_CALCULAR_CERCA_MARKDOWN_SEGURA] */
  function getSafeFence(content) {
    var fence = '```';
    while (String(content || '').indexOf(fence) !== -1) {
      fence += '`';
    }
    return fence;
  }

  /* ==========================================================================
   * [03_EXPORTACION_TXT_Y_MARKDOWN]
   * ========================================================================== */

  /* [03.1_EXPORT_TXT] */
  function exportTXT(note, options) {
    if (!note) return { ok: false, error: 'No hay nota seleccionada.' };
    var opts = options && typeof options === 'object' ? options : {};
    var includeMetadata = opts.includeMetadata !== false;
    var meta = resolveNoteMeta(note);
    var output = '';

    if (includeMetadata) {
      output += 'Título: ' + meta.titulo + '\n';
      output += 'Categoría: ' + meta.categoria + '\n';
      if (meta.modulo) {
        output += 'Módulo: ' + meta.modulo + '\n';
      }
      output += 'Modo: ' + meta.tipoEditor + (meta.lenguaje ? ' (' + meta.lenguaje + ')' : '') + '\n';
      output += 'Creada: ' + meta.fechaCreacion + ' | Modificada: ' + meta.fechaModificacion + '\n';
      output += '------------------------------------------------------------\n\n';
    }

    // Preservar el contenido original exactamente sin modificar saltos de línea
    output += (note.contenido || '');

    var filename = buildSafeFilename(meta.titulo, 'txt');
    var res = triggerTextDownload(output, filename, 'text/plain;charset=utf-8');
    emitExported('txt', note.id, res);
    return res;
  }

  /* [03.2_EXPORT_MARKDOWN] */
  function exportMarkdown(note, options) {
    if (!note) return { ok: false, error: 'No hay nota seleccionada.' };
    var opts = options && typeof options === 'object' ? options : {};
    var includeMetadata = opts.includeMetadata !== false;
    var meta = resolveNoteMeta(note);
    var lines = [];

    lines.push('# ' + meta.titulo);
    lines.push('');

    if (includeMetadata) {
      lines.push('- **Categoría:** ' + meta.categoria);
      if (meta.modulo) {
        lines.push('- **Módulo:** ' + meta.modulo);
      }
      lines.push('- **Modo:** ' + meta.tipoEditor + (meta.lenguaje ? ' (`' + meta.lenguaje + '`)' : ''));
      lines.push('- **Creación:** ' + meta.fechaCreacion);
      lines.push('- **Última modificación:** ' + meta.fechaModificacion);
      lines.push('');
      lines.push('---');
      lines.push('');
    }

    var rawContent = note.contenido || '';
    if (meta.tipoEditor === 'codigo' || meta.tipoEditor === 'edi') {
      var fence = getSafeFence(rawContent);
      var langTag = meta.tipoEditor === 'edi' ? 'edifact' : (meta.lenguaje || '');
      lines.push(fence + langTag);
      lines.push(rawContent);
      lines.push(fence);
    } else {
      lines.push(rawContent);
    }

    var filename = buildSafeFilename(meta.titulo, 'md');
    var res = triggerTextDownload(lines.join('\n'), filename, 'text/markdown;charset=utf-8');
    emitExported('md', note.id, res);
    return res;
  }

  /* ==========================================================================
   * [04_EXPORTACION_PDF_IMPRIMIBLE]
   * ========================================================================== */

  /* [04.1_RENDERIZAR_LINEA_EDI_SEGURA] */
  function appendEdiColoredLine(container, lineText) {
    var ns = global[NAMESPACE_KEY] || {};
    var doc = global.document;
    if (!ns.EdiParser || !lineText) {
      container.textContent = lineText;
      return;
    }

    var tokenized = ns.EdiParser.tokenizeEdi(lineText);
    var tokens = tokenized.tokens;
    var cursor = 0;

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (tok.from > cursor) {
        container.appendChild(doc.createTextNode(lineText.slice(cursor, tok.from)));
      }
      var span = doc.createElement('span');
      span.className = 'cm-edi-' + tok.kind;
      span.textContent = lineText.slice(tok.from, tok.to);
      container.appendChild(span);
      cursor = tok.to;
    }

    if (cursor < lineText.length) {
      container.appendChild(doc.createTextNode(lineText.slice(cursor)));
    }
  }

  /* [04.2_EXPORT_PDF] */
  function exportPDF(note, options) {
    if (!note) return { ok: false, error: 'No hay nota seleccionada.' };
    var doc = global.document;
    var sheet = doc.getElementById('print-sheet');
    if (!sheet) {
      return { ok: false, error: 'Contenedor de impresión #print-sheet no encontrado.' };
    }

    var opts = options && typeof options === 'object' ? options : {};
    var meta = resolveNoteMeta(note);
    var isMono = meta.tipoEditor === 'codigo' || meta.tipoEditor === 'edi';
    var includeLineNumbers = Boolean(opts.includeLineNumbers);
    var includeSyntaxColors = opts.includeSyntaxColors !== false;

    while (sheet.firstChild) {
      sheet.removeChild(sheet.firstChild);
    }

    sheet.className = 'print-sheet' + (includeSyntaxColors ? '' : ' print-sheet--no-colors');

    // Cabecera
    var header = doc.createElement('div');
    header.className = 'print-header';

    var h1 = doc.createElement('h1');
    h1.className = 'print-title';
    h1.textContent = meta.titulo;
    header.appendChild(h1);

    var metaRow = doc.createElement('div');
    metaRow.className = 'print-meta';

    var metaItems = [
      'Categoría: ' + meta.categoria,
      meta.modulo ? ('Módulo: ' + meta.modulo) : null,
      'Modo: ' + meta.tipoEditor + (meta.lenguaje ? ' (' + meta.lenguaje + ')' : ''),
      'Modificada: ' + meta.fechaModificacion
    ];

    for (var m = 0; m < metaItems.length; m++) {
      if (!metaItems[m]) continue;
      var span = doc.createElement('span');
      span.className = 'print-meta-item';
      span.textContent = metaItems[m];
      metaRow.appendChild(span);
    }
    header.appendChild(metaRow);
    sheet.appendChild(header);

    // Cuerpo
    var rawText = note.contenido || '';
    var contentWrap = doc.createElement('div');
    contentWrap.className = 'print-content' + (isMono ? ' print-content--mono' : '');

    if (includeLineNumbers) {
      var table = doc.createElement('table');
      table.className = 'print-lines-table';
      var tbody = doc.createElement('tbody');
      var lines = rawText.split(/\r?\n/);

      for (var i = 0; i < lines.length; i++) {
        var tr = doc.createElement('tr');
        var tdNum = doc.createElement('td');
        tdNum.className = 'print-line-num';
        tdNum.textContent = String(i + 1);

        var tdCode = doc.createElement('td');
        tdCode.className = 'print-line-code';
        if (meta.tipoEditor === 'edi' && includeSyntaxColors) {
          appendEdiColoredLine(tdCode, lines[i]);
        } else {
          tdCode.textContent = lines[i] || ' ';
        }

        tr.appendChild(tdNum);
        tr.appendChild(tdCode);
        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      contentWrap.appendChild(table);
    } else if (meta.tipoEditor === 'edi' && includeSyntaxColors) {
      appendEdiColoredLine(contentWrap, rawText);
    } else {
      contentWrap.textContent = rawText;
    }

    sheet.appendChild(contentWrap);

    // Pie de página
    var footer = doc.createElement('div');
    footer.className = 'print-footer';
    var leftFoot = doc.createElement('span');
    leftFoot.textContent = 'MIS NOTAS v2.0 — Exportación local offline';
    var rightFoot = doc.createElement('span');
    rightFoot.textContent = 'Generado: ' + new Date().toLocaleString('es-ES');
    footer.appendChild(leftFoot);
    footer.appendChild(rightFoot);
    sheet.appendChild(footer);

    // Cambiar temporalmente el título del documento para sugerir nombre del PDF
    var originalDocTitle = doc.title;
    doc.title = buildSafeFilename(meta.titulo, 'pdf').replace(/\.pdf$/, '');

    function restoreTitle() {
      doc.title = originalDocTitle;
      global.removeEventListener('afterprint', restoreTitle);
    }
    global.addEventListener('afterprint', restoreTitle);

    global.print();
    emitExported('pdf', note.id, { ok: true });
    return { ok: true };
  }

  /* [04.3_BASE_EXPORTACION_EN_LOTE_Y_EVENTOS] */
  function exportBatch(notesList, format, options) {
    if (!Array.isArray(notesList) || notesList.length === 0) {
      return { ok: false, error: 'Lista de notas vacía para exportación en lote.' };
    }
    var exported = 0;
    for (var i = 0; i < notesList.length; i++) {
      var res = format === 'md'
        ? exportMarkdown(notesList[i], options)
        : exportTXT(notesList[i], options);
      if (res && res.ok) exported++;
    }
    return { ok: exported > 0, count: exported };
  }

  function emitExported(format, noteId, res) {
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events && res && res.ok) {
      ns.Events.emit('exporters:exported', { format: format, noteId: noteId, filename: res.filename || '' });
    }
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      buildSafeFilename: buildSafeFilename,
      exportTXT: exportTXT,
      exportMarkdown: exportMarkdown,
      exportPDF: exportPDF,
      exportBatch: exportBatch
    });
  } catch (initError) {
    console.error('[MisNotas.Exporters] Error al registrar el módulo Exporters:', initError);
  }
})(window);

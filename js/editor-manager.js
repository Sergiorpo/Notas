/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/editor-manager.js
 * Descripción: Gestor centralizado del editor CodeMirror 6 offline para
 *              MIS NOTAS v2.0. Administra los 3 modos de nota (Texto normal,
 *              Código con 10 lenguajes y EDI EDIFACT/EANCOM), detección básica
 *              de lenguaje, ajuste de línea, búsqueda/reemplazo, descarga de
 *              fragmentos y sincronización con `autosave.js` sin perder foco
 *              ni el historial de deshacer.
 * Responsabilidades:
 *   - Montar y configurar CodeMirror 6 usando `window.CM6` y compartimentos.
 *   - Cambiar entre modo Texto, Código y EDI preservando texto e historial.
 *   - Detectar automáticamente el lenguaje a partir del contenido (heurística).
 *   - Descargar la selección actual o el contenido completo con extensión real.
 *   - Informar a la barra de estado del editor (líneas, caracteres, tipo EDI).
 * Dependencias internas:
 *   - window.CM6 (libraries/codemirror/cm6-bundle.js)
 *   - window.MisNotas.Events
 *   - window.MisNotas.EdiParser
 *   - window.MisNotas.EdiHighlighter
 * Namespace destino: window.MisNotas.EditorManager
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'EditorManager';

  var SUPPORTED_LANGUAGES = Object.freeze([
    { id: 'javascript', label: 'JavaScript', ext: '.js' },
    { id: 'python', label: 'Python', ext: '.py' },
    { id: 'powershell', label: 'PowerShell', ext: '.ps1' },
    { id: 'html', label: 'HTML', ext: '.html' },
    { id: 'css', label: 'CSS', ext: '.css' },
    { id: 'sql', label: 'SQL', ext: '.sql' },
    { id: 'json', label: 'JSON', ext: '.json' },
    { id: 'xml', label: 'XML', ext: '.xml' },
    { id: 'yaml', label: 'YAML', ext: '.yml' },
    { id: 'bash', label: 'Bash / Shell', ext: '.sh' }
  ]);

  var EXT_BY_LANG = Object.freeze({
    javascript: '.js',
    python: '.py',
    powershell: '.ps1',
    html: '.html',
    css: '.css',
    sql: '.sql',
    json: '.json',
    xml: '.xml',
    yaml: '.yml',
    bash: '.sh',
    edi: '.edi',
    texto: '.txt'
  });

  var state = {
    mountEl: null,
    view: null,
    currentNoteId: null,
    mode: 'texto', // 'texto' | 'codigo' | 'edi'
    language: 'javascript',
    theme: 'light',
    lineWrap: true,
    readOnly: false,
    suppressChange: false,
    onDocChange: null
  };

  var compartments = {
    theme: null,
    language: null,
    wrap: null,
    readOnly: null
  };

  /* ==========================================================================
   * [02_DETECCION_DE_LENGUAJE_Y_EXTENSIONES]
   * ========================================================================== */

  /* [02.1_GET_SUPPORTED_LANGUAGES] */
  function getSupportedLanguages() {
    return SUPPORTED_LANGUAGES.slice();
  }

  /* [02.2_DETECT_LANGUAGE_FROM_CONTENT] */
  function detectLanguageFromContent(content) {
    if (typeof content !== 'string') {
      return { mode: 'texto', language: '' };
    }
    var trimmed = content.trim();
    if (!trimmed) {
      return { mode: 'texto', language: '' };
    }

    // 1. EDIFACT / EANCOM
    if (/^(UNA.{6}|UNB\+|UNH\+)/m.test(trimmed)) {
      return { mode: 'edi', language: 'edifact' };
    }

    // 2. JSON
    if ((trimmed[0] === '{' && trimmed[trimmed.length - 1] === '}') ||
        (trimmed[0] === '[' && trimmed[trimmed.length - 1] === ']')) {
      try {
        JSON.parse(trimmed);
        return { mode: 'codigo', language: 'json' };
      } catch (_err) {
        // Continuar con otras heurísticas
      }
    }

    // 3. HTML / XML
    if (/^<!DOCTYPE\s+html/i.test(trimmed) || /<(html|head|body|div|span|section)\b/i.test(trimmed)) {
      return { mode: 'codigo', language: 'html' };
    }
    if (/^<\?xml\b/i.test(trimmed) || /^<[a-zA-Z_][\w.-]*(\s+[^>]*)?>[\s\S]*<\/[a-zA-Z_][\w.-]*>$/.test(trimmed)) {
      return { mode: 'codigo', language: 'xml' };
    }

    // 4. SQL
    if (/\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(trimmed)) {
      return { mode: 'codigo', language: 'sql' };
    }

    // 5. PowerShell
    if (/\b(Get-|Set-|New-|Remove-|Write-Host|Write-Output|ForEach-Object|Where-Object)\w*/.test(trimmed) || /\$env:|\bParam\s*\(/i.test(trimmed)) {
      return { mode: 'codigo', language: 'powershell' };
    }

    // 6. Bash / Shell
    if (/^#!\/(usr\/bin\/env\s+)?(ba)?sh\b/.test(trimmed) || /\b(sudo\s+|apt-get\s+|systemctl\s+|chmod\s+|grep\s+-[a-zA-Z]+)/.test(trimmed)) {
      return { mode: 'codigo', language: 'bash' };
    }

    // 7. Python
    if (/^\s*(def\s+\w+\s*\(|class\s+\w+|from\s+\w+\s+import\s+|import\s+\w+)/m.test(trimmed) && /:\s*$/m.test(trimmed)) {
      return { mode: 'codigo', language: 'python' };
    }

    // 8. CSS
    if (/(:root|@media|@keyframes)\b/.test(trimmed) || /^[.#]?[a-zA-Z0-9_-]+\s*\{[\s\S]*:[ \t]*[^;]+;[\s\S]*\}/m.test(trimmed)) {
      return { mode: 'codigo', language: 'css' };
    }

    // 9. JavaScript
    if (/\b(function\s+\w*\s*\(|const\s+\w+\s*=|let\s+\w+\s*=|=>|console\.log\(|document\.getElementById)/.test(trimmed)) {
      return { mode: 'codigo', language: 'javascript' };
    }

    // 10. YAML
    if (/^[a-zA-Z0-9_-]+:\s+.+$/m.test(trimmed) && !/[{};]/.test(trimmed)) {
      return { mode: 'codigo', language: 'yaml' };
    }

    return { mode: 'texto', language: '' };
  }

  /* [02.3_RESOLVER_EXTENSION_LENGUAJE] */
  function resolveLanguageExtension(mode, lang) {
    var cm6 = global.CM6;
    var ns = global[NAMESPACE_KEY] || {};
    if (!cm6) return [];

    if (mode === 'edi') {
      return ns.EdiHighlighter ? ns.EdiHighlighter.createExtension() : [];
    }

    if (mode === 'codigo') {
      var normalized = String(lang || '').trim().toLowerCase();
      if (normalized === 'js' || normalized === 'ts' || normalized === 'typescript') normalized = 'javascript';
      if (normalized === 'py') normalized = 'python';
      if (normalized === 'ps1' || normalized === 'ps') normalized = 'powershell';
      if (normalized === 'sh' || normalized === 'shell') normalized = 'bash';
      if (normalized === 'yml') normalized = 'yaml';

      var factory = cm6.languages[normalized];
      return typeof factory === 'function' ? factory() : [];
    }

    return [];
  }

  /* ==========================================================================
   * [03_MONTAJE_Y_CICLO_DE_VIDA_CM6]
   * ========================================================================== */

  /* [03.1_EMITIR_INFO_DE_ESTADO] */
  function emitStatusInfo() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.Events || !state.view) return;

    var docText = state.view.state.doc.toString();
    var ediInfo = null;
    if (state.mode === 'edi' && ns.EdiParser) {
      ediInfo = ns.EdiParser.detectDocumentInfo(docText);
    }

    ns.Events.emit('editor:status-info', {
      mode: state.mode,
      language: state.language,
      lineWrap: state.lineWrap,
      lineCount: state.view.state.doc.lines,
      charCount: docText.length,
      ediInfo: ediInfo
    });
  }

  /* [03.2_CONSTRUIR_EXTENSIONES_BASE] */
  function buildExtensions() {
    var cm6 = global.CM6;
    var themeExt = state.theme === 'dark' ? cm6.themes.dark : cm6.themes.light;
    var langExt = resolveLanguageExtension(state.mode, state.language);
    var wrapExt = state.lineWrap ? cm6.view.EditorView.lineWrapping : [];
    var roExt = [
      cm6.state.EditorState.readOnly.of(state.readOnly),
      cm6.view.EditorView.editable.of(!state.readOnly)
    ];

    var changeListener = cm6.view.EditorView.updateListener.of(function (update) {
      if (update.docChanged && !state.suppressChange) {
        var newText = update.state.doc.toString();
        if (typeof state.onDocChange === 'function') {
          state.onDocChange(newText, state.currentNoteId);
        }
        emitStatusInfo();
      }
    });

    return [
      cm6.view.lineNumbers(),
      cm6.view.highlightActiveLineGutter(),
      cm6.view.highlightSpecialChars(),
      cm6.commands.history(),
      cm6.language.foldGutter(),
      cm6.view.drawSelection(),
      cm6.view.dropCursor(),
      cm6.state.EditorState.allowMultipleSelections.of(true),
      cm6.language.indentOnInput(),
      cm6.language.bracketMatching(),
      cm6.autocomplete.closeBrackets(),
      cm6.view.rectangularSelection(),
      cm6.view.crosshairCursor(),
      cm6.view.highlightActiveLine(),
      cm6.search.highlightSelectionMatches(),
      cm6.search.search({ top: true }),
      cm6.view.placeholder('Escribe aquí tus notas técnicas, código o mensajes EDIFACT/EANCOM...'),
      cm6.view.keymap.of([
        cm6.commands.indentWithTab,
        ].concat(
          cm6.autocomplete.closeBracketsKeymap,
          cm6.commands.defaultKeymap,
          cm6.search.searchKeymap,
          cm6.commands.historyKeymap,
          cm6.language.foldKeymap
        )
      ),
      compartments.theme.of(themeExt),
      compartments.language.of(langExt),
      compartments.wrap.of(wrapExt),
      compartments.readOnly.of(roExt),
      changeListener
    ];
  }

  /* [03.3_INIT] */
  function init(options) {
    var cm6 = global.CM6;
    if (!cm6) {
      console.error('[MisNotas.EditorManager] window.CM6 no está cargado. Verifica libraries/codemirror/cm6-bundle.js.');
      return false;
    }

    var opts = options || {};
    state.mountEl = opts.mountEl || null;
    state.theme = opts.theme === 'dark' ? 'dark' : 'light';
    state.onDocChange = typeof opts.onDocChange === 'function' ? opts.onDocChange : null;

    if (!state.mountEl) {
      return false;
    }

    compartments.theme = new cm6.state.Compartment();
    compartments.language = new cm6.state.Compartment();
    compartments.wrap = new cm6.state.Compartment();
    compartments.readOnly = new cm6.state.Compartment();

    var initialState = cm6.state.EditorState.create({
      doc: '',
      extensions: buildExtensions()
    });

    state.view = new cm6.view.EditorView({
      state: initialState,
      parent: state.mountEl
    });

    return true;
  }

  /* ==========================================================================
   * [04_CONTROL_DE_NOTAS_MODOS_Y_ACCIONES]
   * ========================================================================== */

  /* [04.1_LOAD_NOTE] */
  function loadNote(note, forceReload) {
    if (!state.view || !note) return;
    var cm6 = global.CM6;

    var isSameNote = state.currentNoteId === note.id;
    state.mode = note.tipoEditor || 'texto';
    state.language = note.lenguaje || '';
    state.readOnly = Boolean(note.enPapelera);

    // Si es la misma nota y no es recarga forzada desde disco, NO recrear EditorState
    // para conservar el foco del cursor y el historial de deshacer/rehacer
    if (isSameNote && !forceReload) {
      state.view.dispatch({
        effects: [
          compartments.language.reconfigure(resolveLanguageExtension(state.mode, state.language)),
          compartments.readOnly.reconfigure([
            cm6.state.EditorState.readOnly.of(state.readOnly),
            cm6.view.EditorView.editable.of(!state.readOnly)
          ])
        ]
      });
      emitStatusInfo();
      return;
    }

    state.currentNoteId = note.id;
    var nextState = cm6.state.EditorState.create({
      doc: note.contenido || '',
      extensions: buildExtensions()
    });
    state.view.setState(nextState);
    emitStatusInfo();
  }

  /* [04.2_SET_MODE_LANGUAGE_THEME_WRAP] */
  function setModeAndLanguage(mode, language) {
    if (!state.view) return;
    state.mode = mode || 'texto';
    state.language = language || '';
    state.view.dispatch({
      effects: compartments.language.reconfigure(resolveLanguageExtension(state.mode, state.language))
    });
    emitStatusInfo();
  }

  function setTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    if (!state.view || !global.CM6) return;
    var themeExt = state.theme === 'dark' ? global.CM6.themes.dark : global.CM6.themes.light;
    state.view.dispatch({
      effects: compartments.theme.reconfigure(themeExt)
    });
  }

  function toggleLineWrap() {
    state.lineWrap = !state.lineWrap;
    if (state.view && global.CM6) {
      state.view.dispatch({
        effects: compartments.wrap.reconfigure(state.lineWrap ? global.CM6.view.EditorView.lineWrapping : [])
      });
      emitStatusInfo();
    }
    return state.lineWrap;
  }

  function isLineWrapEnabled() {
    return state.lineWrap;
  }

  /* [04.3_BUSQUEDA_FORMATO_Y_OBTENCION_DE_TEXTO] */
  function openSearch() {
    if (state.view && global.CM6 && global.CM6.search) {
      global.CM6.search.openSearchPanel(state.view);
    }
  }

  function getValue() {
    return state.view ? state.view.state.doc.toString() : '';
  }

  function insertOrWrap(insertText, wrapToken) {
    if (!state.view || state.readOnly) return;
    var sel = state.view.state.selection.main;
    var selectedText = state.view.state.sliceDoc(sel.from, sel.to);

    if (wrapToken) {
      var wrapped = wrapToken + (selectedText || 'texto') + wrapToken;
      state.view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: wrapped },
        selection: {
          anchor: sel.from + wrapToken.length,
          head: sel.from + wrapped.length - wrapToken.length
        }
      });
      state.view.focus();
      return;
    }

    if (insertText) {
      var normalized = insertText.replace(/\\n/g, '\n');
      state.view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: normalized },
        selection: { anchor: sel.from + normalized.length }
      });
      state.view.focus();
    }
  }

  /* [04.4_DESCARGAR_FRAGMENTO_O_CONTENIDO] */
  function downloadSnippetOrFull(noteTitle) {
    if (!state.view) {
      return { ok: false, error: 'Editor no inicializado.' };
    }

    var sel = state.view.state.selection.main;
    var hasSelection = sel.to > sel.from;
    var content = hasSelection
      ? state.view.state.sliceDoc(sel.from, sel.to)
      : state.view.state.doc.toString();

    var ext = '.txt';
    if (state.mode === 'edi') {
      ext = EXT_BY_LANG.edi;
    } else if (state.mode === 'codigo') {
      var langKey = String(state.language || '').trim().toLowerCase();
      ext = EXT_BY_LANG[langKey] || '.txt';
    }

    var safeBase = String(noteTitle || 'nota_tecnica')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || 'nota_tecnica';

    var filename = safeBase + (hasSelection ? '_fragmento' : '') + ext;

    try {
      var blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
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

      return { ok: true, filename: filename, isSelection: hasSelection };
    } catch (err) {
      console.error('[MisNotas.EditorManager] Error al descargar fragmento:', err);
      return { ok: false, error: 'No se pudo descargar el archivo.' };
    }
  }

  /* [04.5_COPIAR_TEXTO_SELECCION_O_COMPLETO] */
  function copySelectionOrFull() {
    if (!state.view) {
      return Promise.resolve({ ok: false, error: 'Editor no inicializado.' });
    }

    var sel = state.view.state.selection.main;
    var hasSelection = sel.to > sel.from;
    var text = hasSelection
      ? state.view.state.sliceDoc(sel.from, sel.to)
      : state.view.state.doc.toString();

    if (!text) {
      return Promise.resolve({ ok: false, empty: true });
    }

    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
      return global.navigator.clipboard.writeText(text)
        .then(function () {
          return { ok: true, isSelection: hasSelection };
        })
        .catch(function () {
          return fallbackCopyText(text, hasSelection);
        });
    }

    return Promise.resolve(fallbackCopyText(text, hasSelection));
  }

  function fallbackCopyText(text, isSelection) {
    try {
      var doc = global.document;
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      var copied = doc.execCommand('copy');
      doc.body.removeChild(ta);
      return { ok: Boolean(copied), isSelection: isSelection };
    } catch (err) {
      console.error('[MisNotas.EditorManager] Error al copiar al portapapeles:', err);
      return { ok: false, error: 'No se pudo copiar al portapapeles.' };
    }
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      init: init,
      loadNote: loadNote,
      setModeAndLanguage: setModeAndLanguage,
      setTheme: setTheme,
      toggleLineWrap: toggleLineWrap,
      isLineWrapEnabled: isLineWrapEnabled,
      openSearch: openSearch,
      getValue: getValue,
      insertOrWrap: insertOrWrap,
      getSupportedLanguages: getSupportedLanguages,
      detectLanguageFromContent: detectLanguageFromContent,
      downloadSnippetOrFull: downloadSnippetOrFull,
      copySelectionOrFull: copySelectionOrFull
    });
  } catch (initError) {
    console.error('[MisNotas.EditorManager] Error crítico al registrar EditorManager:', initError);
  }
})(window);

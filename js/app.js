/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/app.js
 * Descripción: Orquestador de arranque y enlace UI de MIS NOTAS v2.0 (Fase 2).
 *              Conecta la interfaz de 3 columnas con `Settings`, `Categories`
 *              y `Notes` a través del bus de eventos `core/events.js`.
 * Responsabilidades:
 *   - Inicializar los módulos del núcleo y de dominio en orden determinista.
 *   - Renderizar de forma segura (sin innerHTML inseguro) categorías, listado
 *     de notas, editor interactivo y modales de confirmación/formulario.
 *   - Coordinar acciones de usuario hacia `Categories` y `Notes`.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 *   - window.MisNotas.ModuleAPI
 *   - window.MisNotas.Settings
 *   - window.MisNotas.Categories
 *   - window.MisNotas.Notes
 * Namespace destino: window.MisNotas.App
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'App';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var AUTOSAVE_DELAY_MS = 220;

  var uiState = {
    view: 'all', // 'all' | 'favorites' | 'trash' | 'category'
    categoriaId: '',
    moduloId: '',
    tipoEditor: '',
    search: '',
    sortBy: 'fechaModificacion',
    selectedNoteId: null,
    storageConnected: false
  };

  var dom = {};
  var autosaveTimer = null;
  var pendingModalConfirm = null;

  /* ==========================================================================
   * [02_DOM_Y_HELPERS_SEGUROS]
   * ========================================================================== */

  /* [02.1_CACHE_DOM] */
  function cacheDOM() {
    var doc = global.document;
    dom.viewNavButtons = doc.querySelectorAll('[data-nav-view]');
    dom.countAll = doc.getElementById('count-all');
    dom.countFavorites = doc.getElementById('count-favorites');
    dom.countTrash = doc.getElementById('count-trash');
    dom.categoriesNavList = doc.getElementById('categories-nav-list');
    dom.btnNewCategory = doc.getElementById('btn-new-category');

    dom.panelTitle = doc.getElementById('notes-panel-title');
    dom.notesCountMeta = doc.getElementById('notes-count-meta');
    dom.notesSortSelect = doc.getElementById('notes-sort-select');
    dom.filterModuleSelect = doc.getElementById('filter-module-select');
    dom.filterEditorSelect = doc.getElementById('filter-editor-select');
    dom.btnEmptyTrash = doc.getElementById('btn-empty-trash');
    dom.notesList = doc.getElementById('notes-list');
    dom.searchInput = doc.getElementById('search-input');
    dom.searchClearBtn = doc.getElementById('search-clear-btn');
    dom.btnNewNote = doc.getElementById('btn-new-note');
    dom.btnNewFromTemplate = doc.getElementById('btn-new-from-template');
    dom.btnExportNote = doc.getElementById('btn-export-note');

    dom.editorEmptyState = doc.getElementById('editor-empty-state');
    dom.editorActiveContainer = doc.getElementById('editor-active-container');
    dom.btnEmptyNewNote = doc.getElementById('btn-empty-new-note');
    dom.editorTitle = doc.getElementById('editor-title-input');
    dom.editorCategorySelect = doc.getElementById('editor-category-select');
    dom.editorTypeSelect = doc.getElementById('editor-type-select');
    dom.editorLangSelect = doc.getElementById('editor-lang-select');
    dom.btnDetectLang = doc.getElementById('btn-detect-lang');
    dom.editorUpdated = doc.getElementById('editor-updated-text');
    dom.cmEditorHost = doc.getElementById('cm-editor-host');
    dom.editorEdiInfo = doc.getElementById('editor-edi-info');
    dom.editorStatsText = doc.getElementById('editor-stats-text');
    dom.editorTrashBanner = doc.getElementById('editor-trash-banner');
    dom.btnToggleFavorite = doc.getElementById('btn-toggle-favorite');
    dom.btnDuplicateNote = doc.getElementById('btn-duplicate-note');
    dom.btnTrashNote = doc.getElementById('btn-trash-note');
    dom.btnRestoreNote = doc.getElementById('btn-restore-note');
    dom.btnDeletePermanent = doc.getElementById('btn-delete-permanent');
    dom.btnEditorSearch = doc.getElementById('btn-editor-search');
    dom.btnToggleWrap = doc.getElementById('btn-toggle-wrap');
    dom.btnCopyEditor = doc.getElementById('btn-copy-editor');
    dom.btnDownloadSnippet = doc.getElementById('btn-download-snippet');
    dom.toolbarButtons = doc.querySelectorAll('.editor-toolbar .toolbar-btn[data-insert], .editor-toolbar .toolbar-btn[data-wrap]');

    dom.btnConnectFolder = doc.getElementById('btn-connect-folder');
    dom.btnConnectFolderLabel = doc.getElementById('btn-connect-folder-label');
    dom.btnReloadFolder = doc.getElementById('btn-reload-folder');
    dom.reconnectBanner = doc.getElementById('reconnect-banner');
    dom.reconnectBannerText = doc.getElementById('reconnect-banner-text');
    dom.btnReconnectBanner = doc.getElementById('btn-reconnect-banner');
    dom.btnDismissReconnect = doc.getElementById('btn-dismiss-reconnect');
    dom.btnExportBackup = doc.getElementById('btn-export-backup');
    dom.btnImportBackup = doc.getElementById('btn-import-backup');
    dom.backupFileInput = doc.getElementById('backup-file-input');
    dom.btnManualSave = doc.getElementById('btn-manual-save');
    dom.btnModules = doc.getElementById('btn-open-modules');
    dom.modulesCountBadge = doc.getElementById('modules-count-badge');
    dom.btnTemplates = doc.getElementById('btn-open-templates');
    dom.templatesCountBadge = doc.getElementById('templates-count-badge');
    dom.btnSettings = doc.getElementById('btn-open-settings');

    dom.storageIndicator = doc.getElementById('storage-indicator');
    dom.storageIndicatorText = doc.getElementById('storage-indicator-text');
    dom.statusNotesCount = doc.getElementById('status-notes-count');
    dom.btnThemeToggle = doc.getElementById('btn-theme-toggle');
    dom.themeToggleLabel = doc.getElementById('theme-toggle-label');
    dom.themeIconSun = doc.getElementById('theme-icon-sun');
    dom.themeIconMoon = doc.getElementById('theme-icon-moon');

    dom.modalBackdrop = doc.getElementById('app-modal');
    dom.modalTitle = doc.getElementById('modal-title');
    dom.modalBody = doc.getElementById('modal-body');
    dom.modalCloseBtn = doc.getElementById('modal-close-btn');
    dom.modalCancelBtn = doc.getElementById('modal-cancel-btn');
    dom.modalConfirmBtn = doc.getElementById('modal-confirm-btn');

    dom.catModalBackdrop = doc.getElementById('category-modal');
    dom.catModalTitle = doc.getElementById('cat-modal-title');
    dom.catModalCloseBtn = doc.getElementById('cat-modal-close-btn');
    dom.catModalCancelBtn = doc.getElementById('cat-modal-cancel-btn');
    dom.catForm = doc.getElementById('category-form');
    dom.catFormId = doc.getElementById('cat-form-id');
    dom.catFormName = doc.getElementById('cat-form-name');
    dom.catFormColor = doc.getElementById('cat-form-color');
    dom.catFormError = doc.getElementById('cat-form-error');
    dom.catColorSwatches = doc.querySelectorAll('[data-swatch]');
  }

  /* [02.2_LIMPIAR_HIJOS_Y_CREAR_SVG] */
  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function createSvgIcon(paths, size) {
    var doc = global.document;
    var svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size || 13));
    svg.setAttribute('height', String(size || 13));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    for (var i = 0; i < paths.length; i++) {
      var p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', paths[i]);
      svg.appendChild(p);
    }
    return svg;
  }

  /* [02.3_FORMATEAR_FECHA] */
  function formatDateShort(isoString) {
    if (!isoString) return '—';
    try {
      var date = new Date(isoString);
      if (isNaN(date.getTime())) return '—';
      return date.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_err) {
      return isoString;
    }
  }

  /* ==========================================================================
   * [03_RENDERIZADO_DE_INTERFAZ]
   * ========================================================================== */

  /* [03.1_RENDER_CATEGORIAS_Y_SELECT] */
  function renderCategories() {
    var ns = global[NAMESPACE_KEY];
    var allCats = ns.Categories.getAll();
    var counts = ns.Notes.getCounts();
    var doc = global.document;

    if (dom.categoriesNavList) {
      clearElement(dom.categoriesNavList);
      var frag = doc.createDocumentFragment();

      for (var i = 0; i < allCats.length; i++) {
        (function (cat) {
          var li = doc.createElement('li');
          li.className = 'category-row';

          var navBtn = doc.createElement('button');
          navBtn.type = 'button';
          navBtn.className = 'nav-item' + (uiState.view === 'category' && uiState.categoriaId === cat.id ? ' is-active' : '');

          var labelWrap = doc.createElement('span');
          labelWrap.className = 'nav-item-label truncate';

          var dot = doc.createElement('span');
          dot.className = 'cat-dot';
          dot.style.backgroundColor = cat.color;

          var nameSpan = doc.createElement('span');
          nameSpan.className = 'truncate';
          nameSpan.textContent = cat.nombre;

          labelWrap.appendChild(dot);
          labelWrap.appendChild(nameSpan);

          var countSpan = doc.createElement('span');
          countSpan.className = 'nav-count';
          countSpan.textContent = String(counts.byCategory[cat.id] || 0);

          navBtn.appendChild(labelWrap);
          navBtn.appendChild(countSpan);

          navBtn.addEventListener('click', function () {
            setView('category', cat.id, cat.nombre);
          });

          li.appendChild(navBtn);

          var actionsWrap = doc.createElement('div');
          actionsWrap.className = 'category-row-actions';

          var editBtn = doc.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'cat-action-btn';
          editBtn.title = 'Editar categoría';
          editBtn.setAttribute('aria-label', 'Editar categoría ' + cat.nombre);
          editBtn.appendChild(createSvgIcon([
            'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7',
            'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z'
          ], 12));
          editBtn.addEventListener('click', function () {
            openCategoryModal(cat);
          });
          actionsWrap.appendChild(editBtn);

          if (cat.id !== ns.Categories.DEFAULT_CATEGORY_ID) {
            var delBtn = doc.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'cat-action-btn cat-action-btn--danger';
            delBtn.title = 'Eliminar categoría';
            delBtn.setAttribute('aria-label', 'Eliminar categoría ' + cat.nombre);
            delBtn.appendChild(createSvgIcon([
              'M3 6h18',
              'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
              'M10 11v6',
              'M14 11v6'
            ], 12));
            delBtn.addEventListener('click', function () {
              confirmDeleteCategory(cat);
            });
            actionsWrap.appendChild(delBtn);
          }

          li.appendChild(actionsWrap);
          frag.appendChild(li);
        })(allCats[i]);
      }

      dom.categoriesNavList.appendChild(frag);
    }

    if (dom.editorCategorySelect) {
      var prevValue = dom.editorCategorySelect.value;
      clearElement(dom.editorCategorySelect);
      for (var j = 0; j < allCats.length; j++) {
        var opt = doc.createElement('option');
        opt.value = allCats[j].id;
        opt.textContent = allCats[j].nombre;
        dom.editorCategorySelect.appendChild(opt);
      }
      if (prevValue) {
        dom.editorCategorySelect.value = prevValue;
      }
    }
  }

  /* [03.2_RENDER_CONTADORES_Y_NAVEGACION] */
  function renderNavigationCounts() {
    var ns = global[NAMESPACE_KEY];
    var counts = ns.Notes.getCounts();

    if (dom.countAll) dom.countAll.textContent = String(counts.all);
    if (dom.countFavorites) dom.countFavorites.textContent = String(counts.favorites);
    if (dom.countTrash) dom.countTrash.textContent = String(counts.trash);

    for (var i = 0; i < dom.viewNavButtons.length; i++) {
      var btn = dom.viewNavButtons[i];
      var viewKey = btn.getAttribute('data-nav-view');
      btn.classList.toggle('is-active', uiState.view === viewKey);
    }

    if (dom.btnEmptyTrash) {
      var showEmptyTrash = uiState.view === 'trash' && counts.trash > 0;
      dom.btnEmptyTrash.classList.toggle('hidden', !showEmptyTrash);
    }

    if (dom.statusNotesCount) {
      dom.statusNotesCount.textContent = counts.all + (counts.all === 1 ? ' nota activa' : ' notas activas');
    }

    if (dom.modulesCountBadge && ns.ModuleManager) {
      dom.modulesCountBadge.textContent = String(ns.ModuleManager.getActiveModules().length);
    }
    if (dom.templatesCountBadge && ns.TemplateManager) {
      dom.templatesCountBadge.textContent = String(ns.TemplateManager.getAll().length);
    }

    if (dom.filterModuleSelect && ns.ModuleManager) {
      var prevMod = dom.filterModuleSelect.value;
      clearElement(dom.filterModuleSelect);
      var optAll = global.document.createElement('option');
      optAll.value = '';
      optAll.textContent = 'Módulo: Todos';
      dom.filterModuleSelect.appendChild(optAll);

      var mods = ns.ModuleManager.getAll();
      for (var m = 0; m < mods.length; m++) {
        var opt = global.document.createElement('option');
        opt.value = mods[m].id;
        opt.textContent = 'Módulo: ' + mods[m].nombre;
        dom.filterModuleSelect.appendChild(opt);
      }
      dom.filterModuleSelect.value = prevMod;
    }
  }

  /* [03.3_RENDER_LISTA_NOTAS] */
  function renderNotesList() {
    var ns = global[NAMESPACE_KEY];
    var filtered = ns.Search
      ? ns.Search.searchAndFilter(ns.Notes.getAll(), {
        view: uiState.view,
        categoriaId: uiState.categoriaId,
        moduloId: uiState.moduloId,
        tipoEditor: uiState.tipoEditor,
        query: uiState.search,
        sortBy: uiState.sortBy
      })
      : ns.Notes.query({
        view: uiState.view,
        categoriaId: uiState.categoriaId,
        search: uiState.search,
        sortBy: uiState.sortBy
      });

    if (dom.notesCountMeta) {
      dom.notesCountMeta.textContent = filtered.length + (filtered.length === 1 ? ' nota' : ' notas');
    }

    // Mantener selección coherente si la nota actual ya no pertenece a la lista filtrada
    var selectionStillVisible = filtered.some(function (n) {
      return n.id === uiState.selectedNoteId;
    });
    if (!selectionStillVisible) {
      uiState.selectedNoteId = filtered.length > 0 ? filtered[0].id : null;
    }

    clearElement(dom.notesList);
    var doc = global.document;

    if (filtered.length === 0) {
      var emptyWrap = doc.createElement('div');
      emptyWrap.className = 'empty-state';

      var emptyTitle = doc.createElement('p');
      emptyTitle.className = 'empty-state-title';
      emptyTitle.textContent = uiState.view === 'trash'
        ? 'La papelera está vacía'
        : 'No hay notas en esta vista';

      var emptyDesc = doc.createElement('p');
      emptyDesc.textContent = uiState.search
        ? 'No hay coincidencias para tu búsqueda.'
        : 'Crea una nueva nota o cambia de categoría.';

      emptyWrap.appendChild(emptyTitle);
      emptyWrap.appendChild(emptyDesc);
      dom.notesList.appendChild(emptyWrap);
      return;
    }

    var fragment = doc.createDocumentFragment();
    for (var i = 0; i < filtered.length; i++) {
      fragment.appendChild(createNoteCard(filtered[i]));
    }
    dom.notesList.appendChild(fragment);
  }

  /* [03.4_CREAR_TARJETA_NOTA] */
  function createNoteCard(note) {
    var ns = global[NAMESPACE_KEY];
    var doc = global.document;
    var cat = ns.Categories.getById(note.categoriaId) || { nombre: 'General', color: '#64748b' };

    var card = doc.createElement('button');
    card.type = 'button';
    card.className = 'note-card' + (note.id === uiState.selectedNoteId ? ' is-selected' : '');
    card.setAttribute('data-note-id', note.id);

    var header = doc.createElement('div');
    header.className = 'note-card-header';

    var titleEl = doc.createElement('span');
    titleEl.className = 'note-card-title';
    if (ns.Search && uiState.search) {
      ns.Search.appendHighlightedText(titleEl, note.titulo || 'Nota sin título', uiState.search);
    } else {
      titleEl.textContent = note.titulo || 'Nota sin título';
    }
    header.appendChild(titleEl);

    if (note.favorito) {
      var starEl = doc.createElement('span');
      starEl.className = 'note-card-star';
      starEl.setAttribute('aria-label', 'Favorita');
      starEl.textContent = '★';
      header.appendChild(starEl);
    }

    var excerpt = doc.createElement('p');
    excerpt.className = 'note-card-excerpt';
    if (ns.Search) {
      var snippet = ns.Search.buildSnippet(note.contenido, uiState.search, 140);
      if (uiState.search) {
        ns.Search.appendHighlightedText(excerpt, snippet, uiState.search);
      } else {
        excerpt.textContent = snippet;
      }
    } else {
      var cleanExcerpt = (note.contenido || '').replace(/^#+\s*/gm, '').replace(/\n+/g, ' ').trim();
      excerpt.textContent = cleanExcerpt || 'Sin contenido todavía...';
    }

    var footer = doc.createElement('div');
    footer.className = 'note-card-footer';

    var catWrap = doc.createElement('span');
    catWrap.className = 'note-card-cat';

    var dot = doc.createElement('span');
    dot.className = 'cat-dot';
    dot.style.backgroundColor = cat.color;
    catWrap.appendChild(dot);

    var catLabel = doc.createElement('span');
    catLabel.textContent = cat.nombre;
    catWrap.appendChild(catLabel);

    var metaRight = doc.createElement('span');
    metaRight.textContent = formatDateShort(note.fechaModificacion);

    footer.appendChild(catWrap);
    footer.appendChild(metaRight);

    card.appendChild(header);
    card.appendChild(excerpt);
    card.appendChild(footer);

    card.addEventListener('click', function () {
      selectNote(note.id);
    });

    return card;
  }

  /* [03.5_RENDER_EDITOR] */
  function renderEditor(forceReloadEditor) {
    var ns = global[NAMESPACE_KEY];
    var note = uiState.selectedNoteId ? ns.Notes.getById(uiState.selectedNoteId) : null;

    if (!note) {
      if (dom.editorEmptyState) dom.editorEmptyState.classList.remove('hidden');
      if (dom.editorActiveContainer) dom.editorActiveContainer.classList.add('hidden');
      return;
    }

    if (dom.editorEmptyState) dom.editorEmptyState.classList.add('hidden');
    if (dom.editorActiveContainer) dom.editorActiveContainer.classList.remove('hidden');

    if (dom.editorTitle && (forceReloadEditor || global.document.activeElement !== dom.editorTitle)) {
      dom.editorTitle.value = note.titulo;
    }
    if (dom.editorCategorySelect) {
      dom.editorCategorySelect.value = note.categoriaId;
    }
    if (dom.editorTypeSelect) {
      dom.editorTypeSelect.value = note.tipoEditor;
    }
    if (dom.editorLangSelect) {
      var showLang = note.tipoEditor === 'codigo';
      dom.editorLangSelect.classList.toggle('hidden', !showLang);
      if (showLang) {
        dom.editorLangSelect.value = note.lenguaje || 'javascript';
        if (!dom.editorLangSelect.value) {
          dom.editorLangSelect.value = 'javascript';
        }
      }
    }
    if (dom.editorUpdated) {
      dom.editorUpdated.textContent = 'Modificado: ' + formatDateShort(note.fechaModificacion);
    }

    if (dom.btnToggleFavorite) {
      dom.btnToggleFavorite.classList.toggle('is-active', Boolean(note.favorito));
      dom.btnToggleFavorite.setAttribute('aria-pressed', String(Boolean(note.favorito)));
    }

    var isTrashed = Boolean(note.enPapelera);
    if (dom.editorTrashBanner) dom.editorTrashBanner.classList.toggle('hidden', !isTrashed);
    if (dom.btnTrashNote) dom.btnTrashNote.classList.toggle('hidden', isTrashed);
    if (dom.editorTitle) dom.editorTitle.readOnly = isTrashed;
    if (dom.editorCategorySelect) dom.editorCategorySelect.disabled = isTrashed;
    if (dom.editorTypeSelect) dom.editorTypeSelect.disabled = isTrashed;
    if (dom.editorLangSelect) dom.editorLangSelect.disabled = isTrashed;
    if (dom.btnDetectLang) dom.btnDetectLang.disabled = isTrashed;

    if (ns.EditorManager) {
      ns.EditorManager.loadNote(note, Boolean(forceReloadEditor));
    }
  }

  function renderEditorInfoBar(info) {
    if (!info) return;
    var doc = global.document;

    if (dom.editorStatsText) {
      var modeLabel = info.mode === 'edi'
        ? 'EDI'
        : (info.mode === 'codigo' ? ('Código: ' + (info.language || 'texto')) : 'Texto');
      dom.editorStatsText.textContent =
        modeLabel + ' · ' + info.lineCount + ' líneas · ' + info.charCount + ' caracteres';
    }

    if (dom.editorEdiInfo) {
      clearElement(dom.editorEdiInfo);
      if (info.mode === 'edi' && info.ediInfo) {
        var edi = info.ediInfo;
        var pill = doc.createElement('span');
        pill.className = 'editor-edi-pill';
        pill.textContent = edi.detected ? edi.docType : 'EDIFACT';
        dom.editorEdiInfo.appendChild(pill);

        var desc = doc.createElement('span');
        var sepDesc = 'Separadores [' + edi.delimiters.segmentTerm + ' ' + edi.delimiters.elementSep + ' ' + edi.delimiters.componentSep + ']';
        if (edi.detected) {
          desc.textContent =
            edi.docLabel +
            (edi.version ? ' (' + edi.version + ')' : '') +
            ' · ' + edi.segmentCount + ' segs · ' + sepDesc +
            (edi.hasUNA ? ' · UNA activo' : '') +
            ' (detección visual, no validación formal)';
        } else {
          desc.textContent =
            'Sin segmento UNH detectado · ' + edi.segmentCount + ' segs · ' + sepDesc +
            (edi.hasUNA ? ' · UNA activo' : '') +
            ' (detección visual)';
        }
        dom.editorEdiInfo.appendChild(desc);
      } else {
        var hint = doc.createElement('span');
        hint.textContent = 'Ctrl+F Buscar/Reemplazar · Ctrl+S Guardar · Ctrl+Z Deshacer';
        dom.editorEdiInfo.appendChild(hint);
      }
    }
  }

  /* [03.6_RENDER_COMPLETO_Y_ESTADO] */
  function renderAll(forceReloadEditor) {
    renderNavigationCounts();
    renderCategories();
    renderNotesList();
    renderEditor(Boolean(forceReloadEditor));
  }

  function renderStorageStatus(statusObj) {
    if (!dom.storageIndicator || !dom.storageIndicatorText) return;
    var ns = global[NAMESPACE_KEY] || {};
    var status = statusObj || (ns.Autosave ? ns.Autosave.getStatus() : {
      code: 'disconnected',
      message: 'Sin carpeta conectada (guardado en navegador)'
    });

    dom.storageIndicator.classList.remove(
      'storage-indicator--disconnected',
      'storage-indicator--local',
      'storage-indicator--writing',
      'storage-indicator--danger'
    );

    if (status.code === 'savedLocal') {
      dom.storageIndicator.classList.add('storage-indicator--local');
    } else if (status.code === 'writing' || status.code === 'retrying') {
      dom.storageIndicator.classList.add('storage-indicator--writing');
    } else if (status.code === 'conflict' || status.code === 'error') {
      dom.storageIndicator.classList.add('storage-indicator--danger');
    } else {
      dom.storageIndicator.classList.add('storage-indicator--disconnected');
    }

    dom.storageIndicatorText.textContent = status.message;
  }

  function renderThemeButton(themeId) {
    var ns = global[NAMESPACE_KEY] || {};
    var info = ns.Settings && typeof ns.Settings.getThemeInfo === 'function'
      ? ns.Settings.getThemeInfo(themeId)
      : { id: themeId, label: themeId === 'dark' ? 'Tema Oscuro' : 'Tema Claro', baseMode: themeId === 'dark' ? 'dark' : 'light' };
    var isDark = info.baseMode === 'dark';

    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = info.label.replace(/\s*\(.*\)$/, '');
    }
    if (dom.themeIconSun) dom.themeIconSun.classList.toggle('hidden', isDark);
    if (dom.themeIconMoon) dom.themeIconMoon.classList.toggle('hidden', !isDark);
  }

  /* ==========================================================================
   * [04_ACCIONES_DE_NOTAS_Y_CATEGORIAS]
   * ========================================================================== */

  /* [04.1_NAVEGACION_Y_SELECCION] */
  function setView(view, categoriaId, titleLabel) {
    uiState.view = view;
    uiState.categoriaId = categoriaId || '';
    if (dom.panelTitle && titleLabel) {
      dom.panelTitle.textContent = titleLabel;
    }
    renderAll();
  }

  function selectNote(noteId) {
    uiState.selectedNoteId = noteId;
    renderNotesList();
    renderEditor();
  }

  /* [04.2_CREAR_Y_AUTOGUARDAR_NOTA] */
  function handleCreateNote() {
    var ns = global[NAMESPACE_KEY];
    var targetCatId = uiState.view === 'category' && uiState.categoriaId
      ? uiState.categoriaId
      : ns.Categories.DEFAULT_CATEGORY_ID;

    if (uiState.view === 'trash') {
      uiState.view = 'all';
      uiState.categoriaId = '';
      if (dom.panelTitle) dom.panelTitle.textContent = 'Todas las notas';
    }

    var res = ns.Notes.create({
      titulo: 'Nueva nota técnica',
      contenido: '',
      categoriaId: targetCatId,
      favorito: uiState.view === 'favorites'
    });

    if (res.ok && res.note) {
      uiState.selectedNoteId = res.note.id;
      renderAll();
      if (dom.editorTitle) {
        dom.editorTitle.focus();
        dom.editorTitle.select();
      }
    }
  }

  function scheduleAutosave() {
    if (!uiState.selectedNoteId) return;
    if (autosaveTimer) {
      global.clearTimeout(autosaveTimer);
    }
    autosaveTimer = global.setTimeout(function () {
      flushNoteEdits();
    }, AUTOSAVE_DELAY_MS);
  }

  function flushNoteEdits() {
    if (autosaveTimer) {
      global.clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
    if (!uiState.selectedNoteId) return;

    var ns = global[NAMESPACE_KEY];
    var current = ns.Notes.getById(uiState.selectedNoteId);
    if (!current || current.enPapelera) return;

    var nextTitle = dom.editorTitle ? dom.editorTitle.value : current.titulo;
    var nextContent = ns.EditorManager ? ns.EditorManager.getValue() : current.contenido;

    if (nextTitle === current.titulo && nextContent === current.contenido) {
      return;
    }

    ns.Notes.update(uiState.selectedNoteId, {
      titulo: nextTitle,
      contenido: nextContent
    });
  }

  /* [04.4_CONECTAR_CARPETA_Y_BACKUP] */
  function syncAfterFolderConnected(folderName, isInitialAutoRestore) {
    var ns = global[NAMESPACE_KEY];
    uiState.storageConnected = true;

    if (dom.btnConnectFolderLabel) {
      dom.btnConnectFolderLabel.textContent = 'Carpeta: ' + folderName;
    }
    if (dom.btnReloadFolder) {
      dom.btnReloadFolder.classList.remove('hidden');
    }
    if (dom.reconnectBanner) {
      dom.reconnectBanner.classList.add('hidden');
    }

    ns.Autosave.setStatus('writing', 'Leyendo carpeta local...');
    return ns.Storage.loadAllFromFolder().then(function (loadRes) {
      if (!loadRes || !loadRes.ok) {
        ns.Autosave.setStatus('error');
        return;
      }

      if (loadRes.hasData) {
        if (loadRes.settings) ns.Settings.hydrate(loadRes.settings);
        if (loadRes.categories && loadRes.categories.length > 0) ns.Categories.hydrate(loadRes.categories);
        if (Array.isArray(loadRes.notes)) ns.Notes.hydrate(loadRes.notes);

        // Forzar refresco de inputs del editor con los datos recién leídos del disco
        if (global.document.activeElement && typeof global.document.activeElement.blur === 'function') {
          global.document.activeElement.blur();
        }

        return ns.Storage.saveRecoverySnapshot({
          notes: ns.Notes.getAll(),
          categories: ns.Categories.getAll(),
          settings: ns.Settings.getAll()
        }).then(function () {
          ns.Autosave.setStatus('savedLocal');
          renderAll(true);
          if (loadRes.conflictFiles && loadRes.conflictFiles.length > 0) {
            openModal({
              title: 'Archivos de conflicto detectados en la carpeta',
              paragraphs: [
                'Se encontraron ' + loadRes.conflictFiles.length + ' archivo(s) de conflicto previos en notas/: ' + loadRes.conflictFiles.join(', ') + '.',
                'Puedes revisarlos directamente en tu carpeta de datos cuando lo desees.'
              ]
            });
          }
        });
      }

      // Carpeta nueva vacía: volcar datos actuales (configuracion.json, categorias.json y notas/*.json)
      return ns.Autosave.syncAllToFolder().then(function () {
        renderAll();
        if (!isInitialAutoRestore) {
          openModal({
            title: 'Carpeta conectada correctamente',
            paragraphs: [
              'Se ha inicializado la estructura local en "' + folderName + '" (configuracion.json, categorias.json, notas/ y backups/).',
              'Los cambios se guardarán automáticamente en disco tras 800 ms o al pulsar Ctrl+S.'
            ]
          });
        }
      });
    });
  }

  function handleConnectFolder() {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Storage) return;

    flushNoteEdits();
    ns.Storage.connectFolder().then(function (connectRes) {
      if (!connectRes.ok) {
        if (!connectRes.cancelled && connectRes.error) {
          openModal({
            title: 'No se pudo conectar la carpeta',
            paragraphs: [connectRes.error]
          });
        }
        return;
      }
      return syncAfterFolderConnected(connectRes.folderName, false);
    });
  }

  function handleReconnectFolder() {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Storage) return;

    flushNoteEdits();
    ns.Storage.reconnectSavedFolder().then(function (connectRes) {
      if (!connectRes.ok) {
        if (!connectRes.cancelled && connectRes.error) {
          openModal({
            title: 'No se pudo reconectar la carpeta',
            paragraphs: [connectRes.error]
          });
        }
        return;
      }
      return syncAfterFolderConnected(connectRes.folderName, false);
    });
  }

  function handleReloadFolder() {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Storage || !ns.Storage.isConnected()) return;
    syncAfterFolderConnected(ns.Storage.getFolderName(), true);
  }

  function showReconnectBanner(folderName, hasHandle) {
    if (!dom.reconnectBanner || !dom.reconnectBannerText) return;
    dom.reconnectBannerText.textContent =
      'Última carpeta conectada: "' + folderName + '". ' +
      (hasHandle
        ? 'Pulsa "Reconectar carpeta" para restaurar el permiso y cargar los cambios del disco.'
        : 'Por seguridad del navegador en local (file://), pulsa "Reconectar carpeta" para volver a seleccionarla y cargar los cambios del disco.');
    dom.reconnectBanner.classList.remove('hidden');
  }

  function handleExportBackup() {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Backup) return;
    flushNoteEdits();

    ns.Backup.exportBackup().then(function (res) {
      if (!res.ok) {
        openModal({ title: 'Error al exportar', paragraphs: [res.error || 'No se pudo exportar el backup.'] });
        return;
      }
      var lines = [
        'Archivo descargado: ' + res.filename + ' (' + res.notesCount + ' notas, ' + res.categoriesCount + ' categorías).'
      ];
      if (res.savedInFolder) {
        lines.push('También se ha guardado una copia en la subcarpeta backups/ de tu carpeta conectada.');
      }
      openModal({ title: 'Backup JSON exportado', paragraphs: lines });
    });
  }

  function handleImportBackupFile(file) {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Backup || !file) return;

    openModal({
      title: 'Importar copia de seguridad JSON',
      paragraphs: [
        'Archivo seleccionado: ' + file.name,
        'Esta acción reemplazará las notas y categorías actuales por las del archivo de respaldo. ¿Deseas continuar?'
      ],
      showCancel: true,
      confirmLabel: 'Importar respaldo',
      onConfirm: function () {
        ns.Backup.importBackupFromFile(file).then(function (res) {
          if (!res.ok) {
            openModal({ title: 'Error al importar', paragraphs: [res.error || 'Archivo inválido.'] });
            return;
          }
          renderAll();
          openModal({
            title: 'Respaldo importado correctamente',
            paragraphs: [
              'Se han cargado ' + res.notesCount + ' notas y ' + res.categoriesCount + ' categorías.'
            ]
          });
        });
      }
    });
  }

  /* [04.5_HERRAMIENTAS_EDITOR] */
  function applyToolbarFormat(insertText, wrapToken) {
    var ns = global[NAMESPACE_KEY];
    if (ns.EditorManager) {
      ns.EditorManager.insertOrWrap(insertText, wrapToken);
    }
  }

  function handleAutoDetectLanguage() {
    var ns = global[NAMESPACE_KEY];
    if (!uiState.selectedNoteId || !ns.EditorManager) return;

    var detected = ns.EditorManager.detectLanguageFromContent(ns.EditorManager.getValue());
    ns.Notes.update(uiState.selectedNoteId, {
      tipoEditor: detected.mode,
      lenguaje: detected.language
    });
    ns.EditorManager.setModeAndLanguage(detected.mode, detected.language);
  }

  /* ==========================================================================
   * [05_MODALES_Y_CONFIRMACIONES]
   * ========================================================================== */

  /* [05.1_MODAL_INFO_Y_CONFIRMACION] */
  function openModal(options) {
    var opts = options || {};
    if (!dom.modalBackdrop || !dom.modalTitle || !dom.modalBody) return;

    dom.modalTitle.textContent = opts.title || 'Información';
    clearElement(dom.modalBody);

    var paragraphs = Array.isArray(opts.paragraphs) ? opts.paragraphs : [];
    for (var i = 0; i < paragraphs.length; i++) {
      var p = global.document.createElement('p');
      p.textContent = paragraphs[i];
      dom.modalBody.appendChild(p);
    }

    pendingModalConfirm = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;

    if (dom.modalCancelBtn) {
      dom.modalCancelBtn.classList.toggle('hidden', !opts.showCancel);
    }
    if (dom.modalConfirmBtn) {
      dom.modalConfirmBtn.textContent = opts.confirmLabel || 'Entendido';
      dom.modalConfirmBtn.classList.remove('btn-primary', 'btn-danger');
      dom.modalConfirmBtn.classList.add(opts.danger ? 'btn-danger' : 'btn-primary');
    }

    dom.modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    pendingModalConfirm = null;
    if (dom.modalBackdrop) {
      dom.modalBackdrop.classList.add('hidden');
    }
  }

  /* [05.2_MODAL_CATEGORIA] */
  function openCategoryModal(categoryToEdit) {
    if (!dom.catModalBackdrop) return;
    var isEdit = Boolean(categoryToEdit);

    dom.catModalTitle.textContent = isEdit ? 'Editar categoría' : 'Nueva categoría';
    dom.catFormId.value = isEdit ? categoryToEdit.id : '';
    dom.catFormName.value = isEdit ? categoryToEdit.nombre : '';
    dom.catFormColor.value = isEdit ? categoryToEdit.color : '#2563eb';
    highlightSwatch(dom.catFormColor.value);

    if (dom.catFormError) {
      dom.catFormError.textContent = '';
      dom.catFormError.classList.add('hidden');
    }

    dom.catModalBackdrop.classList.remove('hidden');
    dom.catFormName.focus();
  }

  function closeCategoryModal() {
    if (dom.catModalBackdrop) {
      dom.catModalBackdrop.classList.add('hidden');
    }
  }

  function highlightSwatch(hexColor) {
    var target = (hexColor || '').toLowerCase();
    for (var i = 0; i < dom.catColorSwatches.length; i++) {
      var sw = dom.catColorSwatches[i];
      sw.classList.toggle('is-selected', (sw.getAttribute('data-swatch') || '').toLowerCase() === target);
    }
  }

  function confirmDeleteCategory(cat) {
    var ns = global[NAMESPACE_KEY];
    openModal({
      title: 'Eliminar categoría "' + cat.nombre + '"',
      paragraphs: [
        '¿Seguro que deseas eliminar esta categoría?',
        'Las notas asociadas no se perderán: se moverán automáticamente a la categoría "General".'
      ],
      showCancel: true,
      confirmLabel: 'Eliminar categoría',
      danger: true,
      onConfirm: function () {
        var res = ns.Categories.remove(cat.id);
        if (res.ok && uiState.view === 'category' && uiState.categoriaId === cat.id) {
          setView('all', '', 'Todas las notas');
        }
      }
    });
  }

  /* ==========================================================================
   * [06_ENLACE_DE_EVENTOS_Y_BOOTSTRAP]
   * ========================================================================== */

  /* [06.1_BIND_DOM_EVENTS] */
  function bindDOMEvents() {
    var ns = global[NAMESPACE_KEY];

    // Vistas principales (Todas, Favoritos, Papelera)
    for (var i = 0; i < dom.viewNavButtons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          setView(btn.getAttribute('data-nav-view'), '', btn.getAttribute('data-nav-label'));
        });
      })(dom.viewNavButtons[i]);
    }

    // Buscador y ordenación
    if (dom.searchInput) {
      dom.searchInput.addEventListener('input', function (evt) {
        uiState.search = (evt.target.value || '').trim();
        if (dom.searchClearBtn) {
          dom.searchClearBtn.classList.toggle('hidden', uiState.search.length === 0);
        }
        renderNotesList();
        renderEditor();
      });
    }

    if (dom.searchClearBtn) {
      dom.searchClearBtn.addEventListener('click', function () {
        uiState.search = '';
        if (dom.searchInput) {
          dom.searchInput.value = '';
          dom.searchInput.focus();
        }
        dom.searchClearBtn.classList.add('hidden');
        renderNotesList();
        renderEditor();
      });
    }

    if (dom.notesSortSelect) {
      dom.notesSortSelect.addEventListener('change', function (evt) {
        uiState.sortBy = evt.target.value;
        renderNotesList();
      });
    }

    if (dom.filterModuleSelect) {
      dom.filterModuleSelect.addEventListener('change', function (evt) {
        uiState.moduloId = evt.target.value || '';
        renderNotesList();
        renderEditor(false);
      });
    }

    if (dom.filterEditorSelect) {
      dom.filterEditorSelect.addEventListener('change', function (evt) {
        uiState.tipoEditor = evt.target.value || '';
        renderNotesList();
        renderEditor(false);
      });
    }

    // CRUD Notas
    if (dom.btnNewNote) dom.btnNewNote.addEventListener('click', handleCreateNote);
    if (dom.btnEmptyNewNote) dom.btnEmptyNewNote.addEventListener('click', handleCreateNote);

    if (dom.editorTitle) dom.editorTitle.addEventListener('input', scheduleAutosave);

    if (dom.editorCategorySelect) {
      dom.editorCategorySelect.addEventListener('change', function (evt) {
        if (!uiState.selectedNoteId) return;
        ns.Notes.changeCategory(uiState.selectedNoteId, evt.target.value);
      });
    }

    if (dom.editorTypeSelect) {
      dom.editorTypeSelect.addEventListener('change', function (evt) {
        if (!uiState.selectedNoteId) return;
        var nextMode = evt.target.value;
        var nextLang = nextMode === 'codigo'
          ? (dom.editorLangSelect && dom.editorLangSelect.value ? dom.editorLangSelect.value : 'javascript')
          : (nextMode === 'edi' ? 'edifact' : '');
        ns.Notes.update(uiState.selectedNoteId, { tipoEditor: nextMode, lenguaje: nextLang });
        if (ns.EditorManager) {
          ns.EditorManager.setModeAndLanguage(nextMode, nextLang);
        }
      });
    }

    if (dom.editorLangSelect) {
      dom.editorLangSelect.addEventListener('change', function (evt) {
        if (!uiState.selectedNoteId) return;
        var nextLang = evt.target.value;
        ns.Notes.update(uiState.selectedNoteId, { tipoEditor: 'codigo', lenguaje: nextLang });
        if (ns.EditorManager) {
          ns.EditorManager.setModeAndLanguage('codigo', nextLang);
        }
      });
    }

    if (dom.btnDetectLang) {
      dom.btnDetectLang.addEventListener('click', handleAutoDetectLanguage);
    }

    if (dom.btnEditorSearch) {
      dom.btnEditorSearch.addEventListener('click', function () {
        if (ns.EditorManager) ns.EditorManager.openSearch();
      });
    }

    if (dom.btnToggleWrap) {
      dom.btnToggleWrap.addEventListener('click', function () {
        if (!ns.EditorManager) return;
        var enabled = ns.EditorManager.toggleLineWrap();
        dom.btnToggleWrap.classList.toggle('is-active', enabled);
      });
    }

    if (dom.btnCopyEditor) {
      dom.btnCopyEditor.addEventListener('click', function () {
        if (!ns.EditorManager) return;
        ns.EditorManager.copySelectionOrFull().then(function (res) {
          if (res && res.ok) {
            var prevText = dom.btnCopyEditor.textContent;
            dom.btnCopyEditor.textContent = res.isSelection ? '¡Selección copiada!' : '¡Copiado!';
            dom.btnCopyEditor.classList.add('is-active');
            global.setTimeout(function () {
              dom.btnCopyEditor.textContent = prevText || 'Copiar';
              dom.btnCopyEditor.classList.remove('is-active');
            }, 1500);
          }
        });
      });
    }

    if (dom.btnDownloadSnippet) {
      dom.btnDownloadSnippet.addEventListener('click', function () {
        if (!ns.EditorManager || !uiState.selectedNoteId) return;
        var note = ns.Notes.getById(uiState.selectedNoteId);
        ns.EditorManager.downloadSnippetOrFull(note ? note.titulo : 'nota_tecnica');
      });
    }

    if (dom.btnToggleFavorite) {
      dom.btnToggleFavorite.addEventListener('click', function () {
        if (!uiState.selectedNoteId) return;
        ns.Notes.toggleFavorite(uiState.selectedNoteId);
      });
    }

    if (dom.btnDuplicateNote) {
      dom.btnDuplicateNote.addEventListener('click', function () {
        if (!uiState.selectedNoteId) return;
        flushNoteEdits();
        var res = ns.Notes.duplicate(uiState.selectedNoteId);
        if (res.ok && res.note) {
          uiState.selectedNoteId = res.note.id;
          renderAll();
        }
      });
    }

    if (dom.btnTrashNote) {
      dom.btnTrashNote.addEventListener('click', function () {
        if (!uiState.selectedNoteId) return;
        flushNoteEdits();
        ns.Notes.moveToTrash(uiState.selectedNoteId);
      });
    }

    if (dom.btnRestoreNote) {
      dom.btnRestoreNote.addEventListener('click', function () {
        if (!uiState.selectedNoteId) return;
        ns.Notes.restoreFromTrash(uiState.selectedNoteId);
      });
    }

    if (dom.btnDeletePermanent) {
      dom.btnDeletePermanent.addEventListener('click', function () {
        if (!uiState.selectedNoteId) return;
        var targetId = uiState.selectedNoteId;
        openModal({
          title: 'Eliminar nota definitivamente',
          paragraphs: [
            'Esta acción eliminará la nota de forma permanente y no se puede deshacer.',
            '¿Deseas continuar?'
          ],
          showCancel: true,
          confirmLabel: 'Eliminar definitivamente',
          danger: true,
          onConfirm: function () {
            ns.Notes.deletePermanent(targetId);
          }
        });
      });
    }

    if (dom.btnEmptyTrash) {
      dom.btnEmptyTrash.addEventListener('click', function () {
        openModal({
          title: 'Vaciar papelera',
          paragraphs: [
            'Se eliminarán definitivamente todas las notas que están en la papelera.',
            'Esta acción no se puede deshacer.'
          ],
          showCancel: true,
          confirmLabel: 'Vaciar papelera',
          danger: true,
          onConfirm: function () {
            ns.Notes.emptyTrash();
          }
        });
      });
    }

    // Barra de herramientas
    for (var t = 0; t < dom.toolbarButtons.length; t++) {
      (function (tb) {
        tb.addEventListener('click', function () {
          applyToolbarFormat(tb.getAttribute('data-insert'), tb.getAttribute('data-wrap'));
        });
      })(dom.toolbarButtons[t]);
    }

    // Categorías modal
    if (dom.btnNewCategory) {
      dom.btnNewCategory.addEventListener('click', function () {
        openCategoryModal(null);
      });
    }
    if (dom.catModalCloseBtn) dom.catModalCloseBtn.addEventListener('click', closeCategoryModal);
    if (dom.catModalCancelBtn) dom.catModalCancelBtn.addEventListener('click', closeCategoryModal);
    if (dom.catModalBackdrop) {
      dom.catModalBackdrop.addEventListener('click', function (evt) {
        if (evt.target === dom.catModalBackdrop) closeCategoryModal();
      });
    }

    if (dom.catFormColor) {
      dom.catFormColor.addEventListener('input', function (evt) {
        highlightSwatch(evt.target.value);
      });
    }

    for (var s = 0; s < dom.catColorSwatches.length; s++) {
      (function (sw) {
        sw.addEventListener('click', function () {
          var hex = sw.getAttribute('data-swatch');
          if (dom.catFormColor && hex) {
            dom.catFormColor.value = hex;
            highlightSwatch(hex);
          }
        });
      })(dom.catColorSwatches[s]);
    }

    if (dom.catForm) {
      dom.catForm.addEventListener('submit', function (evt) {
        evt.preventDefault();
        var catId = dom.catFormId.value;
        var payload = {
          nombre: dom.catFormName.value,
          color: dom.catFormColor.value
        };

        var res = catId
          ? ns.Categories.update(catId, payload)
          : ns.Categories.create(payload);

        if (!res.ok) {
          if (dom.catFormError) {
            dom.catFormError.textContent = res.error || 'Error al guardar la categoría.';
            dom.catFormError.classList.remove('hidden');
          }
          return;
        }
        closeCategoryModal();
      });
    }

    // Tema, carpeta de datos y módulos
    if (dom.btnThemeToggle) {
      dom.btnThemeToggle.addEventListener('click', function () {
        ns.Settings.toggleTheme();
      });
    }

    if (dom.btnConnectFolder) {
      dom.btnConnectFolder.addEventListener('click', handleConnectFolder);
    }

    if (dom.btnReloadFolder) {
      dom.btnReloadFolder.addEventListener('click', handleReloadFolder);
    }

    if (dom.btnReconnectBanner) {
      dom.btnReconnectBanner.addEventListener('click', handleReconnectFolder);
    }

    if (dom.btnDismissReconnect && dom.reconnectBanner) {
      dom.btnDismissReconnect.addEventListener('click', function () {
        dom.reconnectBanner.classList.add('hidden');
      });
    }

    if (dom.btnManualSave && ns.Autosave) {
      dom.btnManualSave.addEventListener('click', function () {
        flushNoteEdits();
        ns.Autosave.flushNow();
      });
    }

    if (dom.btnExportBackup) {
      dom.btnExportBackup.addEventListener('click', handleExportBackup);
    }

    if (dom.btnImportBackup && dom.backupFileInput) {
      dom.btnImportBackup.addEventListener('click', function () {
        dom.backupFileInput.value = '';
        dom.backupFileInput.click();
      });
      dom.backupFileInput.addEventListener('change', function (evt) {
        var file = evt.target.files && evt.target.files[0];
        if (file) {
          handleImportBackupFile(file);
        }
      });
    }

    if (dom.btnModules) {
      dom.btnModules.addEventListener('click', function () {
        if (ns.ManagersUI) ns.ManagersUI.openModulesModal();
      });
    }

    if (dom.btnTemplates) {
      dom.btnTemplates.addEventListener('click', function () {
        if (ns.ManagersUI) ns.ManagersUI.openTemplatesModal('all');
      });
    }

    if (dom.btnSettings) {
      dom.btnSettings.addEventListener('click', function () {
        if (ns.ManagersUI) ns.ManagersUI.openSettingsModal();
      });
    }

    if (dom.btnNewFromTemplate) {
      dom.btnNewFromTemplate.addEventListener('click', function () {
        if (ns.ManagersUI) ns.ManagersUI.openTemplatesModal('all');
      });
    }

    if (dom.btnExportNote) {
      dom.btnExportNote.addEventListener('click', function () {
        if (ns.ManagersUI) ns.ManagersUI.openExportModal();
      });
    }

    // Modal de información / confirmación
    if (dom.modalCloseBtn) dom.modalCloseBtn.addEventListener('click', closeModal);
    if (dom.modalCancelBtn) dom.modalCancelBtn.addEventListener('click', closeModal);
    if (dom.modalConfirmBtn) {
      dom.modalConfirmBtn.addEventListener('click', function () {
        var cb = pendingModalConfirm;
        closeModal();
        if (cb) cb();
      });
    }
    if (dom.modalBackdrop) {
      dom.modalBackdrop.addEventListener('click', function (evt) {
        if (evt.target === dom.modalBackdrop) closeModal();
      });
    }

    // Atajos de teclado
    global.document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape') {
        closeModal();
        closeCategoryModal();
      }
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'k') {
        evt.preventDefault();
        if (dom.searchInput) dom.searchInput.focus();
      }
    });
  }

  /* [06.2_SUSCRIPCIONES_BUS_DE_EVENTOS] */
  function bindCoreEvents() {
    var ns = global[NAMESPACE_KEY];
    if (!ns.Events) return;

    ns.Events.on('settings:theme-changed', function (payload) {
      if (payload && payload.theme) {
        renderThemeButton(payload.theme);
        if (ns.EditorManager) {
          ns.EditorManager.setTheme(payload.baseMode || ns.Settings.getThemeBaseMode(payload.theme));
        }
      }
    });

    ns.Events.on('settings:hydrated', function (payload) {
      if (payload && payload.theme) {
        renderThemeButton(payload.theme);
        if (ns.EditorManager) {
          ns.EditorManager.setTheme(payload.baseMode || ns.Settings.getThemeBaseMode(payload.theme));
        }
      }
    });

    ns.Events.on('categories:changed', function () {
      renderAll(false);
    });

    ns.Events.on('categories:hydrated', function () {
      renderAll(false);
    });

    ns.Events.on('notes:changed', function () {
      renderAll(false);
    });

    ns.Events.on('notes:hydrated', function () {
      renderAll(true);
    });

    ns.Events.on('editor:status-info', function (info) {
      renderEditorInfoBar(info);
    });

    ns.Events.on('modules:changed', function () {
      renderNavigationCounts();
    });

    ns.Events.on('templates:changed', function () {
      renderNavigationCounts();
    });

    ns.Events.on('modules:error', function (payload) {
      if (!payload) return;
      openModal({
        title: 'Módulo aislado por error',
        paragraphs: [
          'El módulo "' + payload.moduleId + '" fue desactivado automáticamente para proteger el núcleo.',
          'Detalle: ' + (payload.error || 'Error interno desconocido.')
        ]
      });
    });

    ns.Events.on('autosave:before-flush', function () {
      flushNoteEdits();
    });

    ns.Events.on('autosave:status', function (statusObj) {
      renderStorageStatus(statusObj);
    });

    ns.Events.on('storage:conflict', function (payload) {
      if (!payload) return;
      openModal({
        title: 'Conflicto de sincronización detectado',
        paragraphs: [
          'La nota "' + payload.titulo + '" fue modificada externamente en disco (por ejemplo, desde otro equipo con OneDrive) después de su última lectura.',
          'Para evitar pérdida de datos NO se ha sobrescrito el archivo original (' + payload.originalFilename + '). Tu versión se ha guardado aparte como: ' + payload.conflictFilename + ' dentro de notas/.'
        ]
      });
    });
  }

  /* [06.3_BOOTSTRAP] */
  function bootstrap() {
    var ns = global[NAMESPACE_KEY] || {};
    if (
      !ns.Events || !ns.Validation || !ns.Migrations || !ns.ModuleAPI ||
      !ns.Settings || !ns.Categories || !ns.Notes ||
      !ns.Storage || !ns.Autosave || !ns.Backup || !ns.EditorManager ||
      !ns.Exporters || !ns.TemplateManager || !ns.ModuleManager || !ns.ManagersUI
    ) {
      console.error('[MisNotas.App] Faltan módulos requeridos. Verifica el orden de <script> en index.html.');
      return;
    }

    cacheDOM();
    var activeTheme = ns.Settings.init();
    ns.Categories.init();
    ns.Notes.init();
    ns.TemplateManager.init();
    ns.ModuleManager.init();
    ns.Autosave.init();

    ns.EditorManager.init({
      mountEl: dom.cmEditorHost,
      theme: ns.Settings.getThemeBaseMode(activeTheme),
      onDocChange: function (_newText, noteId) {
        if (noteId && noteId === uiState.selectedNoteId) {
          scheduleAutosave();
        }
      }
    });

    ns.ManagersUI.init({
      getSelectedNote: function () {
        return uiState.selectedNoteId ? ns.Notes.getById(uiState.selectedNoteId) : null;
      },
      flushNoteEdits: flushNoteEdits,
      onNoteCreatedFromTemplate: function (createdNote) {
        if (uiState.view === 'trash') {
          uiState.view = 'all';
          uiState.categoriaId = '';
          if (dom.panelTitle) dom.panelTitle.textContent = 'Todas las notas';
        }
        uiState.selectedNoteId = createdNote.id;
        renderAll(true);
        if (dom.editorTitle) {
          dom.editorTitle.focus();
          dom.editorTitle.select();
        }
      },
      openAlertModal: function (title, paragraphs) {
        openModal({ title: title, paragraphs: paragraphs });
      },
      onConnectFolder: handleConnectFolder,
      onExportBackup: handleExportBackup,
      onImportBackupClick: function () {
        if (dom.backupFileInput) {
          dom.backupFileInput.value = '';
          dom.backupFileInput.click();
        }
      }
    });

    bindDOMEvents();
    bindCoreEvents();

    renderThemeButton(activeTheme);
    renderStorageStatus();
    renderAll(true);

    // Inicializar IndexedDB de recuperación rápida, restaurar espejo e intentar reconectar carpeta
    ns.Storage.initRecoveryDB().then(function (ready) {
      var snapshotPromise = ready
        ? ns.Storage.loadRecoverySnapshot().then(function (snapshot) {
          if (snapshot && snapshot.hasData) {
            if (snapshot.settings) ns.Settings.hydrate(snapshot.settings);
            if (snapshot.categories && snapshot.categories.length > 0) ns.Categories.hydrate(snapshot.categories);
            if (Array.isArray(snapshot.notes) && snapshot.notes.length > 0) ns.Notes.hydrate(snapshot.notes);
            renderAll();
          } else {
            return ns.Storage.saveRecoverySnapshot({
              notes: ns.Notes.getAll(),
              categories: ns.Categories.getAll(),
              settings: ns.Settings.getAll()
            });
          }
        })
        : Promise.resolve();

      return snapshotPromise.then(function () {
        return ns.Storage.tryRestoreSavedFolder().then(function (restoreRes) {
          if (!restoreRes) return;
          if (restoreRes.status === 'connected') {
            return syncAfterFolderConnected(restoreRes.folderName, true);
          }
          if (restoreRes.status === 'needs-permission' || restoreRes.status === 'needs-picker') {
            showReconnectBanner(restoreRes.folderName, restoreRes.status === 'needs-permission');
          }
        });
      });
    });

    ns.Events.emit('app:ready', {
      version: '2.0.0-phase3-4',
      theme: activeTheme
    });
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      version: '2.0.0-phase2',
      bootstrap: bootstrap
    });

    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
      bootstrap();
    }
  } catch (initError) {
    console.error('[MisNotas.App] Error crítico durante el arranque:', initError);
  }
})(window);

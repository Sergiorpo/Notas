/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/managers-ui.js
 * Descripción: Controlador de interfaz para los modales de Exportación
 *              (TXT/MD/PDF), Gestor de Módulos y Gestor de Plantillas.
 *              Mantiene `js/app.js` desacoplado y libre de lógica monolítica.
 * Responsabilidades:
 *   - Gestionar el modal de exportación de la nota activa (TXT, MD, PDF).
 *   - Renderizar de forma segura (sin innerHTML) el Gestor de Módulos con
 *     activar/desactivar, creación sin código e importar/exportar JSON.
 *   - Renderizar el Gestor de Plantillas con filtros por módulo, uso directo
 *     para crear una nota y CRUD completo (crear, editar, duplicar, eliminar).
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Exporters
 *   - window.MisNotas.ModuleManager
 *   - window.MisNotas.TemplateManager
 *   - window.MisNotas.Categories
 *   - window.MisNotas.Notes
 * Namespace destino: window.MisNotas.ManagersUI
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'ManagersUI';

  var dom = {};
  var callbacks = {
    getSelectedNote: null,
    flushNoteEdits: null,
    onNoteCreatedFromTemplate: null,
    openAlertModal: null,
    onConnectFolder: null,
    onExportBackup: null,
    onImportBackupClick: null
  };

  var activeTemplateFilter = 'all';

  /* ==========================================================================
   * [02_DOM_Y_UTILIDADES]
   * ========================================================================== */

  /* [02.1_CACHE_DOM] */
  function cacheDOM() {
    var doc = global.document;

    // Export modal
    dom.exportModal = doc.getElementById('export-modal');
    dom.exportCloseBtn = doc.getElementById('export-modal-close-btn');
    dom.exportDoneBtn = doc.getElementById('export-modal-done-btn');
    dom.exportTxtMeta = doc.getElementById('export-txt-meta');
    dom.exportMdMeta = doc.getElementById('export-md-meta');
    dom.exportPdfLines = doc.getElementById('export-pdf-lines');
    dom.exportPdfColors = doc.getElementById('export-pdf-colors');
    dom.btnDoExportTxt = doc.getElementById('btn-do-export-txt');
    dom.btnDoExportMd = doc.getElementById('btn-do-export-md');
    dom.btnDoExportPdf = doc.getElementById('btn-do-export-pdf');

    // Modules modal
    dom.modulesModal = doc.getElementById('modules-modal');
    dom.modulesCloseBtn = doc.getElementById('modules-modal-close-btn');
    dom.modulesDoneBtn = doc.getElementById('modules-modal-done-btn');
    dom.modulesList = doc.getElementById('modules-manager-list');
    dom.btnToggleNewModForm = doc.getElementById('btn-toggle-new-module-form');
    dom.btnCancelNewMod = doc.getElementById('btn-cancel-new-module');
    dom.customModForm = doc.getElementById('custom-module-form');
    dom.modFormName = doc.getElementById('mod-form-name');
    dom.modFormColor = doc.getElementById('mod-form-color');
    dom.modFormVersion = doc.getElementById('mod-form-version');
    dom.modFormDesc = doc.getElementById('mod-form-desc');
    dom.modFormCss = doc.getElementById('mod-form-css');
    dom.modFormError = doc.getElementById('mod-form-error');
    dom.btnImportModJson = doc.getElementById('btn-import-module-json');
    dom.modImportInput = doc.getElementById('module-import-input');

    // Templates modal
    dom.templatesModal = doc.getElementById('templates-modal');
    dom.templatesCloseBtn = doc.getElementById('templates-modal-close-btn');
    dom.templatesDoneBtn = doc.getElementById('templates-modal-done-btn');
    dom.templatesFilterPills = doc.getElementById('templates-filter-pills');
    dom.templatesList = doc.getElementById('templates-manager-list');
    dom.btnNewTplForm = doc.getElementById('btn-new-template-form');
    dom.btnCancelTplForm = doc.getElementById('btn-cancel-template-form');
    dom.tplForm = doc.getElementById('template-crud-form');
    dom.tplFormId = doc.getElementById('tpl-form-id');
    dom.tplFormName = doc.getElementById('tpl-form-name');
    dom.tplFormTitle = doc.getElementById('tpl-form-title');
    dom.tplFormDesc = doc.getElementById('tpl-form-desc');
    dom.tplFormModule = doc.getElementById('tpl-form-module');
    dom.tplFormCategory = doc.getElementById('tpl-form-category');
    dom.tplFormEditor = doc.getElementById('tpl-form-editor');
    dom.tplFormLang = doc.getElementById('tpl-form-lang');
    dom.tplFormColor = doc.getElementById('tpl-form-color');
    dom.tplFormSections = doc.getElementById('tpl-form-sections');
    dom.tplFormInitial = doc.getElementById('tpl-form-initial');
    dom.tplFormError = doc.getElementById('tpl-form-error');

    // Settings & Diagnostics modal
    dom.settingsModal = doc.getElementById('settings-modal');
    dom.settingsCloseBtn = doc.getElementById('settings-modal-close-btn');
    dom.settingsDoneBtn = doc.getElementById('settings-modal-done-btn');
    dom.cfgThemeSelect = doc.getElementById('cfg-theme-select');
    dom.cfgBtnImportTheme = doc.getElementById('cfg-btn-import-theme');
    dom.cfgThemeFileInput = doc.getElementById('cfg-theme-file-input');
    dom.cfgCustomThemesList = doc.getElementById('cfg-custom-themes-list');
    dom.cfgFontSizeInput = doc.getElementById('cfg-fontsize-input');
    dom.cfgFontSizeVal = doc.getElementById('cfg-fontsize-val');
    dom.cfgAutosaveSelect = doc.getElementById('cfg-autosave-select');
    dom.cfgFolderStatus = doc.getElementById('cfg-folder-status');
    dom.cfgBtnConnect = doc.getElementById('cfg-btn-connect-folder');
    dom.cfgBtnExportBackup = doc.getElementById('cfg-btn-export-backup');
    dom.cfgBtnImportBackup = doc.getElementById('cfg-btn-import-backup');
    dom.cfgConflictsList = doc.getElementById('cfg-conflicts-list');
    dom.cfgVersionInfo = doc.getElementById('cfg-version-info');
    dom.cfgBtnRunDiag = doc.getElementById('cfg-btn-run-diagnostics');
    dom.cfgDiagResults = doc.getElementById('cfg-diagnostics-results');
  }

  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  /* ==========================================================================
   * [03_MODAL_EXPORTACION]
   * ========================================================================== */

  /* [03.1_ABRIR_Y_CERRAR_EXPORTACION] */
  function openExportModal() {
    if (!dom.exportModal) return;
    var note = callbacks.getSelectedNote ? callbacks.getSelectedNote() : null;
    if (!note) return;

    if (callbacks.flushNoteEdits) callbacks.flushNoteEdits();
    var isCodeOrEdi = note.tipoEditor === 'codigo' || note.tipoEditor === 'edi';
    if (dom.exportPdfLines) dom.exportPdfLines.checked = isCodeOrEdi;
    if (dom.exportPdfColors) dom.exportPdfColors.checked = true;

    dom.exportModal.classList.remove('hidden');
  }

  function closeExportModal() {
    if (dom.exportModal) dom.exportModal.classList.add('hidden');
  }

  /* ==========================================================================
   * [04_MODAL_GESTOR_DE_MODULOS]
   * ========================================================================== */

  /* [04.1_ABRIR_CERRAR_Y_RENDER_MODULOS] */
  function openModulesModal() {
    if (!dom.modulesModal) return;
    if (dom.customModForm) dom.customModForm.classList.add('hidden');
    renderModulesList();
    dom.modulesModal.classList.remove('hidden');
  }

  function closeModulesModal() {
    if (dom.modulesModal) dom.modulesModal.classList.add('hidden');
  }

  function renderModulesList() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.modulesList || !ns.ModuleManager) return;

    clearElement(dom.modulesList);
    var doc = global.document;
    var list = ns.ModuleManager.getAll();

    for (var i = 0; i < list.length; i++) {
      (function (mod) {
        var card = doc.createElement('div');
        card.className = 'manager-card';

        var main = doc.createElement('div');
        main.className = 'manager-card-main';

        var header = doc.createElement('div');
        header.className = 'manager-card-header';

        var dot = doc.createElement('span');
        dot.className = 'cat-dot';
        dot.style.backgroundColor = mod.color;
        header.appendChild(dot);

        var title = doc.createElement('span');
        title.className = 'manager-card-title';
        title.textContent = mod.nombre;
        header.appendChild(title);

        var verBadge = doc.createElement('span');
        verBadge.className = 'badge mono';
        verBadge.textContent = 'v' + mod.version;
        header.appendChild(verBadge);

        var statusBadge = doc.createElement('span');
        statusBadge.className = 'badge ' + (mod.errorEstado ? 'badge-danger' : (mod.activo ? 'badge-ok' : 'badge-warn'));
        statusBadge.textContent = mod.errorEstado ? 'Aislado (error)' : (mod.activo ? 'Activo' : 'Inactivo');
        header.appendChild(statusBadge);

        var tplCount = ns.TemplateManager ? ns.TemplateManager.getByModule(mod.id).length : 0;
        var tplBadge = doc.createElement('span');
        tplBadge.className = 'badge';
        tplBadge.textContent = tplCount + (tplCount === 1 ? ' plantilla' : ' plantillas');
        header.appendChild(tplBadge);

        main.appendChild(header);

        var desc = doc.createElement('p');
        desc.className = 'manager-card-desc';
        desc.textContent = mod.errorEstado
          ? ('Error aislado: ' + mod.errorEstado)
          : (mod.descripcion || 'Sin descripción.');
        main.appendChild(desc);

        var actions = doc.createElement('div');
        actions.className = 'manager-card-actions';

        var toggleBtn = doc.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'btn btn-secondary btn-sm';
        toggleBtn.textContent = mod.activo ? 'Desactivar' : 'Activar';
        toggleBtn.addEventListener('click', function () {
          ns.ModuleManager.toggleModule(mod.id);
          renderModulesList();
        });
        actions.appendChild(toggleBtn);

        var exportBtn = doc.createElement('button');
        exportBtn.type = 'button';
        exportBtn.className = 'btn btn-ghost btn-sm';
        exportBtn.textContent = 'Exportar JSON';
        exportBtn.addEventListener('click', function () {
          ns.ModuleManager.exportModuleJSON(mod.id);
        });
        actions.appendChild(exportBtn);

        if (mod.origen !== 'integrado') {
          var delBtn = doc.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn-danger-ghost btn-sm';
          delBtn.textContent = 'Eliminar';
          delBtn.addEventListener('click', function () {
            ns.ModuleManager.removeCustomModule(mod.id);
            renderModulesList();
          });
          actions.appendChild(delBtn);
        }

        card.appendChild(main);
        card.appendChild(actions);
        dom.modulesList.appendChild(card);
      })(list[i]);
    }
  }

  /* ==========================================================================
   * [05_MODAL_GESTOR_DE_PLANTILLAS]
   * ========================================================================== */

  /* [05.1_ABRIR_CERRAR_Y_SELECTS_PLANTILLAS] */
  function openTemplatesModal(initialFilter) {
    if (!dom.templatesModal) return;
    activeTemplateFilter = initialFilter || 'all';
    if (dom.tplForm) dom.tplForm.classList.add('hidden');
    populateTemplateFormSelects();
    renderTemplateFilters();
    renderTemplatesList();
    dom.templatesModal.classList.remove('hidden');
  }

  function closeTemplatesModal() {
    if (dom.templatesModal) dom.templatesModal.classList.add('hidden');
  }

  function populateTemplateFormSelects() {
    var ns = global[NAMESPACE_KEY] || {};
    var doc = global.document;

    if (dom.tplFormModule && ns.ModuleManager) {
      clearElement(dom.tplFormModule);
      var optNone = doc.createElement('option');
      optNone.value = '';
      optNone.textContent = 'Sin módulo (General)';
      dom.tplFormModule.appendChild(optNone);

      var mods = ns.ModuleManager.getAll();
      for (var i = 0; i < mods.length; i++) {
        var opt = doc.createElement('option');
        opt.value = mods[i].id;
        opt.textContent = mods[i].nombre;
        dom.tplFormModule.appendChild(opt);
      }
    }

    if (dom.tplFormCategory && ns.Categories) {
      clearElement(dom.tplFormCategory);
      var cats = ns.Categories.getAll();
      for (var j = 0; j < cats.length; j++) {
        var cOpt = doc.createElement('option');
        cOpt.value = cats[j].id;
        cOpt.textContent = cats[j].nombre;
        dom.tplFormCategory.appendChild(cOpt);
      }
    }
  }

  /* [05.2_RENDER_FILTROS_Y_LISTADO_PLANTILLAS] */
  function renderTemplateFilters() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.templatesFilterPills || !ns.ModuleManager) return;

    clearElement(dom.templatesFilterPills);
    var doc = global.document;

    var pills = [{ id: 'all', label: 'Todas' }];
    var activeMods = ns.ModuleManager.getActiveModules();
    for (var i = 0; i < activeMods.length; i++) {
      pills.push({ id: activeMods[i].id, label: activeMods[i].nombre });
    }

    for (var p = 0; p < pills.length; p++) {
      (function (pill) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'filter-pill' + (activeTemplateFilter === pill.id ? ' is-active' : '');
        btn.textContent = pill.label;
        btn.addEventListener('click', function () {
          activeTemplateFilter = pill.id;
          renderTemplateFilters();
          renderTemplatesList();
        });
        dom.templatesFilterPills.appendChild(btn);
      })(pills[p]);
    }
  }

  function renderTemplatesList() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.templatesList || !ns.TemplateManager) return;

    clearElement(dom.templatesList);
    var doc = global.document;

    // Ocultar plantillas de módulos desactivados
    var activeModIds = Object.create(null);
    if (ns.ModuleManager) {
      var actives = ns.ModuleManager.getActiveModules();
      for (var a = 0; a < actives.length; a++) {
        activeModIds[actives[a].id] = actives[a];
      }
    }

    var allTpls = ns.TemplateManager.getAll().filter(function (t) {
      if (t.moduloId && !activeModIds[t.moduloId]) return false;
      if (activeTemplateFilter !== 'all' && t.moduloId !== activeTemplateFilter) return false;
      return true;
    });

    if (allTpls.length === 0) {
      var empty = doc.createElement('p');
      empty.className = 'manager-card-desc';
      empty.textContent = 'No hay plantillas disponibles en este filtro.';
      dom.templatesList.appendChild(empty);
      return;
    }

    for (var i = 0; i < allTpls.length; i++) {
      (function (tpl) {
        var card = doc.createElement('div');
        card.className = 'manager-card';

        var main = doc.createElement('div');
        main.className = 'manager-card-main';

        var header = doc.createElement('div');
        header.className = 'manager-card-header';

        var dot = doc.createElement('span');
        dot.className = 'cat-dot';
        dot.style.backgroundColor = tpl.color;
        header.appendChild(dot);

        var title = doc.createElement('span');
        title.className = 'manager-card-title';
        title.textContent = tpl.nombre;
        header.appendChild(title);

        if (tpl.moduloId && activeModIds[tpl.moduloId]) {
          var modBadge = doc.createElement('span');
          modBadge.className = 'badge badge-accent';
          modBadge.textContent = activeModIds[tpl.moduloId].nombre;
          header.appendChild(modBadge);
        }

        var modeBadge = doc.createElement('span');
        modeBadge.className = 'badge mono';
        modeBadge.textContent = tpl.tipoEditor + (tpl.lenguaje ? ':' + tpl.lenguaje : '');
        header.appendChild(modeBadge);

        main.appendChild(header);

        var desc = doc.createElement('p');
        desc.className = 'manager-card-desc';
        desc.textContent = tpl.descripcion || ('Apartados: ' + tpl.apartados.join(', '));
        main.appendChild(desc);

        var actions = doc.createElement('div');
        actions.className = 'manager-card-actions';

        var useBtn = doc.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'btn btn-primary btn-sm';
        useBtn.textContent = 'Usar plantilla';
        useBtn.addEventListener('click', function () {
          useTemplateToCreateNote(tpl.id);
        });
        actions.appendChild(useBtn);

        var editBtn = doc.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-secondary btn-sm';
        editBtn.textContent = 'Editar';
        editBtn.addEventListener('click', function () {
          openTemplateForm(tpl);
        });
        actions.appendChild(editBtn);

        var dupBtn = doc.createElement('button');
        dupBtn.type = 'button';
        dupBtn.className = 'btn btn-ghost btn-sm';
        dupBtn.textContent = 'Duplicar';
        dupBtn.addEventListener('click', function () {
          ns.TemplateManager.duplicate(tpl.id);
          renderTemplatesList();
        });
        actions.appendChild(dupBtn);

        var delBtn = doc.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger-ghost btn-sm';
        delBtn.textContent = 'Eliminar';
        delBtn.addEventListener('click', function () {
          ns.TemplateManager.remove(tpl.id);
          renderTemplatesList();
        });
        actions.appendChild(delBtn);

        card.appendChild(main);
        card.appendChild(actions);
        dom.templatesList.appendChild(card);
      })(allTpls[i]);
    }
  }

  /* [05.3_FORMULARIO_CRUD_Y_CREACION_DE_NOTA] */
  function openTemplateForm(tplToEdit) {
    if (!dom.tplForm) return;
    populateTemplateFormSelects();
    var isEdit = Boolean(tplToEdit);

    dom.tplFormId.value = isEdit ? tplToEdit.id : '';
    dom.tplFormName.value = isEdit ? tplToEdit.nombre : '';
    dom.tplFormTitle.value = isEdit ? tplToEdit.tituloPredeterminado : '';
    dom.tplFormDesc.value = isEdit ? tplToEdit.descripcion : '';
    dom.tplFormModule.value = isEdit && tplToEdit.moduloId ? tplToEdit.moduloId : '';
    dom.tplFormCategory.value = isEdit && tplToEdit.categoriaId ? tplToEdit.categoriaId : 'cat-general';
    dom.tplFormEditor.value = isEdit ? tplToEdit.tipoEditor : 'texto';
    dom.tplFormLang.value = isEdit ? tplToEdit.lenguaje : '';
    dom.tplFormColor.value = isEdit ? tplToEdit.color : '#0ea5e9';
    dom.tplFormSections.value = isEdit ? (tplToEdit.apartados || []).join('\n') : '';
    dom.tplFormInitial.value = isEdit ? (tplToEdit.textoInicial || '') : '';

    if (dom.tplFormError) {
      dom.tplFormError.textContent = '';
      dom.tplFormError.classList.add('hidden');
    }

    dom.tplForm.classList.remove('hidden');
    dom.tplFormName.focus();
  }

  function useTemplateToCreateNote(templateId) {
    var ns = global[NAMESPACE_KEY] || {};
    if (!ns.TemplateManager || !ns.Notes) return;

    var payload = ns.TemplateManager.buildNotePayload(templateId);
    if (!payload) return;

    var res = ns.Notes.create(payload);
    if (res.ok && res.note) {
      closeTemplatesModal();
      if (callbacks.onNoteCreatedFromTemplate) {
        callbacks.onNoteCreatedFromTemplate(res.note);
      }
    }
  }

  /* ==========================================================================
   * [05B_MODAL_CONFIGURACION_Y_DIAGNOSTICO]
   * ========================================================================== */

  function populateThemeOptions() {
    var ns = global[NAMESPACE_KEY] || {};
    var doc = global.document;
    if (!ns.Settings) return;

    var allThemes = ns.Settings.getAvailableThemes();
    var current = ns.Settings.getTheme();

    if (dom.cfgThemeSelect) {
      clearElement(dom.cfgThemeSelect);
      for (var i = 0; i < allThemes.length; i++) {
        var opt = doc.createElement('option');
        opt.value = allThemes[i].id;
        opt.textContent = allThemes[i].label;
        dom.cfgThemeSelect.appendChild(opt);
      }
      dom.cfgThemeSelect.value = current;
    }

    if (dom.cfgCustomThemesList) {
      clearElement(dom.cfgCustomThemesList);
      var imported = allThemes.filter(function (t) { return t.source === 'importado'; });
      for (var j = 0; j < imported.length; j++) {
        (function (t) {
          var row = doc.createElement('div');
          row.className = 'diag-result-item';
          var span = doc.createElement('span');
          span.textContent = 'Tema CSS importado: ' + t.label;
          var delBtn = doc.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn-danger-ghost btn-sm';
          delBtn.textContent = 'Quitar';
          delBtn.addEventListener('click', function () {
            ns.Settings.removeCustomTheme(t.id);
            populateThemeOptions();
          });
          row.appendChild(span);
          row.appendChild(delBtn);
          dom.cfgCustomThemesList.appendChild(row);
        })(imported[j]);
      }
    }
  }

  /* [05B.1_ABRIR_Y_RENDER_CONFIGURACION] */
  function openSettingsModal() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.settingsModal) return;

    if (ns.Settings) {
      populateThemeOptions();
      var cfg = ns.Settings.getAll();
      if (dom.cfgFontSizeInput) dom.cfgFontSizeInput.value = String(cfg.editorFontSize);
      if (dom.cfgFontSizeVal) dom.cfgFontSizeVal.textContent = String(cfg.editorFontSize);
      if (dom.cfgAutosaveSelect) dom.cfgAutosaveSelect.value = String(cfg.autosaveIntervalMs);
    }

    if (dom.cfgFolderStatus && ns.Storage) {
      dom.cfgFolderStatus.textContent = ns.Storage.isConnected()
        ? ('Conectada: ' + ns.Storage.getFolderName())
        : 'Sin carpeta conectada (respaldo en navegador)';
    }

    if (dom.cfgVersionInfo && ns.Migrations) {
      var ver = ns.Migrations.getVersionInfo();
      dom.cfgVersionInfo.textContent =
        'App v' + ver.appVersion + ' · Nota v' + ver.noteSchemaVersion + ' · Módulo v' + ver.moduleSchemaVersion;
    }

    renderConflictsList();
    clearElement(dom.cfgDiagResults);
    dom.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    if (dom.settingsModal) dom.settingsModal.classList.add('hidden');
  }

  function renderConflictsList() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.cfgConflictsList) return;
    clearElement(dom.cfgConflictsList);

    var doc = global.document;
    var conflicts = ns.Storage && typeof ns.Storage.getConflicts === 'function'
      ? ns.Storage.getConflicts()
      : [];

    if (conflicts.length === 0) {
      var empty = doc.createElement('p');
      empty.className = 'manager-card-desc';
      empty.textContent = 'No se han detectado conflictos de sincronización en esta sesión.';
      dom.cfgConflictsList.appendChild(empty);
      return;
    }

    for (var i = 0; i < conflicts.length; i++) {
      var item = doc.createElement('div');
      item.className = 'diag-result-item';
      var left = doc.createElement('span');
      left.textContent = (conflicts[i].titulo || 'Nota') + ' → ' + conflicts[i].conflictFilename;
      var badge = doc.createElement('span');
      badge.className = 'badge badge-warn';
      badge.textContent = 'Conflicto';
      item.appendChild(left);
      item.appendChild(badge);
      dom.cfgConflictsList.appendChild(item);
    }
  }

  /* [05B.2_RENDER_AUTODIAGNOSTICO] */
  function runAndRenderDiagnostics() {
    var ns = global[NAMESPACE_KEY] || {};
    if (!dom.cfgDiagResults || !ns.Diagnostics) return;

    clearElement(dom.cfgDiagResults);
    var doc = global.document;
    var report = ns.Diagnostics.runAll();

    for (var i = 0; i < report.results.length; i++) {
      var r = report.results[i];
      var row = doc.createElement('div');
      row.className = 'diag-result-item';

      var infoWrap = doc.createElement('div');
      var title = doc.createElement('strong');
      title.textContent = r.name;
      var detail = doc.createElement('p');
      detail.className = 'manager-card-desc';
      detail.textContent = r.detail;
      infoWrap.appendChild(title);
      infoWrap.appendChild(detail);

      var badge = doc.createElement('span');
      badge.className = 'badge ' + (r.ok ? 'badge-ok' : 'badge-danger');
      badge.textContent = r.ok ? 'PASS' : 'FAIL';

      row.appendChild(infoWrap);
      row.appendChild(badge);
      dom.cfgDiagResults.appendChild(row);
    }
  }

  /* ==========================================================================
   * [06_ENLACE_DE_EVENTOS_E_INIT]
   * ========================================================================== */

  /* [06.1_BIND_EVENTS] */
  function bindEvents() {
    var ns = global[NAMESPACE_KEY] || {};

    // Exportaciones
    if (dom.exportCloseBtn) dom.exportCloseBtn.addEventListener('click', closeExportModal);
    if (dom.exportDoneBtn) dom.exportDoneBtn.addEventListener('click', closeExportModal);
    if (dom.exportModal) {
      dom.exportModal.addEventListener('click', function (evt) {
        if (evt.target === dom.exportModal) closeExportModal();
      });
    }

    if (dom.btnDoExportTxt) {
      dom.btnDoExportTxt.addEventListener('click', function () {
        var note = callbacks.getSelectedNote ? callbacks.getSelectedNote() : null;
        if (!note || !ns.Exporters) return;
        ns.Exporters.exportTXT(note, { includeMetadata: dom.exportTxtMeta ? dom.exportTxtMeta.checked : true });
        closeExportModal();
      });
    }

    if (dom.btnDoExportMd) {
      dom.btnDoExportMd.addEventListener('click', function () {
        var note = callbacks.getSelectedNote ? callbacks.getSelectedNote() : null;
        if (!note || !ns.Exporters) return;
        ns.Exporters.exportMarkdown(note, { includeMetadata: dom.exportMdMeta ? dom.exportMdMeta.checked : true });
        closeExportModal();
      });
    }

    if (dom.btnDoExportPdf) {
      dom.btnDoExportPdf.addEventListener('click', function () {
        var note = callbacks.getSelectedNote ? callbacks.getSelectedNote() : null;
        if (!note || !ns.Exporters) return;
        closeExportModal();
        ns.Exporters.exportPDF(note, {
          includeLineNumbers: dom.exportPdfLines ? dom.exportPdfLines.checked : false,
          includeSyntaxColors: dom.exportPdfColors ? dom.exportPdfColors.checked : true
        });
      });
    }

    // Gestor de Módulos
    if (dom.modulesCloseBtn) dom.modulesCloseBtn.addEventListener('click', closeModulesModal);
    if (dom.modulesDoneBtn) dom.modulesDoneBtn.addEventListener('click', closeModulesModal);
    if (dom.modulesModal) {
      dom.modulesModal.addEventListener('click', function (evt) {
        if (evt.target === dom.modulesModal) closeModulesModal();
      });
    }

    if (dom.btnToggleNewModForm && dom.customModForm) {
      dom.btnToggleNewModForm.addEventListener('click', function () {
        dom.customModForm.classList.toggle('hidden');
        if (!dom.customModForm.classList.contains('hidden') && dom.modFormName) {
          dom.modFormName.focus();
        }
      });
    }

    if (dom.btnCancelNewMod && dom.customModForm) {
      dom.btnCancelNewMod.addEventListener('click', function () {
        dom.customModForm.classList.add('hidden');
      });
    }

    if (dom.customModForm) {
      dom.customModForm.addEventListener('submit', function (evt) {
        evt.preventDefault();
        if (!ns.ModuleManager) return;
        var res = ns.ModuleManager.createCustomModule({
          nombre: dom.modFormName.value,
          color: dom.modFormColor.value,
          version: dom.modFormVersion.value,
          descripcion: dom.modFormDesc.value,
          cssOpcional: dom.modFormCss.value
        });

        if (!res.ok) {
          if (dom.modFormError) {
            dom.modFormError.textContent = res.error || 'No se pudo crear el módulo.';
            dom.modFormError.classList.remove('hidden');
          }
          return;
        }
        dom.customModForm.reset();
        dom.customModForm.classList.add('hidden');
        if (dom.modFormError) dom.modFormError.classList.add('hidden');
        renderModulesList();
      });
    }

    if (dom.btnImportModJson && dom.modImportInput) {
      dom.btnImportModJson.addEventListener('click', function () {
        dom.modImportInput.value = '';
        dom.modImportInput.click();
      });
      dom.modImportInput.addEventListener('change', function (evt) {
        var file = evt.target.files && evt.target.files[0];
        if (!file || !ns.ModuleManager) return;
        var reader = new FileReader();
        reader.onload = function (e) {
          var res = ns.ModuleManager.importModuleJSON(String(e.target.result || ''));
          if (!res.ok && callbacks.openAlertModal) {
            callbacks.openAlertModal('Error al importar módulo', [res.error || 'JSON inválido.']);
          }
          renderModulesList();
        };
        reader.readAsText(file);
      });
    }

    // Gestor de Plantillas
    if (dom.templatesCloseBtn) dom.templatesCloseBtn.addEventListener('click', closeTemplatesModal);
    if (dom.templatesDoneBtn) dom.templatesDoneBtn.addEventListener('click', closeTemplatesModal);
    if (dom.templatesModal) {
      dom.templatesModal.addEventListener('click', function (evt) {
        if (evt.target === dom.templatesModal) closeTemplatesModal();
      });
    }

    if (dom.btnNewTplForm) {
      dom.btnNewTplForm.addEventListener('click', function () {
        openTemplateForm(null);
      });
    }

    if (dom.btnCancelTplForm && dom.tplForm) {
      dom.btnCancelTplForm.addEventListener('click', function () {
        dom.tplForm.classList.add('hidden');
      });
    }

    if (dom.tplForm) {
      dom.tplForm.addEventListener('submit', function (evt) {
        evt.preventDefault();
        if (!ns.TemplateManager) return;
        var payload = {
          nombre: dom.tplFormName.value,
          tituloPredeterminado: dom.tplFormTitle.value,
          descripcion: dom.tplFormDesc.value,
          moduloId: dom.tplFormModule.value || null,
          categoriaId: dom.tplFormCategory.value || 'cat-general',
          tipoEditor: dom.tplFormEditor.value || 'texto',
          lenguaje: dom.tplFormLang.value || '',
          color: dom.tplFormColor.value || '#0ea5e9',
          apartados: dom.tplFormSections.value || '',
          textoInicial: dom.tplFormInitial.value || ''
        };

        var editId = dom.tplFormId.value;
        var res = editId
          ? ns.TemplateManager.update(editId, payload)
          : ns.TemplateManager.create(payload);

        if (!res.ok) {
          if (dom.tplFormError) {
            dom.tplFormError.textContent = res.error || 'No se pudo guardar la plantilla.';
            dom.tplFormError.classList.remove('hidden');
          }
          return;
        }
        dom.tplForm.classList.add('hidden');
        renderTemplatesList();
      });
    }

    // Configuración y Diagnóstico
    if (dom.settingsCloseBtn) dom.settingsCloseBtn.addEventListener('click', closeSettingsModal);
    if (dom.settingsDoneBtn) dom.settingsDoneBtn.addEventListener('click', closeSettingsModal);
    if (dom.settingsModal) {
      dom.settingsModal.addEventListener('click', function (evt) {
        if (evt.target === dom.settingsModal) closeSettingsModal();
      });
    }

    if (dom.cfgThemeSelect && ns.Settings) {
      dom.cfgThemeSelect.addEventListener('change', function (evt) {
        ns.Settings.updateSettings({ theme: evt.target.value });
      });
    }

    if (dom.cfgBtnImportTheme && dom.cfgThemeFileInput && ns.Settings) {
      dom.cfgBtnImportTheme.addEventListener('click', function () {
        dom.cfgThemeFileInput.value = '';
        dom.cfgThemeFileInput.click();
      });
      dom.cfgThemeFileInput.addEventListener('change', function (evt) {
        var file = evt.target.files && evt.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (e) {
          var res = ns.Settings.importCustomThemeCSS(file.name, String(e.target.result || ''));
          if (!res.ok && callbacks.openAlertModal) {
            callbacks.openAlertModal('Error al importar tema CSS', [res.error || 'Archivo CSS inválido.']);
          }
          populateThemeOptions();
        };
        reader.readAsText(file);
      });
    }

    if (dom.cfgFontSizeInput && ns.Settings) {
      dom.cfgFontSizeInput.addEventListener('input', function (evt) {
        var val = Number(evt.target.value);
        if (dom.cfgFontSizeVal) dom.cfgFontSizeVal.textContent = String(val);
        ns.Settings.updateSettings({ editorFontSize: val });
      });
    }

    if (dom.cfgAutosaveSelect && ns.Settings) {
      dom.cfgAutosaveSelect.addEventListener('change', function (evt) {
        ns.Settings.updateSettings({ autosaveIntervalMs: Number(evt.target.value) });
      });
    }

    if (dom.cfgBtnConnect) {
      dom.cfgBtnConnect.addEventListener('click', function () {
        closeSettingsModal();
        if (callbacks.onConnectFolder) callbacks.onConnectFolder();
      });
    }

    if (dom.cfgBtnExportBackup) {
      dom.cfgBtnExportBackup.addEventListener('click', function () {
        closeSettingsModal();
        if (callbacks.onExportBackup) callbacks.onExportBackup();
      });
    }

    if (dom.cfgBtnImportBackup) {
      dom.cfgBtnImportBackup.addEventListener('click', function () {
        closeSettingsModal();
        if (callbacks.onImportBackupClick) callbacks.onImportBackupClick();
      });
    }

    if (dom.cfgBtnRunDiag) {
      dom.cfgBtnRunDiag.addEventListener('click', runAndRenderDiagnostics);
    }

    global.document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape') {
        closeExportModal();
        closeModulesModal();
        closeTemplatesModal();
        closeSettingsModal();
      }
    });
  }

  /* [06.2_INIT] */
  function init(opts) {
    callbacks = Object.assign(callbacks, opts || {});
    cacheDOM();
    bindEvents();
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      init: init,
      openExportModal: openExportModal,
      openModulesModal: openModulesModal,
      openTemplatesModal: openTemplatesModal,
      openSettingsModal: openSettingsModal
    });
  } catch (initError) {
    console.error('[MisNotas.ManagersUI] Error al registrar ManagersUI:', initError);
  }
})(window);

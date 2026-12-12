/**
 * ============================================================================
 * [00_CONTEXTO]
 * Módulo: js/settings.js
 * Descripción: Gestión de configuración de usuario (tema visual, temas CSS
 *              externos e importados, tamaño de fuente e intervalo de
 *              autoguardado) con persistencia segura en localStorage.
 * Responsabilidades:
 *   - Soportar temas integrados (`light`, `dark`), temas externos en
 *     `css/themes/*.css` (`nord`, `sepia`) y temas `.css` importados por el
 *     usuario sin editar jamás `css/themes.css`.
 *   - Sanitizar e inyectar temas `.css` importados en etiquetas `<style>` aisladas.
 *   - Aplicar `data-theme` y `--editor-font-size` sobre `document.documentElement`.
 *   - Emitir eventos de actualización en `window.MisNotas.Events`.
 * Dependencias internas:
 *   - window.MisNotas.Events
 *   - window.MisNotas.Validation
 * Namespace destino: window.MisNotas.Settings
 * ============================================================================
 */
(function (global) {
  'use strict';

  /* ==========================================================================
   * [01_SETUP_Y_VARS]
   * ========================================================================== */
  var NAMESPACE_KEY = 'MisNotas';
  var MODULE_NAME = 'Settings';
  var STORAGE_KEY = 'mis_notas_v2_settings';
  var CUSTOM_THEMES_STORAGE_KEY = 'mis_notas_v2_custom_themes';

  var BUILTIN_THEMES = Object.freeze([
    { id: 'light', label: 'Tema Claro', baseMode: 'light', source: 'integrado' },
    { id: 'dark', label: 'Tema Oscuro', baseMode: 'dark', source: 'integrado' },
    { id: 'nord', label: 'Nord Oscuro (css/themes/nord.css)', baseMode: 'dark', source: 'archivo' },
    { id: 'sepia', label: 'Sepia Lectura (css/themes/sepia.css)', baseMode: 'light', source: 'archivo' }
  ]);

  var DEFAULT_SETTINGS = Object.freeze({
    theme: 'light',
    editorFontSize: 14,
    autosaveIntervalMs: 800
  });

  /** @type {{ theme: string, editorFontSize: number, autosaveIntervalMs: number }} */
  var currentSettings = {
    theme: DEFAULT_SETTINGS.theme,
    editorFontSize: DEFAULT_SETTINGS.editorFontSize,
    autosaveIntervalMs: DEFAULT_SETTINGS.autosaveIntervalMs
  };

  /** @type {Array<{ id: string, label: string, baseMode: string, css: string, source: string }>} */
  var customThemes = [];

  /* ==========================================================================
   * [02_PERSISTENCIA_Y_TEMAS_EXTERNOS]
   * ========================================================================== */

  /* [02.1_LEER_Y_GUARDAR_LOCALSTORAGE] */
  function readFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;

    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = validation ? validation.safeJSONParse(raw, null) : JSON.parse(raw);
      if (!parsed) return null;
      if (validation && !validation.validateSettingsSchema(parsed).valid) {
        return null;
      }
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function writeToStorage(settingsObj) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(settingsObj));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function loadCustomThemesFromStorage() {
    var ns = global[NAMESPACE_KEY] || {};
    var validation = ns.Validation;
    try {
      var raw = global.localStorage.getItem(CUSTOM_THEMES_STORAGE_KEY);
      if (!raw) return [];
      var parsed = validation ? validation.safeJSONParse(raw, []) : JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return [];
    }
  }

  function saveCustomThemesToStorage() {
    try {
      global.localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(customThemes));
    } catch (_err) {
      // Fallback silencioso
    }
  }

  /* [02.2_SANITIZAR_E_INYECTAR_TEMA_CSS] */
  function sanitizeThemeCSS(rawCss) {
    if (typeof rawCss !== 'string' || !rawCss.trim()) return '';
    return rawCss
      .replace(/<\/style/gi, '')
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/url\s*\(\s*['"]?\s*(https?:|javascript:|data:)/gi, 'url(blocked:')
      .replace(/expression\s*\(/gi, 'blocked(')
      .slice(0, 40000);
  }

  function injectCustomThemeStyle(themeObj) {
    if (!global.document || !global.document.head || !themeObj || !themeObj.id) return;
    removeCustomThemeStyle(themeObj.id);
    var styleEl = global.document.createElement('style');
    styleEl.setAttribute('data-custom-theme-css', themeObj.id);
    styleEl.textContent = themeObj.css;
    global.document.head.appendChild(styleEl);
  }

  function removeCustomThemeStyle(themeId) {
    if (!global.document) return;
    var existing = global.document.querySelector('style[data-custom-theme-css="' + themeId + '"]');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function getAvailableThemes() {
    var list = BUILTIN_THEMES.map(function (t) {
      return Object.assign({}, t);
    });
    for (var i = 0; i < customThemes.length; i++) {
      list.push({
        id: customThemes[i].id,
        label: customThemes[i].label,
        baseMode: customThemes[i].baseMode,
        source: 'importado'
      });
    }
    return list;
  }

  function getThemeInfo(themeId) {
    var all = getAvailableThemes();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === themeId) return all[i];
    }
    return BUILTIN_THEMES[0];
  }

  function getThemeBaseMode(themeId) {
    var info = getThemeInfo(themeId || currentSettings.theme);
    return info.baseMode === 'dark' ? 'dark' : 'light';
  }

  /* [02.3_IMPORTAR_Y_ELIMINAR_TEMA_CSS] */
  function importCustomThemeCSS(filename, rawCss) {
    var safeCss = sanitizeThemeCSS(rawCss);
    if (!safeCss) {
      return { ok: false, error: 'El archivo .css está vacío o no contiene estilos válidos.' };
    }

    var baseName = String(filename || 'tema_personalizado')
      .replace(/\.css$/i, '')
      .trim();

    var slug = baseName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || ('custom-' + Date.now().toString(36));

    // Detectar si el archivo ya declara [data-theme="..."]
    var dataThemeMatch = safeCss.match(/\[data-theme\s*=\s*["']([a-z0-9_-]+)["']\]/i);
    var themeId = dataThemeMatch ? dataThemeMatch[1].toLowerCase() : ('custom-' + slug);
    if (themeId === 'light' || themeId === 'dark') {
      themeId = 'custom-' + slug;
    }

    var finalCss = safeCss;
    if (!dataThemeMatch) {
      // Si el usuario escribió :root { --bg-app: ... }, reescribir :root al selector del tema
      if (/:root\b/.test(finalCss)) {
        finalCss = finalCss.replace(/:root\b/g, '[data-theme="' + themeId + '"]');
      } else {
        finalCss = '[data-theme="' + themeId + '"] {\n' + finalCss + '\n}';
      }
    }

    var isDark = /color-scheme\s*:\s*dark/i.test(finalCss);
    var themeRecord = {
      id: themeId,
      label: baseName + ' (importado .css)',
      baseMode: isDark ? 'dark' : 'light',
      css: finalCss,
      source: 'importado'
    };

    var existingIdx = -1;
    for (var i = 0; i < customThemes.length; i++) {
      if (customThemes[i].id === themeId) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx !== -1) {
      customThemes[existingIdx] = themeRecord;
    } else {
      customThemes.push(themeRecord);
    }

    injectCustomThemeStyle(themeRecord);
    saveCustomThemesToStorage();
    setTheme(themeId);

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('settings:themes-changed', { themes: getAvailableThemes() });
    }
    return { ok: true, theme: themeRecord };
  }

  function removeCustomTheme(themeId) {
    var idx = -1;
    for (var i = 0; i < customThemes.length; i++) {
      if (customThemes[i].id === themeId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;

    customThemes.splice(idx, 1);
    removeCustomThemeStyle(themeId);
    saveCustomThemesToStorage();

    if (currentSettings.theme === themeId) {
      setTheme('light');
    }

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('settings:themes-changed', { themes: getAvailableThemes() });
    }
    return true;
  }

  /* ==========================================================================
   * [03_GESTION_DE_TEMA_FUENTE_Y_AUTOGUARDADO]
   * ========================================================================== */

  /* [03.1_DETECTAR_TEMA_SISTEMA] */
  function detectPreferredTheme() {
    try {
      if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch (_err) {
      // Fallback silencioso a tema claro
    }
    return DEFAULT_SETTINGS.theme;
  }

  /* [03.2_APLICAR_TEMA_Y_FUENTE_DOM] */
  function applyThemeToDOM(themeId) {
    var info = getThemeInfo(themeId);
    if (global.document && global.document.documentElement) {
      global.document.documentElement.setAttribute('data-theme', info.id);
    }
    return info.id;
  }

  function applyFontSizeToDOM(fontSize) {
    var num = Number(fontSize);
    var safeSize = isFinite(num) && num >= 11 && num <= 24 ? num : DEFAULT_SETTINGS.editorFontSize;
    if (global.document && global.document.documentElement) {
      global.document.documentElement.style.setProperty('--editor-font-size', safeSize + 'px');
    }
    return safeSize;
  }

  function clampAutosaveMs(ms) {
    var num = Number(ms);
    return isFinite(num) && num >= 300 && num <= 10000 ? Math.round(num) : DEFAULT_SETTINGS.autosaveIntervalMs;
  }

  /* [03.3_SET_TOGGLE_Y_UPDATE] */
  function setTheme(themeId) {
    currentSettings.theme = applyThemeToDOM(themeId);
    writeToStorage(currentSettings);

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('settings:theme-changed', {
        theme: currentSettings.theme,
        baseMode: getThemeBaseMode(currentSettings.theme)
      });
      ns.Events.emit('settings:updated', getAll());
    }
    return currentSettings.theme;
  }

  function toggleTheme() {
    var currentBase = getThemeBaseMode(currentSettings.theme);
    return setTheme(currentBase === 'dark' ? 'light' : 'dark');
  }

  function updateSettings(patch) {
    var input = patch && typeof patch === 'object' ? patch : {};
    var themeChanged = false;

    if (typeof input.theme === 'string' && input.theme.trim()) {
      var applied = applyThemeToDOM(input.theme.trim());
      if (applied !== currentSettings.theme) {
        themeChanged = true;
      }
      currentSettings.theme = applied;
    }
    if (input.editorFontSize !== undefined) {
      currentSettings.editorFontSize = applyFontSizeToDOM(input.editorFontSize);
    }
    if (input.autosaveIntervalMs !== undefined) {
      currentSettings.autosaveIntervalMs = clampAutosaveMs(input.autosaveIntervalMs);
    }

    writeToStorage(currentSettings);
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      if (themeChanged) {
        ns.Events.emit('settings:theme-changed', {
          theme: currentSettings.theme,
          baseMode: getThemeBaseMode(currentSettings.theme)
        });
      }
      ns.Events.emit('settings:updated', getAll());
    }
    return getAll();
  }

  function getTheme() {
    return currentSettings.theme;
  }

  function getAll() {
    return Object.freeze({
      theme: currentSettings.theme,
      baseMode: getThemeBaseMode(currentSettings.theme),
      editorFontSize: currentSettings.editorFontSize,
      autosaveIntervalMs: currentSettings.autosaveIntervalMs
    });
  }

  /* ==========================================================================
   * [04_INICIALIZACION_Y_HYDRATE]
   * ========================================================================== */

  /* [04.1_INIT] */
  function init() {
    customThemes = loadCustomThemesFromStorage();
    for (var i = 0; i < customThemes.length; i++) {
      injectCustomThemeStyle(customThemes[i]);
    }

    var stored = readFromStorage();
    var initialTheme = stored && stored.theme ? stored.theme : detectPreferredTheme();
    currentSettings.theme = applyThemeToDOM(initialTheme);
    currentSettings.editorFontSize = applyFontSizeToDOM(stored && stored.editorFontSize !== undefined ? stored.editorFontSize : DEFAULT_SETTINGS.editorFontSize);
    currentSettings.autosaveIntervalMs = clampAutosaveMs(stored && stored.autosaveIntervalMs !== undefined ? stored.autosaveIntervalMs : DEFAULT_SETTINGS.autosaveIntervalMs);

    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('settings:initialized', getAll());
    }
    return currentSettings.theme;
  }

  /* [04.2_HYDRATE] */
  function hydrate(externalSettings) {
    if (!externalSettings || typeof externalSettings !== 'object') {
      return currentSettings.theme;
    }
    if (typeof externalSettings.theme === 'string' && externalSettings.theme.trim()) {
      currentSettings.theme = applyThemeToDOM(externalSettings.theme.trim());
    }
    if (externalSettings.editorFontSize !== undefined) {
      currentSettings.editorFontSize = applyFontSizeToDOM(externalSettings.editorFontSize);
    }
    if (externalSettings.autosaveIntervalMs !== undefined) {
      currentSettings.autosaveIntervalMs = clampAutosaveMs(externalSettings.autosaveIntervalMs);
    }
    writeToStorage(currentSettings);
    var ns = global[NAMESPACE_KEY] || {};
    if (ns.Events) {
      ns.Events.emit('settings:hydrated', getAll());
    }
    return currentSettings.theme;
  }

  /* ==========================================================================
   * [99_MAIN_Y_AUDITORIA]
   * ========================================================================== */
  try {
    global[NAMESPACE_KEY] = global[NAMESPACE_KEY] || {};
    global[NAMESPACE_KEY][MODULE_NAME] = Object.freeze({
      init: init,
      hydrate: hydrate,
      getTheme: getTheme,
      getThemeInfo: getThemeInfo,
      getThemeBaseMode: getThemeBaseMode,
      getAvailableThemes: getAvailableThemes,
      importCustomThemeCSS: importCustomThemeCSS,
      removeCustomTheme: removeCustomTheme,
      setTheme: setTheme,
      toggleTheme: toggleTheme,
      updateSettings: updateSettings,
      getAll: getAll
    });
  } catch (initError) {
    console.error('[MisNotas.Settings] Error al inicializar el módulo de configuración:', initError);
  }
})(window);

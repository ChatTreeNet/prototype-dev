(function () {
  'use strict';

  var config = window.PROTO_DEV_CONFIG;
  if (!config || !Array.isArray(config.pages) || config.pages.length === 0) {
    document.addEventListener('DOMContentLoaded', function () {
      var banner = document.getElementById('configMissingBanner');
      var grid = document.getElementById('devGrid');
      if (banner) banner.classList.remove('hidden');
      if (grid) grid.classList.add('hidden');
    });
    return;
  }

  var theme = config.theme || {};
  document.documentElement.style.setProperty('--dev-primary', theme.primary || '#6366f1');
  document.documentElement.style.setProperty('--dev-secondary', theme.secondary || '#8b5cf6');
  document.documentElement.style.setProperty('--dev-accent', theme.accent || '#f59e0b');
  document.title = (config.name || 'Prototype') + ' - Developer Preview';

  var ICON_GLYPHS = {
    'fa-desktop': '🖥', 'fa-laptop': '💻', 'fa-window-maximize': '🗔', 'fa-tablet-alt': '📱',
    'fa-mobile-alt': '📱', 'fa-home': '⌂', 'fa-columns': '▥', 'fa-table': '▦',
    'fa-user-cog': '⚙', 'fa-drafting-compass': '📐', 'fa-layer-group': '◫',
    'fa-file-alt': '📄', 'fa-file-lines': '📄', 'fa-sitemap': '⑂'
  };

  function iconGlyph(cls, fallback) {
    var s = String(cls || '');
    var keys = Object.keys(ICON_GLYPHS);
    for (var i = 0; i < keys.length; i++) {
      if (s.indexOf(keys[i]) >= 0) return ICON_GLYPHS[keys[i]];
    }
    return fallback || '•';
  }

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var BUILTIN_DEVICES = {
    desktop: {
      id: 'desktop', name: 'MacBook Pro 14"', shortName: 'Mac', width: 1440, height: 900,
      compareWidth: 720, compareHeight: 450, icon: 'fas fa-laptop', ua: 'MacIntel', shell: 'macos',
      fullWidthInSingle: true, background: 'linear-gradient(145deg, #2c3e50 0%, #34495e 100%)',
      padding: '16px', comparePadding: '10px', borderRadius: '6px'
    },
    client: {
      id: 'client', name: 'Desktop Client', shortName: 'App', width: 1080, height: 720,
      compareWidth: 540, compareHeight: 360, icon: 'fas fa-window-maximize', ua: 'Electron', shell: 'window',
      background: 'linear-gradient(145deg, #1f2937 0%, #334155 100%)',
      padding: '16px', comparePadding: '10px', borderRadius: '12px'
    },
    tablet: {
      id: 'tablet', name: 'iPad Pro 11"', shortName: 'iPad', width: 768, height: 1024,
      compareWidth: 540, compareHeight: 720, icon: 'fas fa-tablet-alt', ua: 'iPad', shell: 'ipad',
      background: 'radial-gradient(circle at 70% 30%, #8EC5FC 0%, #E0C3FC 100%)',
      padding: '16px', comparePadding: '12px', borderRadius: '12px'
    },
    mobile: {
      id: 'mobile', name: 'iPhone 15 Pro', shortName: 'iPhone', width: 375, height: 812,
      compareWidth: 300, compareHeight: 600, icon: 'fas fa-mobile-alt', ua: 'iPhone', shell: 'ios',
      background: 'radial-gradient(circle at 30% 40%, #667eea 0%, #764ba2 100%)',
      padding: '20px', comparePadding: '14px', borderRadius: '20px'
    }
  };

  function parsePx(val, fallback) {
    if (typeof val === 'number' && !isNaN(val)) return val;
    if (typeof val === 'string') { var n = parseFloat(val); if (!isNaN(n)) return n; }
    return fallback;
  }

  function normalizeDevice(entry) {
    var raw = typeof entry === 'string'
      ? (BUILTIN_DEVICES[entry] || { id: entry })
      : Object.assign({}, (entry && entry.id && BUILTIN_DEVICES[entry.id]) ? BUILTIN_DEVICES[entry.id] : {}, entry || {});
    var w = parsePx(raw.width, 1280);
    var h = parsePx(raw.height, 800);
    var defaultScale = w >= 1200 ? 0.5 : (w >= 700 ? 0.65 : 0.8);
    var shell = raw.shell || (raw.id === 'mobile' ? 'ios' : (raw.id === 'tablet' ? 'ipad' : 'window'));
    return {
      id: raw.id,
      name: raw.name || raw.id,
      shortName: raw.shortName || raw.name || raw.id,
      width: w, height: h,
      compareWidth: parsePx(raw.compareWidth, Math.round(w * defaultScale)),
      compareHeight: parsePx(raw.compareHeight, Math.round(h * defaultScale)),
      icon: raw.icon || (shell === 'ios' ? 'fas fa-mobile-alt' : (shell === 'ipad' ? 'fas fa-tablet-alt' : 'fas fa-desktop')),
      ua: raw.ua || (shell === 'ios' ? 'iPhone' : (shell === 'ipad' ? 'iPad' : 'MacIntel')),
      shell: shell,
      fullWidthInSingle: Boolean(raw.fullWidthInSingle),
      background: raw.background || (shell === 'window'
        ? 'linear-gradient(145deg, #1f2937 0%, #334155 100%)'
        : 'linear-gradient(145deg, #2c3e50 0%, #34495e 100%)'),
      padding: raw.padding || '16px',
      comparePadding: raw.comparePadding || '10px',
      borderRadius: raw.borderRadius || (shell === 'ios' ? '20px' : (shell === 'window' || shell === 'ipad' ? '12px' : '6px'))
    };
  }

  var rawDevices = (Array.isArray(config.devices) && config.devices.length > 0) ? config.devices : ['desktop', 'tablet', 'mobile'];
  var devicesList = rawDevices.map(normalizeDevice);
  var devicesMap = {};
  devicesList.forEach(function (d) { devicesMap[d.id] = d; });

  function getDeviceById(id) { return devicesMap[id] || devicesList[0]; }

  var prdPage = (config.prd && typeof config.prd === 'object' && config.prd.file)
    ? { id: config.prd.id || 'prd', title: config.prd.title || '需求规格 (PRD)', file: config.prd.file, params: config.prd.params || {} }
    : null;

  var blueprintPage = (config.blueprint && typeof config.blueprint === 'object' && config.blueprint.file)
    ? { id: config.blueprint.id || 'flow', title: config.blueprint.title || '全景蓝图', file: config.blueprint.file, params: config.blueprint.params || {} }
    : null;

  var scenariosList = Array.isArray(config.scenarios) ? config.scenarios : [];
  var activeScenarioId = null;
  var currentZoom = 100;
  var currentMode = 'single';
  var notesVisible = false;
  var guideModalVisible = false;
  var activeGuideTab = 'cheatsheet';
  var scopeViewMode = 'badges';
  var scopeCounts = null;
  var marksDockState = { mode: 'show', activeIdx: -1, items: [] };
  var bridgeReady = { 1: false, 2: false };
  var pageSearchQuery = '';
  var collapsedGroups = {};
  var FLOAT_TOOLBAR_MINI_KEY = 'proto_dev_float_toolbar_mini';
  var floatToolbarMini = true;

  function isPrdActive() { return currentMode === 'prd' && Boolean(prdPage); }
  function isBlueprintActive() { return currentMode === 'blueprint' && Boolean(blueprintPage); }
  function isMetaModeActive() { return isPrdActive() || isBlueprintActive(); }
  function getActiveMetaPage() { return isPrdActive() ? prdPage : (isBlueprintActive() ? blueprintPage : null); }
  function getActiveMetaParams() { return isPrdActive() ? prdParams : (isBlueprintActive() ? blueprintParams : {}); }
  function getPageById(pageId) { return config.pages.find(function (p) { return p.id === pageId; }) || config.pages[0]; }
  function getPageByFile(filename) { return config.pages.find(function (p) { return p.file === filename; }) || null; }
  function getPageByPathname(pathname) {
    if (!pathname) return null;
    return [prdPage, blueprintPage].concat(config.pages).find(function (page) {
      if (!page || !page.file) return false;
      var url = new URL(page.file, window.location.href);
      return url.origin === window.location.origin && url.pathname === pathname;
    }) || null;
  }
  function getActiveSinglePage() { return getActiveMetaPage() || getPageById(viewports.left.pageId); }

  function syncGlobalParams(fromParams, toParams) {
    if (!config.globalParams || !fromParams || !toParams) return;
    Object.keys(config.globalParams).forEach(function (gk) {
      if (fromParams[gk] !== undefined) toParams[gk] = fromParams[gk];
    });
  }

  function getMergedParamDefs(page) {
    var defs = {};
    if (config.globalParams && typeof config.globalParams === 'object') {
      Object.keys(config.globalParams).forEach(function (k) { defs[k] = config.globalParams[k]; });
    }
    if (page && page.params && typeof page.params === 'object') {
      Object.keys(page.params).forEach(function (k) { defs[k] = page.params[k]; });
    }
    return defs;
  }

  function getDefaultParamsForPage(page) {
    var defs = getMergedParamDefs(page);
    var result = {};
    Object.keys(defs).forEach(function (k) {
      if (defs[k].default !== undefined) result[k] = String(defs[k].default);
      else if (Array.isArray(defs[k].options) && defs[k].options.length > 0) result[k] = String(defs[k].options[0].value);
    });
    return result;
  }

  var iframeCacheBust = Date.now().toString(36) + '-' + Math.floor(Math.random() * 10000).toString(36);
  var demoSession = iframeCacheBust;
  var demoEpochs = [0, 0, 0];
  function bumpIframeCacheBust() {
    iframeCacheBust = Date.now().toString(36) + '-' + Math.floor(Math.random() * 10000).toString(36);
  }

  var RESERVED_WORKBENCH_KEYS = { page: 1, device: 1, scenario: 1, dev_device: 1, dev_ua: 1, dev_context: 1, _r: 1 };

  function isValidParamValue(def, val) {
    if (!def || !Array.isArray(def.options) || def.options.length === 0) return true;
    var str = String(val);
    return def.options.some(function (opt) { return String(opt.value) === str; });
  }

  function sanitizeParamsForPage(page, rawParams) {
    var next = getDefaultParamsForPage(page);
    var defs = getMergedParamDefs(page);
    if (rawParams && typeof rawParams === 'object') {
      Object.keys(rawParams).forEach(function (k) {
        if (RESERVED_WORKBENCH_KEYS[k]) return;
        if (rawParams[k] === undefined || rawParams[k] === null || rawParams[k] === '') return;
        if (defs[k] && !isValidParamValue(defs[k], rawParams[k])) return;
        next[k] = String(rawParams[k]);
      });
    }
    return next;
  }

  var prdParams = prdPage ? getDefaultParamsForPage(prdPage) : {};
  var blueprintParams = blueprintPage ? getDefaultParamsForPage(blueprintPage) : {};
  var viewports = {
    left: { device: devicesList[0].id, pageId: config.pages[0].id, params: {} },
    right: { device: (devicesList[1] || devicesList[0]).id, pageId: (config.pages[1] || config.pages[0]).id, params: {} }
  };

  var metaHash = window.location.hash;
  function initStateFromConfigAndUrl() {
    var urlParams = new URLSearchParams(window.location.search);
    var reqMode = urlParams.get('mode');
    var reqPage = urlParams.get('page');
    if (reqMode === 'comparison') currentMode = 'comparison';
    else if (prdPage && (reqMode === 'prd' || reqPage === prdPage.id)) currentMode = 'prd';
    else if (blueprintPage && (reqMode === 'blueprint' || reqPage === blueprintPage.id)) currentMode = 'blueprint';

    if (prdPage) {
      var prdOv = {};
      Object.keys(getMergedParamDefs(prdPage)).forEach(function (k) { if (urlParams.has(k)) prdOv[k] = urlParams.get(k); });
      prdParams = sanitizeParamsForPage(prdPage, prdOv);
    }
    if (blueprintPage) {
      var bpOv = {};
      Object.keys(getMergedParamDefs(blueprintPage)).forEach(function (k) { if (urlParams.has(k)) bpOv[k] = urlParams.get(k); });
      blueprintParams = sanitizeParamsForPage(blueprintPage, bpOv);
    }

    var defaultLeft = (config.comparisonDefaults && config.comparisonDefaults.left) || {};
    var isMetaReqPage = reqPage && ((prdPage && reqPage === prdPage.id) || (blueprintPage && reqPage === blueprintPage.id));
    var initialPageId = (reqPage && !isMetaReqPage ? reqPage : null) ||
      (currentMode === 'comparison' ? defaultLeft.pageId : null) || config.defaultPage || defaultLeft.pageId || config.pages[0].id;
    var initialPage = getPageById(initialPageId);
    var initialDevice = urlParams.get('device') || (currentMode === 'comparison' ? defaultLeft.device : null) || config.defaultDevice || devicesList[0].id;
    if (!devicesMap[initialDevice]) initialDevice = devicesList[0].id;

    var urlOv = {};
    urlParams.forEach(function (val, k) {
      if (RESERVED_WORKBENCH_KEYS[k]) return;
      if (k === 'mode' && (val === 'comparison' || val === 'prd' || val === 'blueprint' || val === 'single')) return;
      urlOv[k] = val;
    });
    viewports.left = {
      device: initialDevice, pageId: initialPage.id,
      params: sanitizeParamsForPage(initialPage, Object.assign({}, currentMode === 'comparison' ? (defaultLeft.params || {}) : {}, urlOv))
    };

    var defaultRight = (config.comparisonDefaults && config.comparisonDefaults.right) || {};
    var rightPage = getPageById(defaultRight.pageId || (config.pages[1] || config.pages[0]).id);
    var rightDevice = defaultRight.device || (devicesList[1] || devicesList[0]).id;
    if (!devicesMap[rightDevice]) rightDevice = devicesList[0].id;
    viewports.right = { device: rightDevice, pageId: rightPage.id, params: sanitizeParamsForPage(rightPage, defaultRight.params || {}) };

    var scenarioParam = urlParams.get('scenario');
    if (scenarioParam) {
      var matched = scenariosList.find(function (s) { return s.id === scenarioParam; });
      if (matched && ((!reqMode && !reqPage) || getScenarioMode(matched) === currentMode)) applyScenarioObject(matched, true);
    }
  }

  function buildMetaUrl(page, paramsObj, hash, includeCacheBust) {
    if (!page) return 'about:blank';
    var search = new URLSearchParams();
    Object.keys(paramsObj || {}).forEach(function (k) {
      if (paramsObj[k] !== undefined && paramsObj[k] !== null && paramsObj[k] !== '') search.set(k, paramsObj[k]);
    });
    if (includeCacheBust) search.set('_r', iframeCacheBust);
    var qs = search.toString();
    var hashPart = hash ? ('#' + String(hash).replace(/^#/, '')) : '';
    return page.file + (qs ? '?' + qs : '') + hashPart;
  }

  function buildTargetUrl(viewportState, includeDevice, includeCacheBust, slot) {
    var page = getPageById(viewportState.pageId);
    var dev = getDeviceById(viewportState.device);
    var search = new URLSearchParams();
    if (includeDevice) {
      search.set('dev_device', dev.id);
      search.set('dev_ua', dev.ua || 'MacIntel');
    }
    var params = viewportState.params || {};
    Object.keys(params).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') search.set(k, params[k]);
    });
    if (slot) search.set('dev_context', demoSession + '-' + demoEpochs[slot]);
    if (includeCacheBust) search.set('_r', iframeCacheBust);
    var qs = search.toString();
    return page.file + (qs ? '?' + qs : '');
  }

  function syncWorkbenchUrl() {
    var search = new URLSearchParams();
    if (activeScenarioId) search.set('scenario', activeScenarioId);
    if (isMetaModeActive()) {
      search.set('mode', currentMode);
      var metaP = getActiveMetaParams();
      Object.keys(metaP || {}).forEach(function (k) { search.set(k, metaP[k]); });
    } else {
      var state = viewports.left;
      search.set('page', state.pageId);
      search.set('device', state.device);
      if (currentMode === 'comparison') search.set('mode', 'comparison');
      Object.keys(state.params || {}).forEach(function (k) { search.set(k, state.params[k]); });
    }
    try { window.history.replaceState(null, '', window.location.pathname + '?' + search.toString() + (isMetaModeActive() ? metaHash : '')); } catch (err) {}
  }

  function renderBrandHeader() {
    var iconEl = document.getElementById('brandIcon');
    var nameEl = document.getElementById('brandName');
    var subEl = document.getElementById('brandSubtitle');
    if (iconEl) iconEl.textContent = iconGlyph(config.icon, '◫');
    if (nameEl) nameEl.textContent = config.name || 'Prototype';
    if (subEl) subEl.textContent = config.subtitle || 'Developer Preview';
  }

  function renderDevicesList(side) {
    var section = document.getElementById(side === 'single' ? 'singleDeviceSection' : (side === 'left' ? 'leftDeviceSection' : 'rightDeviceSection'));
    if (section) section.classList.toggle('hidden', devicesList.length <= 1);
    var container = document.getElementById(side === 'single' ? 'singleDevicesList' : (side === 'left' ? 'leftDevicesList' : 'rightDevicesList'));
    if (!container || devicesList.length <= 1) return;

    var activeId = side === 'right' ? viewports.right.device : viewports.left.device;
    var isCompact = side !== 'single';
    var btnClass = side === 'single' ? 'device-btn' : (side === 'left' ? 'device-btn-left' : 'device-btn-right');

    container.innerHTML = '';
    devicesList.forEach(function (dev) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.device = dev.id;
      btn.className = btnClass;
      var label = isCompact ? dev.shortName : dev.name;
      var dimHint = isCompact ? '' : '<span style="font-size:10px;opacity:.65;font-family:monospace;">' + dev.width + '×' + dev.height + '</span>';
      btn.innerHTML = '<div class="dev-row-between"><span class="truncate">' + iconGlyph(dev.icon, '🖥') + ' ' + escapeHtml(label) + '</span>' + dimHint + '</div>';
      btn.addEventListener('click', function () {
        clearActiveScenario();
        setDevice(dev.id, side);
      });
      container.appendChild(btn);
    });
    updateDeviceButtons(side, activeId);
  }

  function renderScenariosPanel() {
    var section = document.getElementById('scenariosSection');
    if (!section) return;
    if (scenariosList.length === 0) { section.classList.add('hidden'); return; }
    section.classList.remove('hidden');

    var selectEl = document.getElementById('scenarioSelect');
    selectEl.innerHTML = '';
    var customOpt = document.createElement('option');
    customOpt.value = '';
    customOpt.textContent = '— 手动自由调试 (Custom) —';
    selectEl.appendChild(customOpt);

    scenariosList.forEach(function (sc, idx) {
      var opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = (idx + 1) + '. ' + (sc.title || sc.id);
      if (sc.id === activeScenarioId) opt.selected = true;
      selectEl.appendChild(opt);
    });
    if (!activeScenarioId) customOpt.selected = true;
    selectEl.onchange = function () {
      if (selectEl.value) applyScenario(selectEl.value);
      else clearActiveScenario();
    };
    updateScenarioHeaderMeta();
  }

  function updateScenarioHeaderMeta() {
    var counter = document.getElementById('scenarioCounter');
    var descEl = document.getElementById('scenarioDesc');
    var selectEl = document.getElementById('scenarioSelect');
    if (!counter || !selectEl) return;
    var idx = scenariosList.findIndex(function (s) { return s.id === activeScenarioId; });
    if (idx >= 0) {
      selectEl.value = activeScenarioId;
      counter.textContent = (idx + 1) + ' / ' + scenariosList.length;
      var sc = scenariosList[idx];
      if (sc.description) { descEl.textContent = sc.description; descEl.classList.remove('hidden'); }
      else descEl.classList.add('hidden');
    } else {
      selectEl.value = '';
      counter.textContent = 'Custom';
      descEl.classList.add('hidden');
    }
  }

  function clearActiveScenario() {
    if (!activeScenarioId) return;
    activeScenarioId = null;
    updateScenarioHeaderMeta();
    syncWorkbenchUrl();
  }

  function getScenarioMode(sc) {
    if (prdPage && (sc.mode === 'prd' || sc.pageId === prdPage.id)) return 'prd';
    if (blueprintPage && (sc.mode === 'blueprint' || sc.pageId === blueprintPage.id)) return 'blueprint';
    return sc.mode === 'comparison' || (!sc.mode && sc.comparison) ? 'comparison' : 'single';
  }

  function applyScenarioObject(sc, isInitial) {
    activeScenarioId = sc.id;
    currentMode = getScenarioMode(sc);
    var initScope = (sc.params && sc.params.scope_view) ||
      (sc.comparison && sc.comparison.left && sc.comparison.left.params && sc.comparison.left.params.scope_view) ||
      'badges';
    scopeViewMode = normalizeScopeView(initScope);
    if (isInitial && isMetaModeActive() && sc.hash && !metaHash) metaHash = sc.hash;
    if (currentMode === 'prd') {
      prdParams = sanitizeParamsForPage(prdPage, sc.params || {});
      if (!isInitial) { updateScenarioHeaderMeta(); updateScopeControlsUI(); setPrdView(true, sc.hash || ''); }
      return;
    }
    if (currentMode === 'blueprint') {
      blueprintParams = sanitizeParamsForPage(blueprintPage, sc.params || {});
      if (!isInitial) { updateScenarioHeaderMeta(); updateScopeControlsUI(); setBlueprintView(true, sc.hash || ''); }
      return;
    }
    if (currentMode === 'comparison' && sc.comparison) {
      var l = sc.comparison.left || {};
      var r = sc.comparison.right || {};
      var lPage = getPageById(l.pageId || config.pages[0].id);
      var rPage = getPageById(r.pageId || config.pages[0].id);
      viewports.left = { device: devicesMap[l.device] ? l.device : devicesList[0].id, pageId: lPage.id, params: sanitizeParamsForPage(lPage, l.params || {}) };
      viewports.right = { device: devicesMap[r.device] ? r.device : devicesList[0].id, pageId: rPage.id, params: sanitizeParamsForPage(rPage, r.params || {}) };
      demoEpochs[2]++;
    } else {
      var targetPage = getPageById(sc.pageId || config.pages[0].id);
      var targetDevice = devicesMap[sc.device] ? sc.device : devicesList[0].id;
      viewports.left = { device: targetDevice, pageId: targetPage.id, params: sanitizeParamsForPage(targetPage, sc.params || {}) };
    }
    demoEpochs[1]++;

    if (!isInitial) {
      updateScenarioHeaderMeta();
      updateScopeControlsUI();
      updateSingleDeviceVisibility();
      renderPagesList('single'); renderPagesList('left'); renderPagesList('right');
      renderParamsPanel('single'); renderParamsPanel('left'); renderParamsPanel('right');
      updateDeviceStatus(viewports.left.device);
      updateDeviceButtons('single', viewports.left.device);
      updateDeviceButtons('left', viewports.left.device);
      updateDeviceButtons('right', viewports.right.device);
      loadPageNotes(getPageById(viewports.left.pageId).file);

      if (currentMode === 'comparison') {
        document.getElementById('devGrid').classList.add('comparison-mode');
        document.getElementById('iframeContainer2').classList.remove('hidden');
        updateModeButtons();
        applyDeviceConfig('iframeContainer1', viewports.left.device);
        applyDeviceConfig('iframeContainer2', viewports.right.device);
        loadIframeForSlot(1, viewports.left);
        loadIframeForSlot(2, viewports.right);
      } else {
        document.getElementById('devGrid').classList.remove('comparison-mode');
        document.getElementById('iframeContainer2').classList.add('hidden');
        updateModeButtons();
        applyDeviceConfig('iframeContainer1', viewports.left.device);
        loadIframeForSlot(1, viewports.left);
      }
      syncWorkbenchUrl();
      updateTimestamp();
    }
  }

  function applyScenario(scenarioId) {
    var sc = scenariosList.find(function (s) { return s.id === scenarioId; });
    if (sc) applyScenarioObject(sc, false);
  }

  function stepScenario(delta) {
    if (scenariosList.length === 0) return;
    var idx = scenariosList.findIndex(function (s) { return s.id === activeScenarioId; });
    var nextIdx = idx < 0 ? (delta > 0 ? 0 : scenariosList.length - 1) : (idx + delta + scenariosList.length) % scenariosList.length;
    applyScenarioObject(scenariosList[nextIdx], false);
  }

  function buildPageRowElement(page, side, activePageId) {
    var isCompact = side !== 'single';
    var tabClass = side === 'single' ? 'page-tab' : (side === 'left' ? 'page-tab-left' : 'page-tab-right');
    var div = document.createElement('div');
    div.className = tabClass + (page.id === activePageId ? ' active' : '');
    div.dataset.pageId = page.id;

    var badgeHtml = '';
    if (page.badge) {
      var badgeColor = page.badgeColor || 'bg-emerald-500';
      badgeHtml = isCompact
        ? '<span class="dev-dot ' + escapeHtml(badgeColor) + '"></span>'
        : '<span class="dev-badge ' + escapeHtml(badgeColor) + '">' + escapeHtml(page.badge) + '</span>';
    }
    var label = isCompact ? (page.shortTitle || page.title) : page.title;
    div.innerHTML = '<div class="dev-row-between"><div class="truncate">' + iconGlyph(page.icon, '📄') + ' ' + escapeHtml(label) + '</div>' + badgeHtml + '</div>';
    div.addEventListener('click', function () {
      clearActiveScenario();
      selectPage(page.id, side);
    });
    return div;
  }

  function renderPagesList(side) {
    var container = document.getElementById(side === 'single' ? 'singlePagesList' : (side === 'left' ? 'leftPagesList' : 'rightPagesList'));
    if (!container) return;
    var activePageId = (side === 'single' && isMetaModeActive()) ? null : (side === 'right' ? viewports.right.pageId : viewports.left.pageId);
    var query = side === 'single' ? pageSearchQuery.trim().toLowerCase() : '';

    var filtered = config.pages.filter(function (p) {
      if (!query) return true;
      return (p.title && p.title.toLowerCase().indexOf(query) !== -1) ||
             (p.shortTitle && p.shortTitle.toLowerCase().indexOf(query) !== -1) ||
             (p.group && p.group.toLowerCase().indexOf(query) !== -1) ||
             (p.file && p.file.toLowerCase().indexOf(query) !== -1) ||
             (p.id && p.id.toLowerCase().indexOf(query) !== -1);
    });

    if (side === 'single') {
      var countEl = document.getElementById('singlePagesCount');
      if (countEl) countEl.textContent = filtered.length === config.pages.length ? (config.pages.length + ' pages') : (filtered.length + '/' + config.pages.length);
      var searchWrap = document.getElementById('pageSearchWrap');
      if (searchWrap) searchWrap.classList.toggle('hidden', config.pages.length <= 3);
    }

    container.innerHTML = '';
    if (filtered.length === 0) {
      container.innerHTML = '<div style="font-size:11px;color:#6b7280;padding:8px 0;text-align:center;">No matching pages</div>';
      return;
    }

    var hasGroups = filtered.some(function (p) { return Boolean(p.group); });
    if (!hasGroups || side !== 'single') {
      filtered.forEach(function (page) { container.appendChild(buildPageRowElement(page, side, activePageId)); });
      return;
    }

    var groupOrder = [];
    var groupsMap = {};
    filtered.forEach(function (page) {
      var gName = page.group || 'Other';
      if (!groupsMap[gName]) { groupsMap[gName] = []; groupOrder.push(gName); }
      groupsMap[gName].push(page);
    });

    groupOrder.forEach(function (gName) {
      var pagesInGroup = groupsMap[gName];
      var isCollapsed = !query && Boolean(collapsedGroups[gName]);
      var groupWrap = document.createElement('div');
      groupWrap.className = 'dev-group-wrap';
      var headerBtn = document.createElement('button');
      headerBtn.type = 'button';
      headerBtn.className = 'dev-group-hd';
      headerBtn.innerHTML = '<span class="truncate">' + (isCollapsed ? '▸ ' : '▾ ') + escapeHtml(gName) + '</span><span style="font-size:10px;color:#9ca3af;font-family:monospace;">' + pagesInGroup.length + '</span>';
      headerBtn.addEventListener('click', function () {
        collapsedGroups[gName] = !collapsedGroups[gName];
        renderPagesList('single');
      });
      var bodyEl = document.createElement('div');
      bodyEl.className = 'dev-group-body' + (isCollapsed ? ' hidden' : '');
      pagesInGroup.forEach(function (page) { bodyEl.appendChild(buildPageRowElement(page, side, activePageId)); });
      groupWrap.appendChild(headerBtn);
      groupWrap.appendChild(bodyEl);
      container.appendChild(groupWrap);
    });
  }

  function renderParamsPanel(side) {
    var vpKey = side === 'right' ? 'right' : 'left';
    var useMeta = side === 'single' && isMetaModeActive();
    var vp = viewports[vpKey];
    var page = useMeta ? getActiveMetaPage() : getPageById(vp.pageId);
    var activeParams = useMeta ? getActiveMetaParams() : vp.params;
    var defs = getMergedParamDefs(page);
    var keys = Object.keys(defs);

    var containerEl = document.getElementById(side === 'single' ? 'singleParamsContainer' : (side === 'left' ? 'leftParamsContainer' : 'rightParamsContainer'));
    if (!containerEl) return;

    if (keys.length === 0) {
      containerEl.innerHTML = '<div style="font-size:11px;color:#6b7280;font-style:italic;">No configurable parameters</div>';
      if (side === 'single') updateQueryPreview();
      return;
    }

    containerEl.innerHTML = '';
    var isRight = vpKey === 'right';
    keys.forEach(function (key) {
      var def = defs[key];
      var currentVal = activeParams[key] !== undefined ? String(activeParams[key]) : String(def.default || '');
      var fieldWrap = document.createElement('div');
      var labelEl = document.createElement('div');
      labelEl.className = 'param-label';
      labelEl.innerHTML = '<span class="truncate">' + escapeHtml(def.label || key) + '</span>';
      fieldWrap.appendChild(labelEl);

      var options = Array.isArray(def.options) ? def.options : [];
      var type = def.type || 'segmented';
      if (type === 'select' && options.length > 0) {
        var selectEl = document.createElement('select');
        selectEl.className = 'param-select';
        options.forEach(function (opt) {
          var optEl = document.createElement('option');
          optEl.value = opt.value; optEl.textContent = opt.label;
          if (String(opt.value) === currentVal) optEl.selected = true;
          selectEl.appendChild(optEl);
        });
        selectEl.addEventListener('change', function () { clearActiveScenario(); updateParam(key, selectEl.value, side); });
        fieldWrap.appendChild(selectEl);
      } else if (type === 'toggle') {
        var onVal = options[1] ? String(options[1].value) : 'true';
        var offVal = options[0] ? String(options[0].value) : 'false';
        var isOn = currentVal === onVal;
        var toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'param-toggle-btn' + (isOn ? ' is-on' : '') + (isRight ? ' right-active' : '');
        var stateText = isOn ? (options[1] ? options[1].label : 'On') : (options[0] ? options[0].label : 'Off');
        toggleBtn.innerHTML = '<span class="truncate">' + escapeHtml(stateText) + '</span><span class="param-toggle-pill"></span>';
        toggleBtn.addEventListener('click', function () { clearActiveScenario(); updateParam(key, isOn ? offVal : onVal, side); });
        fieldWrap.appendChild(toggleBtn);
      } else {
        var groupEl = document.createElement('div');
        groupEl.className = 'param-seg-group';
        options.forEach(function (opt) {
          var btn = document.createElement('button');
          btn.type = 'button';
          var active = String(opt.value) === currentVal;
          btn.className = 'param-seg-btn' + (active ? ' active' : '') + (isRight ? ' right-active' : '');
          btn.textContent = opt.label; btn.title = opt.label;
          btn.addEventListener('click', function () { clearActiveScenario(); updateParam(key, opt.value, side); });
          groupEl.appendChild(btn);
        });
        fieldWrap.appendChild(groupEl);
      }
      containerEl.appendChild(fieldWrap);
    });
    if (side === 'single') updateQueryPreview();
  }

  function updateQueryPreview() {
    var el = document.getElementById('singleQueryPreview');
    if (!el) return;
    var useMeta = isMetaModeActive();
    var params = (useMeta ? getActiveMetaParams() : viewports.left.params) || {};
    var search = new URLSearchParams();
    Object.keys(params).forEach(function (k) { if (params[k] !== undefined && params[k] !== '') search.set(k, params[k]); });
    var qs = search.toString();
    var page = useMeta ? getActiveMetaPage() : getPageById(viewports.left.pageId);
    el.textContent = page.file + (qs ? '?' + qs : '');
  }

  function pushMetaParamsToSlot1() {
    var metaPage = getActiveMetaPage();
    var metaParams = getActiveMetaParams();
    var iframe = document.getElementById('previewIframe1');
    if (!iframe || !metaPage) return;
    if (bridgeReady[1] && iframe.contentWindow) {
      iframe.contentWindow.postMessage({ type: 'DEV_PARAMS_UPDATE', params: Object.assign({}, metaParams), replace: true }, window.location.origin);
    } else {
      loadMetaIntoSlot1(metaPage, metaParams);
    }
  }

  function loadMetaIntoSlot1(page, paramsObj, hash) {
    var iframe = document.getElementById('previewIframe1');
    if (!iframe || !page) return;
    bridgeReady[1] = false;
    marksDockState = { mode: 'show', activeIdx: -1, items: [] };
    renderMarksDock();
    iframe.src = buildMetaUrl(page, paramsObj, hash, true);
    iframe.style.transform = '';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.paddingTop = '0px';
    iframe.style.paddingBottom = '0px';
  }

  function updateParam(key, value, side) {
    if (side !== 'right' && isMetaModeActive()) {
      metaHash = '';
      getActiveMetaParams()[key] = String(value);
      renderParamsPanel('single'); syncWorkbenchUrl(); pushMetaParamsToSlot1(); updateTimestamp();
      return;
    }
    var vpKey = side === 'right' ? 'right' : 'left';
    var slot = vpKey === 'right' ? 2 : 1;
    viewports[vpKey].params[key] = String(value);
    if (vpKey === 'left') { renderParamsPanel('single'); renderParamsPanel('left'); syncWorkbenchUrl(); }
    else renderParamsPanel('right');
    pushParamsToIframe(slot, viewports[vpKey]);
    updateTimestamp();
  }

  function resetParams(side) {
    clearActiveScenario();
    if (side !== 'right' && isMetaModeActive()) {
      var metaPage = getActiveMetaPage();
      var defaults = getDefaultParamsForPage(metaPage);
      if (isPrdActive()) prdParams = defaults; else blueprintParams = defaults;
      renderParamsPanel('single'); syncWorkbenchUrl(); pushMetaParamsToSlot1(); updateTimestamp();
      return;
    }
    var vpKey = side === 'right' ? 'right' : 'left';
    var slot = vpKey === 'right' ? 2 : 1;
    viewports[vpKey].params = getDefaultParamsForPage(getPageById(viewports[vpKey].pageId));
    if (vpKey === 'left') { renderParamsPanel('single'); renderParamsPanel('left'); syncWorkbenchUrl(); }
    else renderParamsPanel('right');
    demoEpochs[slot]++;
    loadIframeForSlot(slot, viewports[vpKey]);
    updateTimestamp();
  }

  function pushParamsToIframe(slot, vp) {
    var iframe = document.getElementById('previewIframe' + slot);
    if (!iframe) return;
    var dev = getDeviceById(vp.device);
    if (bridgeReady[slot] && iframe.contentWindow) {
      iframe.contentWindow.postMessage({
        type: 'DEV_PARAMS_UPDATE',
        params: Object.assign({}, vp.params, { dev_device: dev.id, dev_ua: dev.ua || 'MacIntel' }),
        replace: true
      }, window.location.origin);
    } else {
      loadIframeForSlot(slot, vp);
    }
  }

  function loadIframeForSlot(slot, vp) {
    var iframe = document.getElementById('previewIframe' + slot);
    if (!iframe) return;
    bridgeReady[slot] = false;
    if (slot === 1) { marksDockState = { mode: 'show', activeIdx: -1, items: [] }; renderMarksDock(); }
    iframe.src = buildTargetUrl(vp, true, true, slot);
    var container = document.getElementById('iframeContainer' + slot);
    var dev = getDeviceById(vp.device);
    applyIframeScaling(iframe, dev, getViewportScale(container, dev, currentMode === 'comparison'));
  }

  function selectPage(pageId, side) {
    var vpKey = side === 'right' ? 'right' : 'left';
    var slot = vpKey === 'right' ? 2 : 1;
    var page = getPageById(pageId);
    var wasMeta = vpKey === 'left' && isMetaModeActive();
    if (wasMeta) { syncGlobalParams(getActiveMetaParams(), viewports.left.params); currentMode = 'single'; }

    var prevParams = viewports[vpKey].params || {};
    var globalOverrides = {};
    if (config.globalParams) {
      Object.keys(config.globalParams).forEach(function (gk) { if (prevParams[gk] !== undefined) globalOverrides[gk] = prevParams[gk]; });
    }
    viewports[vpKey].pageId = page.id;
    viewports[vpKey].params = sanitizeParamsForPage(page, globalOverrides);

    if (vpKey === 'left') {
      if (wasMeta) {
        updateSingleDeviceVisibility(); updateModeButtons();
        updateDeviceStatus(viewports.left.device); applyDeviceConfig('iframeContainer1', viewports.left.device);
      }
      renderPagesList('single'); renderPagesList('left');
      renderParamsPanel('single'); renderParamsPanel('left');
      loadPageNotes(page.file); syncWorkbenchUrl();
    } else {
      renderPagesList('right'); renderParamsPanel('right');
    }
    loadIframeForSlot(slot, viewports[vpKey]);
    updateTimestamp();
  }

  function updateDeviceButtons(side, deviceId) {
    var selector = side === 'single' ? '.device-btn' : (side === 'left' ? '.device-btn-left' : '.device-btn-right');
    var activeBg = side === 'right' ? 'bg-secondary' : 'bg-primary';
    document.querySelectorAll(selector).forEach(function (btn) {
      var isTarget = btn.dataset.device === deviceId;
      btn.classList.toggle('bg-primary', isTarget && activeBg === 'bg-primary');
      btn.classList.toggle('bg-secondary', isTarget && activeBg === 'bg-secondary');
      btn.classList.toggle('text-white', isTarget);
    });
  }

  function updateDeviceStatus(deviceId) {
    var statusElement = document.getElementById('deviceSimStatus');
    var dev = getDeviceById(deviceId);
    if (statusElement && dev) {
      statusElement.textContent = iconGlyph(dev.icon, '🖥') + ' ' + dev.name + ' (' + dev.width + '×' + dev.height + ' · ' + dev.ua + ')';
    }
  }

  function getShellInsets(shell) {
    if (shell === 'ios') return { top: 94, bottom: 83 };
    if (shell === 'ipad') return { top: 24, bottom: 0 };
    if (shell === 'macos') return { top: 28, bottom: 0 };
    if (shell === 'window') return { top: 36, bottom: 0 };
    return { top: 0, bottom: 0 };
  }

  function getViewportScale(container, dev, isComparison) {
    return (!dev || !isComparison) ? 1 : (dev.compareWidth / dev.width);
  }

  function applyIframeScaling(iframe, dev, scale) {
    if (!iframe || !dev) return;
    var insets = getShellInsets(dev.shell);
    var s = typeof scale === 'number' && scale > 0 ? scale : 1;
    if (s < 0.999) {
      var pct = (100 / s).toFixed(4) + '%';
      iframe.style.transform = 'scale(' + s + ')';
      iframe.style.width = pct; iframe.style.height = pct;
    } else {
      iframe.style.transform = ''; iframe.style.width = '100%'; iframe.style.height = '100%';
    }
    iframe.style.paddingTop = insets.top + 'px';
    iframe.style.paddingBottom = insets.bottom + 'px';
  }

  function applyOverlayScaling(overlay, dev, scale) {
    if (!overlay || !dev) return;
    var s = typeof scale === 'number' && scale > 0 ? scale : 1;
    if (s < 0.999) {
      var pct = (100 / s).toFixed(4) + '%';
      overlay.style.transform = 'scale(' + s + ')';
      overlay.style.width = pct; overlay.style.height = pct;
    } else {
      overlay.style.transform = ''; overlay.style.width = ''; overlay.style.height = '';
    }
  }

  function setDevice(deviceId, side, skipReload) {
    var dev = getDeviceById(deviceId);
    var vpKey = side === 'right' ? 'right' : 'left';
    var slot = vpKey === 'right' ? 2 : 1;
    viewports[vpKey].device = dev.id;
    if (vpKey === 'left') {
      updateDeviceStatus(dev.id); updateDeviceButtons('single', dev.id); updateDeviceButtons('left', dev.id); syncWorkbenchUrl();
    } else {
      updateDeviceButtons('right', dev.id);
    }
    applyDeviceConfig('iframeContainer' + slot, dev.id);
    if (!skipReload) pushParamsToIframe(slot, viewports[vpKey]);
    updateTimestamp();
  }

  function updateSingleDeviceVisibility() {
    var isMeta = isMetaModeActive();
    var section = document.getElementById('singleDeviceSection');
    if (section) section.classList.toggle('hidden', isMeta || devicesList.length <= 1);
    var zoomGroup = document.getElementById('floatZoomGroup');
    var zoomDivider = document.getElementById('floatZoomDivider');
    if (zoomGroup) zoomGroup.classList.toggle('hidden', isMeta);
    if (zoomDivider) zoomDivider.classList.toggle('hidden', isMeta);
  }

  function createIOSOverlay(slot) {
    var overlay = document.createElement('div');
    overlay.className = 'device-ui-overlay';
    var t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false });
    overlay.innerHTML =
      '<div class="ios-status-bar"><span>' + t + '</span><span style="font-size:12px;">📶 100% 🔋</span></div>' +
      '<div class="ios-safari-addressbar"><div class="safari-address-field">' + escapeHtml(config.domain || 'prototype.local') + '</div><button class="safari-reload-btn" title="Reload">↻</button></div>' +
      '<div class="ios-safari-toolbar"><div class="safari-tool-item disabled">‹</div><div class="safari-tool-item">›</div><div class="safari-tool-item">⤴</div><div class="safari-tool-item">📖</div><div class="safari-tool-item"><div class="tab-count">1</div></div></div>';
    overlay.querySelector('.safari-reload-btn').addEventListener('click', function () {
      var iframe = document.getElementById('previewIframe' + slot);
      if (iframe) {
        bumpIframeCacheBust();
        bridgeReady[slot] = false;
        iframe.src = buildTargetUrl(slot === 2 ? viewports.right : viewports.left, true, true, slot);
      }
    });
    return overlay;
  }

  function createIPadOverlay() {
    var overlay = document.createElement('div');
    overlay.className = 'device-ui-overlay';
    var t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false });
    overlay.innerHTML = '<div class="ipad-status-bar"><span>' + t + '</span><span style="font-size:11px;">📶 100% 🔋</span></div>';
    return overlay;
  }

  function createMacOSOverlay() {
    var overlay = document.createElement('div');
    overlay.className = 'device-ui-overlay';
    var t = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    var d = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    overlay.innerHTML =
      '<div class="macos-menu-bar"><div class="macos-menu-left"><div class="macos-traffic-lights"><div class="macos-traffic-light red"></div><div class="macos-traffic-light yellow"></div><div class="macos-traffic-light green"></div></div>' +
      '<span style="font-weight:600;">' + escapeHtml(config.appName || config.name || 'App') + '</span><span>File</span><span>Edit</span><span>View</span><span>Window</span><span>Help</span></div>' +
      '<div class="macos-menu-right"><span>' + d + ' ' + t + '</span></div></div>';
    return overlay;
  }

  function createDesktopWindowOverlay() {
    var overlay = document.createElement('div');
    overlay.className = 'device-ui-overlay';
    overlay.innerHTML = '<div class="desktop-window-bar"><div class="macos-traffic-lights"><div class="macos-traffic-light red"></div><div class="macos-traffic-light yellow"></div><div class="macos-traffic-light green"></div></div><span>' + escapeHtml(config.appName || config.name || 'Desktop App') + '</span></div>';
    return overlay;
  }

  function applyDeviceConfig(containerId, deviceId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    var frame = container.querySelector('.device-frame');
    var screen = container.querySelector('.device-screen');
    var iframe = screen.querySelector('iframe');
    var dev = getDeviceById(deviceId);
    var isComparison = document.getElementById('devGrid').classList.contains('comparison-mode');
    var slot = containerId === 'iframeContainer2' ? 2 : 1;

    var existingOverlay = screen.querySelector('.device-ui-overlay');
    if (existingOverlay) existingOverlay.remove();
    screen.style.transform = '';

    if (slot === 1 && isMetaModeActive()) {
      screen.style.width = '100%'; screen.style.height = '100%'; screen.style.maxWidth = 'none'; screen.style.maxHeight = 'none';
      screen.style.margin = '0'; screen.style.borderRadius = '0';
      frame.style.justifyContent = 'stretch'; frame.style.alignItems = 'stretch';
      frame.style.background = '#f5f5f2'; frame.style.padding = '0'; frame.style.boxShadow = 'none';
      if (iframe) { iframe.style.transform = ''; iframe.style.width = '100%'; iframe.style.height = '100%'; iframe.style.paddingTop = '0px'; iframe.style.paddingBottom = '0px'; }
      if (currentZoom !== 100) applyZoom();
      return;
    }

    if (dev.fullWidthInSingle && !isComparison) {
      screen.style.width = '100%'; screen.style.height = '100%'; screen.style.maxWidth = 'none'; screen.style.maxHeight = 'none';
      screen.style.margin = '0'; frame.style.justifyContent = 'stretch'; frame.style.alignItems = 'stretch';
      frame.style.background = '#f3f4f6'; frame.style.padding = '20px'; frame.style.boxShadow = 'none';
    } else {
      var targetW = (isComparison ? dev.compareWidth : dev.width) + 'px';
      var targetH = (isComparison ? dev.compareHeight : dev.height) + 'px';
      screen.style.width = targetW; screen.style.height = targetH; screen.style.maxWidth = targetW; screen.style.maxHeight = targetH;
      screen.style.margin = 'auto'; frame.style.justifyContent = 'flex-start'; frame.style.alignItems = 'flex-start';
      frame.style.background = dev.background; frame.style.padding = isComparison ? dev.comparePadding : dev.padding;
      frame.style.boxShadow = '0 20px 45px -10px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.1)';
    }
    screen.style.borderRadius = dev.borderRadius;
    var vpScale = getViewportScale(container, dev, isComparison);
    applyIframeScaling(iframe, dev, vpScale);

    var overlay = dev.shell === 'ios' ? createIOSOverlay(slot) : (dev.shell === 'ipad' ? createIPadOverlay() : (dev.shell === 'macos' ? createMacOSOverlay() : (dev.shell === 'window' ? createDesktopWindowOverlay() : null)));
    if (overlay) { applyOverlayScaling(overlay, dev, vpScale); screen.appendChild(overlay); }
    if (currentZoom !== 100) applyZoom();
  }

  function updateModeButtons() {
    [
      [document.getElementById('btnPrdView'), currentMode === 'prd'],
      [document.getElementById('btnBlueprintView'), currentMode === 'blueprint'],
      [document.getElementById('btnSingleView'), currentMode === 'single'],
      [document.getElementById('btnComparisonView'), currentMode === 'comparison']
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].classList.toggle('bg-primary', pair[1]);
      pair[0].classList.toggle('text-white', pair[1]);
    });
  }

  function setSingleView(skipReload) {
    var prevMode = currentMode;
    if (prevMode !== 'single' && !skipReload) clearActiveScenario();
    var wasMeta = prevMode === 'prd' || prevMode === 'blueprint';
    if (wasMeta) syncGlobalParams(prevMode === 'prd' ? prdParams : blueprintParams, viewports.left.params);
    currentMode = 'single';
    document.getElementById('devGrid').classList.remove('comparison-mode');
    document.getElementById('iframeContainer2').classList.add('hidden');
    var ip = document.getElementById('inspectPanel');
    if (ip) ip.classList.remove('is-comparison');
    updateSingleDeviceVisibility(); updateModeButtons();
    updateDeviceStatus(viewports.left.device); applyDeviceConfig('iframeContainer1', viewports.left.device);
    if (wasMeta && !skipReload) {
      renderPagesList('single'); renderParamsPanel('single');
      loadPageNotes(getPageById(viewports.left.pageId).file); loadIframeForSlot(1, viewports.left);
    }
    syncWorkbenchUrl(); updateTimestamp(); renderMarksDock();
  }

  function setComparisonView() {
    var prevMode = currentMode;
    if (prevMode !== 'comparison') clearActiveScenario();
    var wasMeta = prevMode === 'prd' || prevMode === 'blueprint';
    if (wasMeta) syncGlobalParams(prevMode === 'prd' ? prdParams : blueprintParams, viewports.left.params);
    currentMode = 'comparison';
    document.getElementById('devGrid').classList.add('comparison-mode');
    document.getElementById('iframeContainer2').classList.remove('hidden');
    var ip = document.getElementById('inspectPanel');
    if (ip) ip.classList.add('is-comparison');
    updateSingleDeviceVisibility(); updateModeButtons();
    updateDeviceStatus(viewports.left.device);
    applyDeviceConfig('iframeContainer1', viewports.left.device);
    applyDeviceConfig('iframeContainer2', viewports.right.device);
    if (wasMeta) {
      renderPagesList('single'); renderParamsPanel('single');
      loadPageNotes(getPageById(viewports.left.pageId).file); loadIframeForSlot(1, viewports.left);
    }
    var iframe2 = document.getElementById('previewIframe2');
    if (iframe2 && (!iframe2.getAttribute('src') || iframe2.getAttribute('src') === 'about:blank')) loadIframeForSlot(2, viewports.right);
    syncWorkbenchUrl(); updateTimestamp(); renderMarksDock();
  }

  function setMetaView(modeName, pageObj, paramsObj, skipSyncGlobals, hash) {
    if (!pageObj) return;
    var prevMode = currentMode;
    var prevParams = prevMode === 'prd' ? prdParams : (prevMode === 'blueprint' ? blueprintParams : viewports.left.params);
    if (!skipSyncGlobals && prevMode !== modeName) {
      clearActiveScenario();
      syncGlobalParams(prevParams, paramsObj);
    }
    currentMode = modeName;
    document.getElementById('devGrid').classList.remove('comparison-mode');
    document.getElementById('iframeContainer2').classList.add('hidden');
    var ip = document.getElementById('inspectPanel');
    if (ip) ip.classList.remove('is-comparison');
    updateSingleDeviceVisibility(); updateModeButtons();
    renderPagesList('single'); renderParamsPanel('single'); loadPageNotes(pageObj.file);
    var statusEl = document.getElementById('deviceSimStatus');
    if (statusEl) statusEl.textContent = modeName === 'prd' ? '📄 Living PRD (全宽无设备壳)' : '⑂ Blueprint (全宽无设备壳)';
    applyDeviceConfig('iframeContainer1', viewports.left.device);
    metaHash = hash ? '#' + String(hash).replace(/^#/, '') : '';
    loadMetaIntoSlot1(pageObj, paramsObj, metaHash);
    syncWorkbenchUrl(); updateTimestamp();
  }

  function setPrdView(skipSyncGlobals, hash) { setMetaView('prd', prdPage, prdParams, skipSyncGlobals, hash); }
  function setBlueprintView(skipSyncGlobals, hash) { setMetaView('blueprint', blueprintPage, blueprintParams, skipSyncGlobals, hash); }

  function syncLeftToRight() {
    clearActiveScenario();
    demoEpochs[2]++;
    viewports.right = { device: viewports.left.device, pageId: viewports.left.pageId, params: Object.assign({}, viewports.left.params) };
    updateDeviceButtons('right', viewports.right.device);
    renderPagesList('right'); renderParamsPanel('right');
    applyDeviceConfig('iframeContainer2', viewports.right.device);
    loadIframeForSlot(2, viewports.right); updateTimestamp();
  }

  function zoomIn() { currentZoom = Math.min(200, currentZoom + 10); applyZoom(); }
  function zoomOut() { currentZoom = Math.max(50, currentZoom - 10); applyZoom(); }
  function applyZoom() {
    var screen1 = document.querySelector('#iframeContainer1 .device-screen');
    var screen2 = document.querySelector('#iframeContainer2 .device-screen');
    var transformStyle = 'scale(' + (currentZoom / 100) + ')';
    var origin = currentZoom > 100 ? 'top center' : 'center center';
    if (screen1) { screen1.style.transformOrigin = origin; screen1.style.transform = transformStyle; }
    if (currentMode === 'comparison' && screen2) { screen2.style.transformOrigin = origin; screen2.style.transform = transformStyle; }
    var zl = document.getElementById('zoomLevel');
    if (zl) zl.textContent = currentZoom + '%';
  }

  function refreshIframe() {
    bumpIframeCacheBust();
    var iframe1 = document.getElementById('previewIframe1');
    var iframe2 = document.getElementById('previewIframe2');
    if (iframe1) {
      bridgeReady[1] = false;
      iframe1.src = isMetaModeActive() ? buildMetaUrl(getActiveMetaPage(), getActiveMetaParams(), metaHash, true) : buildTargetUrl(viewports.left, true, true, 1);
    }
    if (currentMode === 'comparison' && iframe2) {
      bridgeReady[2] = false;
      iframe2.src = buildTargetUrl(viewports.right, true, true, 2);
    }
    updateTimestamp();
  }

  function copyShareUrl() {
    syncWorkbenchUrl();
    var url = window.location.href;
    var btn = document.getElementById('btnCopyUrl');
    var orig = btn ? btn.innerHTML : '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        if (btn) { btn.innerHTML = '<span>✓</span><span>Copied</span>'; setTimeout(function () { btn.innerHTML = orig; }, 1200); }
      }).catch(function () { window.prompt('Copy preview link:', url); });
    } else {
      window.prompt('Copy preview link:', url);
    }
  }

  function toggleNotes() {
    var panel = document.getElementById('notesPanel');
    notesVisible = !notesVisible;
    if (panel) panel.classList.toggle('translate-y-full', !notesVisible);
    var insp = window.__PROTO_DEV_INSPECT__;
    if (notesVisible && insp && insp.isPanelVisible()) insp.togglePanel(false);
  }

  function getNotesKey(file) { return (config.id || 'proto') + '_notes_' + (file || getActiveSinglePage().file); }
  function loadPageNotes(file) {
    var pageFile = file || getActiveSinglePage().file;
    var label = document.getElementById('notesPageLabel');
    var ta = document.getElementById('pageNotes');
    if (label) label.textContent = '(' + pageFile + ')';
    if (ta) ta.value = localStorage.getItem(getNotesKey(pageFile)) || '';
  }
  function saveNotes() {
    localStorage.setItem(getNotesKey(getActiveSinglePage().file), document.getElementById('pageNotes').value);
    var btn = document.getElementById('btnSaveNotes');
    if (btn) { var o = btn.innerHTML; btn.innerHTML = '✓ Saved!'; setTimeout(function () { btn.innerHTML = o; }, 1000); }
  }
  function clearNotes() {
    document.getElementById('pageNotes').value = '';
    localStorage.removeItem(getNotesKey(getActiveSinglePage().file));
  }

  function updateTimestamp() {
    var el = document.getElementById('lastUpdated');
    if (el) el.textContent = new Date().toLocaleTimeString();
  }
  function visitLiveSite() {
    window.open(isMetaModeActive() ? buildMetaUrl(getActiveMetaPage(), getActiveMetaParams()) : buildTargetUrl(viewports.left, false), '_blank');
  }

  function postToSlot(slot, payload) {
    var iframe = document.getElementById('previewIframe' + slot);
    if (iframe && iframe.contentWindow && bridgeReady[slot]) iframe.contentWindow.postMessage(payload, window.location.origin);
  }

  function renderMarksDock() {
    var dock = document.getElementById('marksDock');
    if (!dock) return;
    dock.classList.toggle('is-comparison', currentMode === 'comparison');
    var items = Array.isArray(marksDockState.items) ? marksDockState.items : [];
    if (marksDockState.mode === 'hide' || !items.length) { dock.classList.add('hidden'); dock.innerHTML = ''; return; }
    var isAll = marksDockState.mode === 'all';
    var numHtml = items.map(function (it, idx) {
      return '<button type="button" class="marks-dock-num' + (marksDockState.activeIdx === idx ? ' active' : '') + '" onclick="focusMarkFromDock(' + idx + ')" title="' + escapeHtml((it && it.title) || ('标注 #' + (idx + 1))) + '">' + (idx + 1) + '</button>';
    }).join('');
    dock.innerHTML = '<span class="marks-dock-lbl"><span>💬</span><span>标注 ' + items.length + '</span></span>' +
      '<div class="marks-dock-extra"><span class="marks-dock-sep"></span>' + numHtml + '<span class="marks-dock-sep"></span>' +
      '<button type="button" class="marks-dock-act" onclick="setMarksModeFromDock(\'' + (isAll ? 'show' : 'all') + '\')">' + (isAll ? '收起气泡' : '展开全部') + '</button>' +
      '<button type="button" class="marks-dock-act" onclick="setMarksModeFromDock(\'hide\')">隐藏</button></div>';
    dock.classList.remove('hidden');
  }
  function focusMarkFromDock(idx) { postToSlot(1, { type: 'DEV_MARK_FOCUS', idx: idx }); }
  function setMarksModeFromDock(mode) { postToSlot(1, { type: 'DEV_MARKS_MODE', mode: mode }); }

  function applyFloatToolbarUI() {
    var bar = document.getElementById('floatToolbar');
    var icon = document.getElementById('floatToggleIcon');
    var btn = document.getElementById('btnFloatToggle');
    if (bar) bar.classList.toggle('is-mini', floatToolbarMini);
    if (icon) icon.textContent = floatToolbarMini ? '⚙' : '›';
    if (btn) btn.title = floatToolbarMini ? '展开快捷工具条' : '收起为 Mini 悬浮球';
  }
  function initFloatToolbarState() {
    try {
      var stored = localStorage.getItem(FLOAT_TOOLBAR_MINI_KEY);
      if (stored === '0') floatToolbarMini = false;
    } catch (err) { floatToolbarMini = true; }
    applyFloatToolbarUI();
  }
  function toggleFloatToolbar(forceMini) {
    floatToolbarMini = typeof forceMini === 'boolean' ? forceMini : !floatToolbarMini;
    try { localStorage.setItem(FLOAT_TOOLBAR_MINI_KEY, floatToolbarMini ? '1' : '0'); } catch (err) {}
    applyFloatToolbarUI();
  }

  function normalizeScopeView(raw) {
    var val = String(raw || '').trim().toLowerCase();
    if (val === 'xray' || val === 'x-ray') return 'xray';
    if (val === 'p0_only' || val === 'p0' || val === 'mvp') return 'p0_only';
    if (val === 'off' || val === 'pure' || val === 'hide' || val === 'none') return 'off';
    return 'badges';
  }

  function updateScopeControlsUI() {
    var bBadges = document.getElementById('btnScopeBadges');
    var bXray = document.getElementById('btnScopeXray');
    var bP0 = document.getElementById('btnScopeP0');
    var bOff = document.getElementById('btnScopeOff');
    if (bBadges) bBadges.className = 'scope-seg-btn' + (scopeViewMode === 'badges' ? ' active' : '');
    if (bXray) bXray.className = 'scope-seg-btn' + (scopeViewMode === 'xray' ? ' active is-xray' : '');
    if (bP0) bP0.className = 'scope-seg-btn' + (scopeViewMode === 'p0_only' ? ' active is-p0' : '');
    if (bOff) bOff.className = 'scope-seg-btn' + (scopeViewMode === 'off' ? ' active' : '');

    var floatBtn = document.getElementById('btnFloatScope');
    var floatLbl = document.getElementById('floatScopeLabel');
    var label = scopeViewMode === 'xray' ? 'X-Ray' : (scopeViewMode === 'p0_only' ? '仅P0' : (scopeViewMode === 'off' ? '纯净' : '微标'));
    if (floatBtn) {
      floatBtn.classList.toggle('is-badges', scopeViewMode === 'badges');
      floatBtn.classList.toggle('is-xray', scopeViewMode === 'xray');
      floatBtn.classList.toggle('is-p0', scopeViewMode === 'p0_only');
    }
    if (floatLbl) floatLbl.textContent = label;

    var quickBtn = document.getElementById('btnQuickScope');
    var quickLbl = document.getElementById('quickScopeLabel');
    if (quickBtn) {
      quickBtn.className = 'dev-quick-btn ' + (scopeViewMode === 'xray' ? 'is-active-purple' : (scopeViewMode === 'p0_only' ? 'is-active-emerald' : 'is-purple'));
    }
    if (quickLbl) quickLbl.textContent = label;

    var hintEl = document.getElementById('scopeCountsHint');
    if (hintEl) {
      if (scopeCounts && (scopeCounts.p0 + scopeCounts.p1 + scopeCounts.reuse + scopeCounts.mock > 0)) {
        hintEl.textContent = 'P0:' + scopeCounts.p0 + ' · P1:' + scopeCounts.p1 + ' · 复用:' + scopeCounts.reuse + ' · 示意:' + scopeCounts.mock;
        hintEl.classList.remove('hidden');
      } else if (scopeViewMode === 'xray' || scopeViewMode === 'p0_only') {
        hintEl.textContent = '当前页暂无 data-scope 标记';
        hintEl.classList.remove('hidden');
      } else {
        hintEl.classList.add('hidden');
      }
    }
  }

  function syncScopeToSlot(slot) { postToSlot(slot, { type: 'DEV_SCOPE_VIEW', mode: scopeViewMode }); }
  function setScopeViewMode(mode) {
    scopeViewMode = normalizeScopeView(mode);
    if (config.globalParams && config.globalParams.scope_view) {
      if (isMetaModeActive()) { getActiveMetaParams().scope_view = scopeViewMode; pushMetaParamsToSlot1(); }
      else {
        viewports.left.params.scope_view = scopeViewMode; pushParamsToIframe(1, viewports.left);
      }
      viewports.right.params.scope_view = scopeViewMode;
      var rightIframe = document.getElementById('previewIframe2');
      if (currentMode === 'comparison' || (rightIframe && rightIframe.getAttribute('src') !== 'about:blank')) {
        pushParamsToIframe(2, viewports.right);
      }
      renderParamsPanel('single'); renderParamsPanel('left'); renderParamsPanel('right'); syncWorkbenchUrl();
    } else {
      syncScopeToSlot(1);
      syncScopeToSlot(2);
    }
    updateScopeControlsUI();
  }
  function cycleScopeViewMode() {
    setScopeViewMode(scopeViewMode === 'badges' ? 'xray' : (scopeViewMode === 'xray' ? 'p0_only' : (scopeViewMode === 'p0_only' ? 'off' : 'badges')));
  }

  function switchGuideTab(tabId) {
    activeGuideTab = tabId === 'scope' ? 'scope' : 'cheatsheet';
    document.querySelectorAll('.guide-tab-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-guide-tab') === activeGuideTab);
    });
    document.querySelectorAll('[data-guide-pane]').forEach(function (pane) {
      pane.classList.toggle('hidden', pane.getAttribute('data-guide-pane') !== activeGuideTab);
    });
  }

  function toggleGuideModal(forceState, tabId) {
    var modal = document.getElementById('guideModal');
    if (!modal) return;
    guideModalVisible = typeof forceState === 'boolean' ? forceState : !guideModalVisible;
    modal.classList.toggle('hidden', !guideModalVisible);
    if (guideModalVisible) {
      switchGuideTab(tabId || activeGuideTab || 'cheatsheet');
      var prdJump = document.getElementById('btnGuideJumpPrd');
      if (prdJump) prdJump.classList.toggle('hidden', !prdPage);
      var bpJump = document.getElementById('btnGuideJumpBlueprint');
      if (bpJump) bpJump.classList.toggle('hidden', !blueprintPage);
    }
  }

  function handleMetaBridgeReady(modeName, metaPage, incomingData, incomingScope, slot) {
    if (currentMode !== modeName) {
      clearActiveScenario();
      currentMode = modeName;
      document.getElementById('devGrid').classList.remove('comparison-mode');
      document.getElementById('iframeContainer2').classList.add('hidden');
      updateSingleDeviceVisibility(); updateModeButtons(); renderPagesList('single'); loadPageNotes(metaPage.file);
      var stEl = document.getElementById('deviceSimStatus');
      if (stEl) stEl.textContent = modeName === 'prd' ? '📄 Living PRD (全宽无设备壳)' : '⑂ Blueprint (全宽无设备壳)';
      applyDeviceConfig('iframeContainer1', viewports.left.device);
    }
    var incomingMetaParams = incomingData.params || {};
    var sanitized = sanitizeParamsForPage(metaPage, incomingMetaParams);
    var metaDefs = getMergedParamDefs(metaPage);
    var hadInvalidMeta = Object.keys(metaDefs).some(function (k) {
      return incomingMetaParams[k] !== undefined && !isValidParamValue(metaDefs[k], incomingMetaParams[k]);
    });
    if (modeName === 'prd') prdParams = sanitized; else blueprintParams = sanitized;
    renderParamsPanel('single'); syncWorkbenchUrl();
    if (hadInvalidMeta) pushMetaParamsToSlot1();
    if (slot === 1 && incomingScope) { scopeViewMode = normalizeScopeView(incomingScope); updateScopeControlsUI(); }
    else if (scopeViewMode !== 'badges') syncScopeToSlot(slot);
    var insp = window.__PROTO_DEV_INSPECT__;
    if (insp && insp.isModeEnabled()) insp.syncSlot(slot);
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return;
    var data = event && event.data;
    if (!data || typeof data !== 'object' || !data.type) return;
    var iframe1 = document.getElementById('previewIframe1');
    var iframe2 = document.getElementById('previewIframe2');
    var slot = iframe1 && event.source === iframe1.contentWindow ? 1 : (iframe2 && event.source === iframe2.contentWindow ? 2 : null);
    if (!slot) return;

    if (data.type === 'DEV_TOGGLE_GUIDE') { toggleGuideModal(); return; }
    if (data.type === 'DEV_OPEN_SCENARIO') { if (data.scenarioId) applyScenario(data.scenarioId); return; }
    if (data.type === 'DEV_OPEN_PRD') { if (prdPage) setPrdView(false, data.hash || ''); return; }
    if (data.type === 'DEV_SET_SCOPE_VIEW') { setScopeViewMode(data.mode); return; }
    if (data.type === 'DEV_SCOPE_SYNC') {
      if (slot === 1) { scopeViewMode = normalizeScopeView(data.mode); scopeCounts = data.counts || null; updateScopeControlsUI(); }
      return;
    }
    if (data.type === 'DEV_MARKS_SYNC') {
      if (slot === 1) {
        marksDockState = { mode: data.mode || 'show', activeIdx: typeof data.activeIdx === 'number' ? data.activeIdx : -1, items: Array.isArray(data.items) ? data.items : [] };
        renderMarksDock();
      }
      return;
    }

    var insp = window.__PROTO_DEV_INSPECT__;
    if (insp && insp.handleMessage && insp.handleMessage(data, slot)) return;
    if (data.type !== 'DEV_BRIDGE_READY' && data.type !== 'DEV_STATE_SYNC') return;

    var vpKey = slot === 2 ? 'right' : 'left';
    var incoming = data.params || {};
    var incomingScope = incoming.scope_view || (incoming.scope === 'p0' ? 'p0_only' : (incoming.scope === 'xray' ? 'xray' : ''));

    if (data.type === 'DEV_BRIDGE_READY') {
      bridgeReady[slot] = true;
      var navigatedPage = getPageByPathname(data.pathname);
      if (slot === 1 && navigatedPage && navigatedPage === prdPage) { handleMetaBridgeReady('prd', prdPage, data, incomingScope, slot); return; }
      if (slot === 1 && navigatedPage && navigatedPage === blueprintPage) { handleMetaBridgeReady('blueprint', blueprintPage, data, incomingScope, slot); return; }
      if (navigatedPage && navigatedPage !== prdPage && navigatedPage !== blueprintPage) {
        var leftLeftMeta = vpKey === 'left' && isMetaModeActive();
        if (leftLeftMeta || navigatedPage.id !== viewports[vpKey].pageId) {
          clearActiveScenario();
          if (leftLeftMeta) {
            currentMode = 'single'; updateSingleDeviceVisibility(); updateModeButtons();
            updateDeviceStatus(viewports.left.device); applyDeviceConfig('iframeContainer1', viewports.left.device);
          }
          viewports[vpKey].pageId = navigatedPage.id;
          viewports[vpKey].params = sanitizeParamsForPage(navigatedPage, data.params || {});
          if (vpKey === 'left') {
            renderPagesList('single'); renderPagesList('left'); loadPageNotes(navigatedPage.file);
            if (leftLeftMeta) pushParamsToIframe(1, viewports.left);
          } else renderPagesList('right');
        }
      }
      if (slot === 1 && incomingScope) { scopeViewMode = normalizeScopeView(incomingScope); updateScopeControlsUI(); }
      else if (!incomingScope && scopeViewMode !== 'badges') syncScopeToSlot(slot);
      if (insp && insp.isModeEnabled()) insp.syncSlot(slot);
    }

    var useMetaSync = slot === 1 && isMetaModeActive();
    var currentPage = useMetaSync ? getActiveMetaPage() : getPageById(viewports[vpKey].pageId);
    var targetParamsObj = useMetaSync ? getActiveMetaParams() : viewports[vpKey].params;
    var defs = getMergedParamDefs(currentPage);
    var changed = false;
    var hadInvalidIncoming = false;
    Object.keys(defs).forEach(function (k) {
      if (incoming[k] === undefined) return;
      if (!isValidParamValue(defs[k], incoming[k])) {
        hadInvalidIncoming = true;
        return;
      }
      if (String(incoming[k]) !== String(targetParamsObj[k])) {
        targetParamsObj[k] = String(incoming[k]);
        changed = true;
      }
    });
    if (slot === 1 && incomingScope) { scopeViewMode = normalizeScopeView(incomingScope); updateScopeControlsUI(); }
    if (changed && data.type === 'DEV_STATE_SYNC') {
      if (useMetaSync && !data.revealingAnchor) metaHash = '';
      clearActiveScenario();
    }
    if (changed || data.type === 'DEV_BRIDGE_READY') {
      if (vpKey === 'left') { renderParamsPanel('single'); if (!useMetaSync) renderParamsPanel('left'); syncWorkbenchUrl(); }
      else renderParamsPanel('right');
    }
    if (data.type === 'DEV_BRIDGE_READY' && hadInvalidIncoming) {
      if (useMetaSync) pushMetaParamsToSlot1();
      else pushParamsToIframe(slot, viewports[vpKey]);
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    initFloatToolbarState();
    initStateFromConfigAndUrl();
    var prdBtn = document.getElementById('btnPrdView');
    var bpBtn = document.getElementById('btnBlueprintView');
    if (!prdPage && prdBtn) prdBtn.classList.add('hidden');
    if (!blueprintPage && bpBtn) bpBtn.classList.add('hidden');
    if (Boolean(prdPage) !== Boolean(blueprintPage)) {
      if (prdPage && prdBtn) prdBtn.classList.add('col-span-2');
      if (blueprintPage && bpBtn) bpBtn.classList.add('col-span-2');
    }
    renderBrandHeader(); renderScenariosPanel();
    renderDevicesList('single'); renderDevicesList('left'); renderDevicesList('right');
    renderPagesList('single'); renderPagesList('left'); renderPagesList('right');
    renderParamsPanel('single'); renderParamsPanel('left'); renderParamsPanel('right');

    var searchInput = document.getElementById('singlePageSearch');
    if (searchInput) {
      searchInput.addEventListener('input', function () { pageSearchQuery = searchInput.value || ''; renderPagesList('single'); });
    }
    updateDeviceStatus(viewports.left.device);
    loadPageNotes(getActiveSinglePage().file);
    updateTimestamp();

    if (currentMode === 'prd' && prdPage) setPrdView(true, metaHash);
    else if (currentMode === 'blueprint' && blueprintPage) setBlueprintView(true, metaHash);
    else if (currentMode === 'comparison') { setComparisonView(); loadIframeForSlot(1, viewports.left); loadIframeForSlot(2, viewports.right); }
    else { setSingleView(true); loadIframeForSlot(1, viewports.left); }

    var insp = window.__PROTO_DEV_INSPECT__;
    if (insp && insp.init) insp.init();
  });

  function handleShortcut(e) {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229) return;
    var target = e.composedPath()[0] || e.target;
    var isTyping = target && (target.isContentEditable || (target.closest &&
      target.closest('input, textarea, select, [role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"]')));
    var insp = window.__PROTO_DEV_INSPECT__;
    if (e.key === 'Escape') {
      if (guideModalVisible) { e.preventDefault(); toggleGuideModal(false); }
      else if (insp && insp.isModeEnabled()) {
        if (isTyping && target.blur) target.blur();
        else { e.preventDefault(); insp.toggleMode(false); }
      }
      return;
    }
    if (isTyping || e.altKey) return;

    var key = e.key.toLowerCase();
    var command = e.ctrlKey || e.metaKey;
    var action;
    if (key === 'n' && !e.shiftKey) action = toggleNotes;
    else if (!command && (key === '?' || (key === 'g' && !e.shiftKey))) action = toggleGuideModal;
    else if (!command && key === 's') action = cycleScopeViewMode;
    else if (insp && ((!command && key === 'i') || (command && e.shiftKey && key === 'c'))) action = insp.toggleMode;
    if (action) {
      e.preventDefault();
      action();
    }
  }

  document.addEventListener('keydown', handleShortcut);

  function copyTextWithFlash(text, btn, flashHtml, onDone) {
    var done = function () {
      if (btn) {
        if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
        clearTimeout(btn._flashTimer);
        btn.innerHTML = flashHtml || '✓ 已复制';
        btn._flashTimer = setTimeout(function () { if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml; }, 1200);
      }
      if (typeof onDone === 'function') onDone();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopyText(text, done); });
    } else fallbackCopyText(text, done);
  }

  function fallbackCopyText(text, onSuccess) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
      if (onSuccess) onSuccess();
    } catch (err) { window.prompt('复制以下内容给 Agent:', text); }
  }

  function silentCopyTextInParent(text, onResult) {
    var payload = String(text || '');
    var finish = function (ok) { if (typeof onResult === 'function') onResult(Boolean(ok)); };
    var fallback = function () {
      var ok = false;
      var prevActive = document.activeElement;
      try {
        var ta = document.createElement('textarea');
        ta.value = payload; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        if (ta.setSelectionRange) ta.setSelectionRange(0, payload.length);
        ok = Boolean(document.execCommand && document.execCommand('copy'));
        document.body.removeChild(ta);
        if (prevActive && typeof prevActive.focus === 'function') { try { prevActive.focus({ preventScroll: true }); } catch (e2) {} }
      } catch (err) { ok = false; }
      finish(ok);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(function () { finish(true); }).catch(fallback);
      return;
    }
    fallback();
  }

  window.__PROTO_DEV_SHELL__ = {
    config: config, viewports: viewports, scenariosList: scenariosList,
    escapeHtml: escapeHtml, postToSlot: postToSlot, handleShortcut: handleShortcut,
    getPageById: getPageById, getPageByFile: getPageByFile, getPageByPathname: getPageByPathname, getDeviceById: getDeviceById,
    isPrdActive: isPrdActive, isBlueprintActive: isBlueprintActive,
    getPrdPage: function () { return prdPage; }, getBlueprintPage: function () { return blueprintPage; },
    getPrdParams: function () { return prdParams; }, getBlueprintParams: function () { return blueprintParams; },
    getCurrentMode: function () { return currentMode; }, getActiveScenarioId: function () { return activeScenarioId; },
    isNotesVisible: function () { return notesVisible; }, hideNotes: function () { notesVisible = false; var np = document.getElementById('notesPanel'); if (np) np.classList.add('translate-y-full'); },
    copyTextWithFlash: copyTextWithFlash, silentCopyTextInParent: silentCopyTextInParent
  };

  window.setSingleView = setSingleView; window.setComparisonView = setComparisonView;
  window.setPrdView = setPrdView; window.setBlueprintView = setBlueprintView;
  window.syncLeftToRight = syncLeftToRight; window.setDevice = setDevice;
  window.resetParams = resetParams; window.stepScenario = stepScenario;
  window.zoomIn = zoomIn; window.zoomOut = zoomOut;
  window.toggleFloatToolbar = toggleFloatToolbar;
  window.focusMarkFromDock = focusMarkFromDock; window.setMarksModeFromDock = setMarksModeFromDock;
  window.refreshIframe = refreshIframe; window.copyShareUrl = copyShareUrl;
  window.toggleNotes = toggleNotes; window.saveNotes = saveNotes; window.clearNotes = clearNotes;
  window.visitLiveSite = visitLiveSite; window.toggleGuideModal = toggleGuideModal; window.switchGuideTab = switchGuideTab;
  window.setScopeViewMode = setScopeViewMode; window.cycleScopeViewMode = cycleScopeViewMode;
})();

(function (global) {
  'use strict';

  var RUNTIME_BASE = '../_runtime/';
  var runtimeRevision = '';
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
    var runtimeScript = new URL(document.currentScript.src);
    RUNTIME_BASE = new URL('.', runtimeScript).href;
    runtimeRevision = runtimeScript.search;
  }

  var listeners = [];
  var slots = {};
  var isReadySent = false;
  var dialogOpenSeq = 0;

  var plugins = {};
  var pluginCallbacks = {};
  var pluginLoading = {};

  function getScopeKey() {
    var pagePath = (global.location && global.location.pathname) ? global.location.pathname : '/';
    var slot = global.name || 'standalone';
    return 'proto_dev_params::' + pagePath + '::' + slot;
  }

  function readSessionParams() {
    try {
      if (!global.sessionStorage) return {};
      var raw = global.sessionStorage.getItem(getScopeKey());
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function writeSessionParams(paramsObj) {
    try {
      if (!global.sessionStorage) return;
      global.sessionStorage.setItem(getScopeKey(), JSON.stringify(paramsObj || {}));
    } catch (err) {
      // Ignore storage quota or security restrictions
    }
  }

  function parseSearch(search) {
    var result = {};
    var str = search !== undefined ? search : (global.location ? global.location.search : '');
    var params = new URLSearchParams(str || '');
    params.forEach(function (value, key) {
      if (key === '_r') return;
      result[key] = value;
    });
    return result;
  }

  function getParams(defaults) {
    var merged = {};
    if (defaults && typeof defaults === 'object') {
      Object.keys(defaults).forEach(function (key) {
        merged[key] = defaults[key];
      });
    }
    var session = readSessionParams();
    Object.keys(session).forEach(function (key) {
      if (session[key] !== undefined && session[key] !== null && session[key] !== '') {
        merged[key] = session[key];
      }
    });
    var current = parseSearch(global.location ? global.location.search : '');
    Object.keys(current).forEach(function (key) {
      merged[key] = current[key];
    });
    return merged;
  }

  function getDevice() {
    var current = getParams();
    return {
      device: current.dev_device || 'desktop',
      ua: current.dev_ua || 'MacIntel'
    };
  }

  function buildSearchString(nextParams) {
    var searchParams = new URLSearchParams();
    Object.keys(nextParams || {}).forEach(function (key) {
      if (key === '_r') return;
      var val = nextParams[key];
      if (val !== undefined && val !== null && val !== '') {
        searchParams.set(key, String(val));
      }
    });
    var qs = searchParams.toString();
    return qs ? '?' + qs : '';
  }

  function updateUrlParams(partialParams, replaceAll) {
    var curSearch = global.location ? global.location.search : '';
    var base = replaceAll ? {} : parseSearch(curSearch);
    if (replaceAll) {
      var existing = parseSearch(curSearch);
      if (existing.dev_device) base.dev_device = existing.dev_device;
      if (existing.dev_ua) base.dev_ua = existing.dev_ua;
      if (existing.dev_context) base.dev_context = existing.dev_context;
    }
    Object.keys(partialParams || {}).forEach(function (key) {
      if (key === '_r') return;
      var val = partialParams[key];
      if (val === undefined || val === null || val === '') {
        delete base[key];
      } else {
        base[key] = String(val);
      }
    });
    writeSessionParams(base);
    var nextSearch = buildSearchString(base);
    if (global.location && global.history && typeof global.history.replaceState === 'function') {
      var nextUrl = global.location.pathname + nextSearch + (global.location.hash || '');
      try {
        global.history.replaceState(null, '', nextUrl);
      } catch (err) {
        // Ignore history errors in restricted environments
      }
    }
    return base;
  }

  function postToParent(payload) {
    if (global.parent && global.parent !== global) {
      try {
        global.parent.postMessage(payload, global.location.origin);
      } catch (err) {
        // Ignore cross-origin postMessage restrictions
      }
    }
  }

  function getCurrentFilename() {
    var path = (global.location && global.location.pathname) || '';
    var parts = path.split('/');
    return parts[parts.length - 1] || 'index.html';
  }

  function notifyBridgeReady() {
    if (isReadySent) return;
    isReadySent = true;
    var urlParams = parseSearch(global.location ? global.location.search : '');
    if (Object.keys(urlParams).length > 0) {
      writeSessionParams(urlParams);
    }
    postToParent({
      type: 'DEV_BRIDGE_READY',
      pathname: global.location ? global.location.pathname : '',
      hash: global.location ? global.location.hash : '',
      filename: getCurrentFilename(),
      params: getParams()
    });
  }

  function escHtml(str) {
    return String(str === undefined || str === null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c];
    });
  }

  function readStore(key, fallback) {
    try {
      if (!global.sessionStorage || !key) return fallback;
      var raw = global.sessionStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try {
      if (!global.sessionStorage || !key) return false;
      global.sessionStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function createDemoStore(namespace) {
    var workbench = getParentWorkbench();
    var key = 'proto_dev_demo::' + (workbench ? workbench.location.pathname : new URL('.', global.location.href).pathname) +
      '::' + (workbench ? global.name : 'standalone') + '::' + namespace;
    var context = new URLSearchParams(global.location.search).get('dev_context') || '';
    var local;
    return {
      read: function () {
        var stored = local || readStore(key, null);
        return stored && stored.context === context ? stored.data : {};
      },
      write: function (data) {
        var value = { context: context, data: data };
        local = writeStore(key, value) ? null : value;
      }
    };
  }

  function mountSlotElement(el, context) {
    if (!el || !el.getAttribute) return;
    var name = el.getAttribute('data-proto-slot');
    if (!name || !Object.prototype.hasOwnProperty.call(slots, name)) return;
    var entry = slots[name];
    var renderer = entry && typeof entry === 'object' && !Array.isArray(entry) && 'render' in entry
      ? entry.render
      : entry;
    var afterMount = entry && typeof entry === 'object' && !Array.isArray(entry) && typeof entry.afterMount === 'function'
      ? entry.afterMount
      : null;
    var params = getParams();
    var ctx = Object.assign({ element: el, slot: name }, context || {});
    var html = typeof renderer === 'function'
      ? renderer(params, ctx)
      : renderer;
    if (typeof html === 'string') {
      el.innerHTML = html;
      el.setAttribute('data-proto-mounted', 'true');
      if (afterMount) afterMount(el, params, ctx);
    }
  }

  function mountSlots(context) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    document.querySelectorAll('[data-proto-slot]').forEach(function (el) {
      mountSlotElement(el, context);
    });
  }

  function mountReactiveSlots(meta) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    document.querySelectorAll('[data-proto-slot]').forEach(function (el) {
      if (!el.getAttribute('data-proto-mounted') || el.getAttribute('data-proto-reactive') === 'true') {
        mountSlotElement(el, meta);
      }
    });
  }

  function registerSlot(name, rendererOrSpec, afterMount) {
    if (!name) return;
    if (rendererOrSpec && typeof rendererOrSpec === 'object' && !Array.isArray(rendererOrSpec)) {
      slots[name] = {
        render: rendererOrSpec.render,
        afterMount: typeof rendererOrSpec.afterMount === 'function' ? rendererOrSpec.afterMount : afterMount
      };
    } else {
      slots[name] = {
        render: rendererOrSpec,
        afterMount: typeof afterMount === 'function' ? afterMount : null
      };
    }
    if (typeof document !== 'undefined' && document.readyState !== 'loading') {
      document.querySelectorAll('[data-proto-slot="' + name + '"]').forEach(function (el) {
        mountSlotElement(el, { initial: true, source: 'register' });
      });
    }
  }

  function matchWhenExpr(expr, params) {
    if (!expr) return true;
    var p = params || {};
    var clauses = String(expr).split(';');
    for (var i = 0; i < clauses.length; i++) {
      var clause = clauses[i].trim();
      if (!clause) continue;
      var eqIdx = clause.indexOf('=');
      if (eqIdx < 0) continue;
      var key = clause.slice(0, eqIdx).trim();
      var rhs = clause.slice(eqIdx + 1).trim();
      var curVal = p[key] !== undefined && p[key] !== null ? String(p[key]) : '';
      var negate = rhs.charAt(0) === '!';
      var allowed = (negate ? rhs.slice(1) : rhs).split(',').map(function (s) { return s.trim(); });
      var hit = allowed.indexOf(curVal) >= 0;
      if (negate ? hit : !hit) return false;
    }
    return true;
  }

  function isElementRenderable(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function getActiveOpenDialog() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return null;
    var dialogs = document.querySelectorAll('dialog[open]');
    if (!dialogs || !dialogs.length) return null;
    var best = null;
    var bestSeq = -1;
    for (var i = 0; i < dialogs.length; i++) {
      var dlg = dialogs[i];
      if (!isElementRenderable(dlg)) continue;
      var seq = typeof dlg._protoOpenSeq === 'number' ? dlg._protoOpenSeq : 0;
      if (!best || seq >= bestSeq) {
        best = dlg;
        bestSeq = seq;
      }
    }
    return best;
  }

  function isInspectEnabled() {
    return Boolean(plugins.inspect && typeof plugins.inspect.isEnabled === 'function' && plugins.inspect.isEnabled());
  }

  function collectDefaultsFromListeners() {
    var combined = {};
    listeners.forEach(function (entry) {
      Object.keys(entry.defaults || {}).forEach(function (k) {
        if (combined[k] === undefined) combined[k] = entry.defaults[k];
      });
    });
    return combined;
  }

  function loadPlugin(name, onReady) {
    if (plugins[name]) {
      if (typeof onReady === 'function') onReady(plugins[name]);
      return;
    }
    if (!pluginCallbacks[name]) pluginCallbacks[name] = [];
    if (typeof onReady === 'function') pluginCallbacks[name].push(onReady);
    if (pluginLoading[name] || typeof document === 'undefined' || !document.head) return;
    pluginLoading[name] = true;
    var sc = document.createElement('script');
    sc.src = RUNTIME_BASE + 'bridge-' + name + '.js' + runtimeRevision;
    sc.async = true;
    sc.onerror = function () {
      pluginLoading[name] = false;
    };
    document.head.appendChild(sc);
  }

  function registerPlugin(name, api) {
    plugins[name] = api || {};
    pluginLoading[name] = false;
    var queued = pluginCallbacks[name] || [];
    pluginCallbacks[name] = [];
    queued.forEach(function (cb) {
      try {
        cb(plugins[name]);
      } catch (err) {
        console.error('[ProtoDevBridge] plugin callback error (' + name + '):', err);
      }
    });
  }

  function applyWireframeDirectives(params) {
    if (typeof document === 'undefined' || !document.body) return;
    var merged = params || getParams(collectDefaultsFromListeners());
    document.body.classList.toggle('hide-notes', merged.notes === 'hide');

    document.querySelectorAll('[data-wf-when]').forEach(function (el) {
      var matched = matchWhenExpr(el.getAttribute('data-wf-when'), merged);
      el.hidden = !matched;
    });

    if (plugins.scope && typeof plugins.scope.applyDirectives === 'function') {
      plugins.scope.applyDirectives(merged);
    } else if (document.querySelector('[data-scope], [data-scope-for]')) {
      document.querySelectorAll('[data-scope-for="p0"]').forEach(function (el) {
        el.hidden = true;
      });
      loadPlugin('scope', function (api) {
        if (api.applyDirectives) api.applyDirectives(getParams(collectDefaultsFromListeners()));
        if (api.scheduleRefresh) api.scheduleRefresh();
      });
    }

    document.querySelectorAll('[data-wf-set]').forEach(function (el) {
      var expr = el.getAttribute('data-wf-set') || '';
      var eqIdx = expr.indexOf('=');
      if (eqIdx < 0) return;
      var key = expr.slice(0, eqIdx).trim();
      var val = expr.slice(eqIdx + 1).trim();
      var isActive = String(merged[key] || '') === val;
      el.classList.toggle('on', isActive);
      if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
        el.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      }
    });

    scheduleScopeRefresh();
    scheduleMarkRefresh();
    scheduleDiagramRefresh();
  }

  function scheduleMarkRefresh() {
    if (plugins.marks && typeof plugins.marks.scheduleRefresh === 'function') {
      plugins.marks.scheduleRefresh();
      return;
    }
    if (typeof document === 'undefined' || !document.querySelector) return;
    var merged = getParams(collectDefaultsFromListeners());
    if (merged.notes !== 'hide' && (document.querySelector('[data-mark]') || (!global.parent || global.parent === global) && document.querySelector('[data-scope]'))) {
      loadPlugin('marks', function (api) {
        if (api.scheduleRefresh) api.scheduleRefresh();
      });
    }
  }

  function scheduleScopeRefresh() {
    if (plugins.scope && typeof plugins.scope.scheduleRefresh === 'function') {
      plugins.scope.scheduleRefresh();
      return;
    }
    if (typeof document !== 'undefined' && document.querySelector && document.querySelector('[data-scope], [data-scope-for]')) {
      loadPlugin('scope', function (api) {
        if (api.applyDirectives) api.applyDirectives(getParams(collectDefaultsFromListeners()));
        if (api.scheduleRefresh) api.scheduleRefresh();
      });
    }
  }

  function scheduleDiagramRefresh() {
    if (plugins.mermaid && typeof plugins.mermaid.scheduleRefresh === 'function') {
      plugins.mermaid.scheduleRefresh();
      return;
    }
    if (typeof document !== 'undefined' && document.querySelector && document.querySelector('.mermaid')) {
      loadPlugin('mermaid', function (api) {
        if (api.scheduleRefresh) api.scheduleRefresh();
      });
    }
  }

  function setScopeViewMode(mode, syncParamIfConfigured) {
    if (syncParamIfConfigured && getParentWorkbench()) {
      postToParent({ type: 'DEV_SET_SCOPE_VIEW', mode: mode });
      return;
    }
    if (plugins.scope && typeof plugins.scope.setMode === 'function') {
      plugins.scope.setMode(mode, syncParamIfConfigured);
      return;
    }
    loadPlugin('scope', function (api) {
      if (api.setMode) api.setMode(mode, syncParamIfConfigured);
    });
  }

  function getEffectiveScopeMode(params) {
    if (plugins.scope && typeof plugins.scope.getMode === 'function') {
      return plugins.scope.getMode(params);
    }
    var p = params || getParams(collectDefaultsFromListeners());
    var raw = String(p.scope_view || p.scope || '').trim().toLowerCase();
    if (raw === 'xray' || raw === 'x-ray') return 'xray';
    if (raw === 'p0_only' || raw === 'p0' || raw === 'mvp') return 'p0_only';
    if (raw === 'off' || raw === 'pure' || raw === 'hide' || raw === 'none') return 'off';
    return 'badges';
  }

  function showToast(msg) {
    if (typeof document === 'undefined' || !document.body || !msg) return;
    var host = document.getElementById('wf-toast-box');
    if (!host) {
      host = document.createElement('div');
      host.id = 'wf-toast-box';
      document.body.appendChild(host);
    }
    var item = document.createElement('div');
    item.className = 'wf-toast-msg';
    item.textContent = '[操作反馈] ' + msg;
    host.appendChild(item);
    setTimeout(function () { item.remove(); }, 1800);
  }

  function emitChange(meta) {
    mountReactiveSlots(meta);
    applyWireframeDirectives(getParams(collectDefaultsFromListeners()));
    listeners.forEach(function (entry) {
      var merged = getParams(entry.defaults);
      try {
        entry.callback(merged, meta);
      } catch (err) {
        console.error('[ProtoDevBridge] callback error:', err);
      }
    });
    scheduleMarkRefresh();
  }

  function onParamsChange(callback, defaults) {
    if (typeof callback !== 'function') return function () {};
    var entry = { callback: callback, defaults: defaults || {} };
    listeners.push(entry);

    var invokeInitial = function () {
      var merged = getParams(entry.defaults);
      mountReactiveSlots({ initial: true, source: 'url' });
      applyWireframeDirectives(merged);
      try {
        callback(merged, { initial: true, source: 'url' });
      } catch (err) {
        console.error('[ProtoDevBridge] initial callback error:', err);
      }
      scheduleMarkRefresh();
      notifyBridgeReady();
    };

    if (typeof document === 'undefined' || document.readyState !== 'loading') {
      invokeInitial();
    } else {
      document.addEventListener('DOMContentLoaded', invokeInitial, { once: true });
    }

    return function unsubscribe() {
      listeners = listeners.filter(function (item) {
        return item !== entry;
      });
    };
  }

  function notifyStateChange(partialParams, source) {
    var updated = updateUrlParams(partialParams, false);
    postToParent({
      type: 'DEV_STATE_SYNC',
      revealingAnchor: source === 'anchor',
      params: partialParams || {},
      allParams: updated,
      pathname: global.location ? global.location.pathname : '',
      filename: getCurrentFilename()
    });
    emitChange({ initial: false, source: source || 'page' });
  }

  var CROSS_PAGE_CARRY_KEYS = {
    dev_device: 1,
    dev_ua: 1,
    dev_context: 1,
    notes: 1,
    scope_view: 1,
    scope: 1
  };

  function getParentWorkbench() {
    try {
      return global.parent !== global && global.parent.__PROTO_DEV_SHELL__ ? global.parent : null;
    } catch (err) {
      return null;
    }
  }

  function buildNavigationUrl(targetUrl, extraParams) {
    var target = new URL(targetUrl, global.location.href);
    if (target.origin !== global.location.origin) return target.href;
    var current = getParams();
    var isSamePage = target.pathname === global.location.pathname;
    var workbench = getParentWorkbench();
    var shell = workbench && workbench.__PROTO_DEV_SHELL__;
    var globalParams = (shell && shell.config.globalParams) || {};
    var shared = shell && shell.sharedReviewParams
      ? shell.sharedReviewParams(shell.getPageByPathname(global.location.pathname), shell.getPageByPathname(target.pathname), current)
      : {};
    var targetSearch = target.searchParams;

    Object.keys(current).forEach(function (key) {
      if (!isSamePage && !Object.hasOwn(CROSS_PAGE_CARRY_KEYS, key) && !Object.hasOwn(globalParams, key) && !Object.hasOwn(shared, key)) return;
      if (!targetSearch.has(key) && current[key] !== undefined && current[key] !== '') {
        targetSearch.set(key, String(current[key]));
      }
    });

    if (extraParams && typeof extraParams === 'object') {
      Object.keys(extraParams).forEach(function (key) {
        var val = extraParams[key];
        if (val === undefined || val === null || val === '') {
          targetSearch.delete(key);
        } else {
          targetSearch.set(key, String(val));
        }
      });
    }

    return target.href;
  }

  function navigateWithDevParams(targetUrl, extraParams) {
    if (global.location) {
      global.location.href = buildNavigationUrl(targetUrl, extraParams);
    }
  }

  function setupLinkInterception() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('click', function (event) {
      if (isInspectEnabled()) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var target = event.target;
      var anchor = target && target.closest ? target.closest('a[href]') : null;
      if (!anchor || anchor.hasAttribute('data-wf-scenario')) return;
      if (anchor.hasAttribute('download') || anchor.hasAttribute('data-proto-no-intercept')) return;
      var targetAttr = anchor.getAttribute('target');
      if (targetAttr && targetAttr !== '_self') return;

      var rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.charAt(0) === '#') return;
      if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(rawHref)) return;

      try {
        var resolved = new URL(rawHref, global.location.href);
        if (resolved.origin !== global.location.origin) return;
        if (/\/dev\.html$/i.test(resolved.pathname)) return;
        if (resolved.pathname === global.location.pathname && resolved.hash && !resolved.search) return;

        var workbench = getParentWorkbench();
        var prototypeDir = new URL('.', (workbench || global).location.href).pathname;
        if (resolved.pathname.indexOf(prototypeDir) !== 0) return;

        event.preventDefault();
        navigateWithDevParams(resolved.href);
      } catch (err) {
        // Ignore invalid URLs
      }
    });
  }

  // Let a filtered document declare which state reveals a deep-linked section.
  function revealAnchor() {
    if (!global.location.hash) return;
    var id;
    try { id = decodeURIComponent(global.location.hash.slice(1)); } catch (err) { return; }
    var target = document.getElementById(id);
    if (!target) return;
    var patch = {};
    for (var el = target; el; el = el.parentElement) {
      if (!el.hidden || !el.hasAttribute('data-wf-reveal')) continue;
      el.getAttribute('data-wf-reveal').split(';').forEach(function (clause) {
        var idx = clause.indexOf('=');
        var key = clause.slice(0, idx).trim();
        var value = clause.slice(idx + 1).trim();
        if (idx > 0 && key && value) patch[key] = value;
      });
    }
    if (Object.keys(patch).length) notifyStateChange(patch, 'anchor');
    if (!target.closest('[hidden]')) target.scrollIntoView({ block: 'start' });
  }

  function setupWireframeInteractions() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('click', function (event) {
      if (isInspectEnabled()) return;
      var target = event.target;
      if (!target || !target.closest) return;
      var setter = target.closest('[data-wf-set]');
      if (setter) {
        var expr = setter.getAttribute('data-wf-set') || '';
        var eqIdx = expr.indexOf('=');
        if (eqIdx > 0) {
          var key = expr.slice(0, eqIdx).trim();
          var val = expr.slice(eqIdx + 1).trim();
          var patch = {};
          patch[key] = val;
          notifyStateChange(patch);
        }
      }
      var toaster = target.closest('[data-wf-toast]');
      if (toaster) {
        showToast(toaster.getAttribute('data-wf-toast'));
      }
      var scenarioBtn = target.closest('[data-wf-scenario]');
      if (scenarioBtn) {
        var scId = scenarioBtn.getAttribute('data-wf-scenario');
        if (scId && getParentWorkbench()) {
          event.preventDefault();
          postToParent({ type: 'DEV_OPEN_SCENARIO', scenarioId: scId });
        }
      }
      if (plugins.marks && typeof plugins.marks.onDocClick === 'function') {
        plugins.marks.onDocClick(target);
      }
      if (plugins.scope && typeof plugins.scope.onDocClick === 'function') {
        plugins.scope.onDocClick(target);
      }
    });

    document.addEventListener('toggle', function () {
      scheduleScopeRefresh();
      scheduleMarkRefresh();
      scheduleDiagramRefresh();
    }, true);

    function handleDialogStateTransition() {
      if (plugins.scope && typeof plugins.scope.onDialogTransition === 'function') plugins.scope.onDialogTransition();
      if (plugins.marks && typeof plugins.marks.onDialogTransition === 'function') plugins.marks.onDialogTransition();
      scheduleScopeRefresh();
      scheduleMarkRefresh();
      if (plugins.inspect && typeof plugins.inspect.onLayoutDirty === 'function') plugins.inspect.onLayoutDirty();
    }

    if (global.HTMLDialogElement && global.HTMLDialogElement.prototype && !global.HTMLDialogElement.prototype._protoPatched) {
      global.HTMLDialogElement.prototype._protoPatched = true;
      var origShowModal = global.HTMLDialogElement.prototype.showModal;
      var origShow = global.HTMLDialogElement.prototype.show;
      var origClose = global.HTMLDialogElement.prototype.close;
      if (typeof origShowModal === 'function') {
        global.HTMLDialogElement.prototype.showModal = function () {
          this._protoOpenSeq = ++dialogOpenSeq;
          var res = origShowModal.apply(this, arguments);
          handleDialogStateTransition();
          return res;
        };
      }
      if (typeof origShow === 'function') {
        global.HTMLDialogElement.prototype.show = function () {
          this._protoOpenSeq = ++dialogOpenSeq;
          var res = origShow.apply(this, arguments);
          handleDialogStateTransition();
          return res;
        };
      }
      if (typeof origClose === 'function') {
        global.HTMLDialogElement.prototype.close = function () {
          var res = origClose.apply(this, arguments);
          handleDialogStateTransition();
          return res;
        };
      }
    }

    document.addEventListener('close', function (e) {
      if (e && e.target && e.target.tagName === 'DIALOG') handleDialogStateTransition();
    }, true);

    if (typeof global.MutationObserver === 'function' && document.documentElement) {
      var visObserver = new global.MutationObserver(function (mutations) {
        var dirtyVis = false;
        var dirtyDlgOpen = false;
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          var tgt = m.target;
          if (!tgt || !tgt.closest) continue;
          if (tgt.closest('#proto-scope-layer, #proto-marks-layer, #proto-inspect-layer')) continue;
          if (m.attributeName === 'open' && tgt.tagName === 'DIALOG') {
            if (tgt.hasAttribute('open')) tgt._protoOpenSeq = ++dialogOpenSeq;
            dirtyDlgOpen = true;
          } else if (m.attributeName === 'hidden') {
            dirtyVis = true;
          }
        }
        if (dirtyDlgOpen) handleDialogStateTransition();
        else if (dirtyVis) {
          scheduleScopeRefresh();
          scheduleMarkRefresh();
        }
      });
      visObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
    }

    global.addEventListener('scroll', function () {
      scheduleScopeRefresh();
      scheduleMarkRefresh();
    }, true);

    global.addEventListener('resize', function () {
      scheduleScopeRefresh();
      scheduleMarkRefresh();
    });

    global.addEventListener('keydown', function (e) {
      var workbench = getParentWorkbench();
      if (workbench && workbench.__PROTO_DEV_SHELL__.handleShortcut) {
        workbench.__PROTO_DEV_SHELL__.handleShortcut(e);
        return;
      }
      if (e.defaultPrevented || e.repeat || e.isComposing || e.keyCode === 229) return;
      var tag = e.target && e.target.tagName;
      var isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        postToParent({ type: 'DEV_TOGGLE_GUIDE' });
        return;
      }
      if (!isTyping && ((e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key && e.key.toLowerCase() === 'i') || ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key && e.key.toLowerCase() === 'c'))) {
        e.preventDefault();
        postToParent({ type: 'DEV_TOGGLE_INSPECT' });
        return;
      }
      if (isInspectEnabled()) return;
      if (!isTyping && e.shiftKey && !e.metaKey && !e.ctrlKey && e.key && e.key.toLowerCase() === 's') {
        e.preventDefault();
        var curMode = getEffectiveScopeMode();
        var nextMode = curMode === 'badges' ? 'xray' : (curMode === 'xray' ? 'p0_only' : (curMode === 'p0_only' ? 'off' : 'badges'));
        setScopeViewMode(nextMode, true);
      }
    });
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('message', function (event) {
      if (global.parent === global || event.source !== global.parent || event.origin !== global.location.origin) return;
      var data = event && event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'DEV_PARAMS_UPDATE') {
        if (data.params && data.params.scope_view !== undefined) {
          loadPlugin('scope', function (api) {
            if (api.onMessage) api.onMessage(data);
          });
        }
        updateUrlParams(data.params || {}, Boolean(data.replace));
        emitChange({ initial: false, source: 'dev' });
        if (isInspectEnabled() && plugins.inspect.onLayoutDirty) {
          setTimeout(plugins.inspect.onLayoutDirty, 30);
        }
      } else if (data.type === 'DEV_SCOPE_VIEW') {
        loadPlugin('scope', function (api) {
          if (api.onMessage) api.onMessage(data);
        });
      } else if (data.type === 'DEV_MARK_FOCUS' || data.type === 'DEV_MARKS_MODE') {
        loadPlugin('marks', function (api) {
          if (api.onMessage) api.onMessage(data);
        });
      } else if (data.type && data.type.indexOf('DEV_INSPECT_') === 0) {
        loadPlugin('inspect', function (api) {
          if (api.onMessage) api.onMessage(data);
        });
      }
    });
  }

  setupLinkInterception();
  setupWireframeInteractions();
  global.addEventListener('hashchange', function () {
    postToParent({ type: 'DEV_ANCHOR_CHANGE', pathname: global.location.pathname, hash: global.location.hash });
    revealAnchor();
  });

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        mountReactiveSlots({ initial: true, source: 'dom' });
        applyWireframeDirectives(getParams(collectDefaultsFromListeners()));
        notifyBridgeReady();
        revealAnchor();
      }, { once: true });
    } else {
      setTimeout(function () {
        mountReactiveSlots({ initial: true, source: 'dom' });
        applyWireframeDirectives(getParams(collectDefaultsFromListeners()));
        notifyBridgeReady();
        revealAnchor();
      }, 0);
    }
  }

  global.ProtoDevBridge = {
    getParams: getParams,
    getDevice: getDevice,
    onParamsChange: onParamsChange,
    notifyStateChange: notifyStateChange,
    navigateWithDevParams: navigateWithDevParams,
    registerSlot: registerSlot,
    mountSlots: mountSlots,
    escHtml: escHtml,
    readStore: readStore,
    writeStore: writeStore,
    createDemoStore: createDemoStore,
    toast: showToast,
    refreshMarks: scheduleMarkRefresh,
    setScopeView: setScopeViewMode,
    getScopeView: getEffectiveScopeMode,
    refreshScope: scheduleScopeRefresh,
    refreshDiagrams: scheduleDiagramRefresh,
    _registerPlugin: registerPlugin,
    _helpers: {
      matchWhenExpr: matchWhenExpr,
      parseSearch: parseSearch,
      buildSearchString: buildSearchString,
      buildNavigationUrl: buildNavigationUrl,
      escHtml: escHtml
    },
    _internal: {
      RUNTIME_BASE: RUNTIME_BASE,
      getParams: getParams,
      collectDefaults: collectDefaultsFromListeners,
      postToParent: postToParent,
      getCurrentFilename: getCurrentFilename,
      notifyStateChange: notifyStateChange,
      navigateWithDevParams: navigateWithDevParams,
      emitChange: emitChange,
      applyWireframeDirectives: applyWireframeDirectives,
      showToast: showToast,
      isElementRenderable: isElementRenderable,
      getActiveOpenDialog: getActiveOpenDialog,
      isInspectEnabled: isInspectEnabled,
      scheduleMarkRefresh: scheduleMarkRefresh,
      scheduleScopeRefresh: scheduleScopeRefresh,
      setScopeViewMode: setScopeViewMode,
      getEffectiveScopeMode: getEffectiveScopeMode,
      getPlugin: function (name) { return plugins[name] || null; },
      matchWhenExpr: matchWhenExpr
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.ProtoDevBridge;
  }
})(typeof window !== 'undefined' ? window : globalThis);

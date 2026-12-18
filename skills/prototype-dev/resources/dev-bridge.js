(function (global) {
  'use strict';

  var listeners = [];
  var slots = {};
  var isReadySent = false;

  function getScopeKey() {
    var dir = (global.location.pathname || '/').replace(/\/[^/]*$/, '') || '/';
    var slot = global.name || 'standalone';
    return 'proto_dev_params::' + dir + '::' + slot;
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
    var params = new URLSearchParams(search || global.location.search);
    params.forEach(function (value, key) {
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
    var current = parseSearch(global.location.search);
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
    Object.keys(nextParams).forEach(function (key) {
      var val = nextParams[key];
      if (val !== undefined && val !== null && val !== '') {
        searchParams.set(key, String(val));
      }
    });
    var qs = searchParams.toString();
    return qs ? '?' + qs : '';
  }

  function updateUrlParams(partialParams, replaceAll) {
    var base = replaceAll ? {} : parseSearch(global.location.search);
    if (replaceAll) {
      var existing = parseSearch(global.location.search);
      if (existing.dev_device) base.dev_device = existing.dev_device;
      if (existing.dev_ua) base.dev_ua = existing.dev_ua;
    }
    Object.keys(partialParams || {}).forEach(function (key) {
      var val = partialParams[key];
      if (val === undefined || val === null || val === '') {
        delete base[key];
      } else {
        base[key] = String(val);
      }
    });
    writeSessionParams(base);
    var nextSearch = buildSearchString(base);
    var nextUrl = global.location.pathname + nextSearch + global.location.hash;
    try {
      global.history.replaceState(null, '', nextUrl);
    } catch (err) {
      // Ignore history errors in restricted environments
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
    var path = global.location.pathname || '';
    var parts = path.split('/');
    return parts[parts.length - 1] || 'index.html';
  }

  function notifyBridgeReady() {
    if (isReadySent) return;
    isReadySent = true;
    var urlParams = parseSearch(global.location.search);
    if (Object.keys(urlParams).length > 0) {
      writeSessionParams(urlParams);
    }
    postToParent({
      type: 'DEV_BRIDGE_READY',
      pathname: global.location.pathname,
      filename: getCurrentFilename(),
      params: getParams()
    });
  }

  function mountSlotElement(el, context) {
    if (!el || !el.getAttribute) return;
    var name = el.getAttribute('data-proto-slot');
    if (!name || !Object.prototype.hasOwnProperty.call(slots, name)) return;
    var renderer = slots[name];
    var params = getParams();
    var html = typeof renderer === 'function'
      ? renderer(params, Object.assign({ element: el, slot: name }, context || {}))
      : renderer;
    if (typeof html === 'string') {
      el.innerHTML = html;
      el.setAttribute('data-proto-mounted', 'true');
    }
  }

  function mountSlots(context) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var nodes = document.querySelectorAll('[data-proto-slot]');
    nodes.forEach(function (el) {
      mountSlotElement(el, context);
    });
  }

  function mountReactiveSlots(meta) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var nodes = document.querySelectorAll('[data-proto-slot]');
    nodes.forEach(function (el) {
      if (!el.getAttribute('data-proto-mounted') || el.getAttribute('data-proto-reactive') === 'true') {
        mountSlotElement(el, meta);
      }
    });
  }

  function registerSlot(name, rendererOrHtml) {
    if (!name) return;
    slots[name] = rendererOrHtml;
    if (typeof document !== 'undefined' && document.readyState !== 'loading') {
      var nodes = document.querySelectorAll('[data-proto-slot="' + name + '"]');
      nodes.forEach(function (el) {
        mountSlotElement(el, { initial: true, source: 'register' });
      });
    }
  }

  function matchWhenExpr(expr, params) {
    if (!expr) return true;
    var clauses = String(expr).split(';');
    for (var i = 0; i < clauses.length; i++) {
      var clause = clauses[i].trim();
      if (!clause) continue;
      var eqIdx = clause.indexOf('=');
      if (eqIdx < 0) continue;
      var key = clause.slice(0, eqIdx).trim();
      var rhs = clause.slice(eqIdx + 1).trim();
      var curVal = params[key] !== undefined && params[key] !== null ? String(params[key]) : '';
      var negate = rhs.charAt(0) === '!';
      var allowed = (negate ? rhs.slice(1) : rhs).split(',').map(function (s) { return s.trim(); });
      var hit = allowed.indexOf(curVal) >= 0;
      if (negate ? hit : !hit) return false;
    }
    return true;
  }

  var markState = {
    activeIdx: -1,
    hoverIdx: -1,
    rafPending: false,
    lastSig: ''
  };

  function ensureMarkAssets() {
    if (typeof document === 'undefined' || !document.head || !document.body) return null;
    if (!document.getElementById('proto-marks-style')) {
      var st = document.createElement('style');
      st.id = 'proto-marks-style';
      st.textContent = [
        '#proto-marks-layer{position:fixed;inset:0;pointer-events:none;z-index:9500;}',
        '.proto-mark-pin{position:fixed;width:24px;height:24px;border-radius:50% 50% 50% 2px;transform:rotate(-45deg);background:#18181b;color:#fff;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;font-family:"SF Mono",Menlo,monospace;font-size:11px;font-weight:700;cursor:pointer;pointer-events:auto;opacity:.45;transition:opacity .15s,transform .12s,background .12s;padding:0;}',
        '.proto-mark-pin span{transform:rotate(45deg);line-height:1;display:block;}',
        '.proto-mark-pin:hover,.proto-mark-pin.active{opacity:1;background:#2563eb;transform:rotate(-45deg) scale(1.14);z-index:9520;}',
        '.proto-mark-target-box{position:fixed;pointer-events:none;border:2px dashed #2563eb;background:rgba(37,99,235,.06);border-radius:4px;z-index:9490;}',
        '.proto-mark-card{position:fixed;width:264px;background:#fff;color:#111110;border:1.5px solid #18181b;border-radius:8px;box-shadow:0 10px 26px rgba(0,0,0,.2),2px 2px 0 #18181b;padding:10px 12px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;font-size:12px;line-height:1.55;pointer-events:auto;z-index:9550;}',
        '.proto-mark-card-hd{display:flex;align-items:center;gap:6px;margin-bottom:5px;}',
        '.proto-mark-card-no{background:#2563eb;color:#fff;font-family:"SF Mono",Menlo,monospace;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;flex:none;}',
        '.proto-mark-card-title{font-weight:700;font-size:12px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
        '.proto-mark-card-close{border:0;background:transparent;cursor:pointer;color:#666;font-size:13px;padding:0 3px;line-height:1;min-height:auto;}',
        '.proto-mark-card-close:hover{color:#111;background:transparent;}',
        '.proto-mark-card-ft{display:flex;align-items:center;justify-content:space-between;margin-top:8px;padding-top:6px;border-top:1px dashed #d4d4d8;font-size:11px;color:#666;}',
        '.proto-mark-card-ft button{border:1px solid #d4d4d8;background:#f4f4f5;color:#18181b;border-radius:4px;padding:1px 7px;font-size:11px;cursor:pointer;min-height:20px;}',
        '.proto-mark-card-ft button:hover{background:#e4e4e7;}',
        '#proto-marks-dock{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9600;background:rgba(24,24,27,.78);backdrop-filter:blur(6px);color:#fff;border-radius:999px;padding:4px 10px;display:flex;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(0,0,0,.22);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:11px;pointer-events:auto;opacity:.3;transition:opacity .18s,padding .18s,background .18s;max-width:calc(100vw - 32px);}',
        '#proto-marks-dock:hover,#proto-marks-dock:focus-within{opacity:.98;background:rgba(24,24,27,.95);padding:4px 8px 4px 12px;}',
        '.proto-dock-extra{display:none;align-items:center;gap:4px;}',
        '#proto-marks-dock:hover .proto-dock-extra,#proto-marks-dock:focus-within .proto-dock-extra{display:flex;}',
        '.proto-dock-num{width:20px;height:20px;border-radius:50%;border:1px solid #3f3f46;background:#27272a;color:#e4e4e7;font-family:"SF Mono",Menlo,monospace;font-size:10px;font-weight:700;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;min-height:auto;}',
        '.proto-dock-num:hover,.proto-dock-num.active{background:#2563eb;border-color:#60a5fa;color:#fff;}',
        '.proto-dock-act{border:1px solid #3f3f46;background:#27272a;color:#e4e4e7;border-radius:999px;padding:2px 8px;font-size:10px;cursor:pointer;min-height:20px;}',
        '.proto-dock-act:hover{background:#3f3f46;color:#fff;}'
      ].join('');
      document.head.appendChild(st);
    }
    var layer = document.getElementById('proto-marks-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'proto-marks-layer';
      document.body.appendChild(layer);
    }
    return layer;
  }

  function isElementRenderable(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function collectVisibleMarks() {
    var nodes = document.querySelectorAll('[data-mark]');
    var list = [];
    nodes.forEach(function (el) {
      if (isElementRenderable(el)) {
        list.push({
          el: el,
          rect: el.getBoundingClientRect(),
          text: el.getAttribute('data-mark') || '',
          title: el.getAttribute('data-mark-title') || '设计说明',
          pos: el.getAttribute('data-mark-pos') || 'top-right'
        });
      }
    });
    return list;
  }

  function getPinAnchor(rect, pos) {
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var x = rect.right - 14;
    var y = rect.top - 10;
    if (pos === 'top-left') { x = rect.left - 8; y = rect.top - 10; }
    else if (pos === 'bottom-right') { x = rect.right - 14; y = rect.bottom - 14; }
    else if (pos === 'bottom-left') { x = rect.left - 8; y = rect.bottom - 14; }
    else if (pos === 'center') { x = rect.left + rect.width / 2 - 12; y = rect.top + rect.height / 2 - 12; }
    return {
      left: Math.max(6, Math.min(vw - 30, Math.round(x))),
      top: Math.max(6, Math.min(vh - 30, Math.round(y))),
      inViewport: rect.bottom > 4 && rect.top < vh - 4 && rect.right > 4 && rect.left < vw - 4
    };
  }

  function createMarkCard(item, idx, total, pinPos, isAllMode, occupiedRects) {
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var cardW = isAllMode ? 236 : 264;
    var card = document.createElement('div');
    card.className = 'proto-mark-card';
    card.style.width = cardW + 'px';

    var hd = document.createElement('div');
    hd.className = 'proto-mark-card-hd';
    hd.innerHTML = '<span class="proto-mark-card-no">#' + (idx + 1) + '</span>' +
      '<span class="proto-mark-card-title"></span>';
    hd.querySelector('.proto-mark-card-title').textContent = item.title;

    if (!isAllMode) {
      var closeBtn = document.createElement('button');
      closeBtn.className = 'proto-mark-card-close';
      closeBtn.textContent = '×';
      closeBtn.title = '关闭气泡';
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        markState.activeIdx = -1;
        markState.hoverIdx = -1;
        renderMarks();
      });
      hd.appendChild(closeBtn);
    }

    var body = document.createElement('div');
    body.textContent = item.text;

    card.appendChild(hd);
    card.appendChild(body);

    if (!isAllMode && total > 1) {
      var ft = document.createElement('div');
      ft.className = 'proto-mark-card-ft';
      var prev = document.createElement('button');
      prev.textContent = '◀ 上一处';
      prev.addEventListener('click', function (e) {
        e.stopPropagation();
        focusMark((idx - 1 + total) % total);
      });
      var cnt = document.createElement('span');
      cnt.textContent = (idx + 1) + ' / ' + total;
      var next = document.createElement('button');
      next.textContent = '下一处 ▶';
      next.addEventListener('click', function (e) {
        e.stopPropagation();
        focusMark((idx + 1) % total);
      });
      ft.appendChild(prev);
      ft.appendChild(cnt);
      ft.appendChild(next);
      card.appendChild(ft);
    }

    var left = pinPos.left + 30;
    if (left + cardW > vw - 10) left = Math.max(8, pinPos.left - cardW - 10);
    card.style.left = Math.round(left) + 'px';
    card.style.top = '0px';
    return {
      el: card,
      place: function () {
        var actualH = card.offsetHeight || (isAllMode ? 96 : 132);
        var maxTop = Math.max(10, vh - actualH - 54);
        var top = Math.max(10, Math.min(maxTop, pinPos.top - 4));
        if (isAllMode && occupiedRects) {
          for (var tries = 0; tries < 6; tries++) {
            var hit = occupiedRects.some(function (o) {
              return left < o.right + 8 && left + cardW > o.left - 8 && top < o.bottom + 6 && top + actualH > o.top - 6;
            });
            if (!hit) break;
            top = Math.min(maxTop, top + Math.min(90, actualH + 8));
          }
          occupiedRects.push({ left: left, top: top, right: left + cardW, bottom: top + actualH });
        }
        card.style.top = Math.round(top) + 'px';
      }
    };
  }

  function focusMark(idx) {
    var items = collectVisibleMarks();
    if (!items.length) return;
    var safeIdx = Math.max(0, Math.min(items.length - 1, idx));
    markState.activeIdx = safeIdx;
    var target = items[safeIdx].el;
    if (target && target.scrollIntoView) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
    renderMarks();
    setTimeout(renderMarks, 180);
  }

  function renderMarks() {
    var layer = ensureMarkAssets();
    if (!layer) return;
    var params = getParams(collectDefaultsFromListeners());
    var mode = params.notes || 'show';
    layer.innerHTML = '';

    var items = collectVisibleMarks();
    if (!items.length || mode === 'hide') return;

    var sig = items.map(function (it) { return it.title; }).join('|');
    if (sig !== markState.lastSig) {
      markState.lastSig = sig;
      if (markState.activeIdx >= items.length) markState.activeIdx = -1;
    }

    var isAllMode = mode === 'all';
    var openIdx = markState.activeIdx >= 0 ? markState.activeIdx : markState.hoverIdx;
    var occupiedRects = [];

    items.forEach(function (item, idx) {
      var anchor = getPinAnchor(item.rect, item.pos);
      if (!anchor.inViewport) return;
      var isActive = isAllMode || openIdx === idx;

      if (isActive) {
        var box = document.createElement('div');
        box.className = 'proto-mark-target-box';
        box.style.left = Math.max(0, Math.round(item.rect.left - 2)) + 'px';
        box.style.top = Math.max(0, Math.round(item.rect.top - 2)) + 'px';
        box.style.width = Math.round(item.rect.width + 4) + 'px';
        box.style.height = Math.round(item.rect.height + 4) + 'px';
        layer.appendChild(box);
      }

      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'proto-mark-pin' + (isActive ? ' active' : '');
      pin.style.left = anchor.left + 'px';
      pin.style.top = anchor.top + 'px';
      pin.title = '#' + (idx + 1) + ' ' + item.title;
      pin.innerHTML = '<span>' + (idx + 1) + '</span>';

      pin.addEventListener('mouseenter', function () {
        if (markState.activeIdx < 0) {
          markState.hoverIdx = idx;
          renderMarks();
        }
      });
      pin.addEventListener('mouseleave', function () {
        if (markState.activeIdx < 0 && markState.hoverIdx === idx) {
          markState.hoverIdx = -1;
          renderMarks();
        }
      });
      pin.addEventListener('click', function (e) {
        e.stopPropagation();
        markState.activeIdx = markState.activeIdx === idx ? -1 : idx;
        renderMarks();
      });

      layer.appendChild(pin);

      if (isActive) {
        var cardEntry = createMarkCard(item, idx, items.length, anchor, isAllMode, occupiedRects);
        layer.appendChild(cardEntry.el);
        cardEntry.place();
      }
    });

    // 底部居中微缩巡检胶囊：默认半透明收起，Hover 唤醒展开
    var dock = document.createElement('div');
    dock.id = 'proto-marks-dock';
    var lbl = document.createElement('span');
    lbl.textContent = '💬 标注 (' + items.length + ')';
    dock.appendChild(lbl);

    var extra = document.createElement('div');
    extra.className = 'proto-dock-extra';

    items.forEach(function (it, idx) {
      var nb = document.createElement('button');
      nb.type = 'button';
      nb.className = 'proto-dock-num' + (openIdx === idx ? ' active' : '');
      nb.textContent = String(idx + 1);
      nb.title = it.title;
      nb.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isAllMode) {
          it.el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          setTimeout(renderMarks, 180);
        } else {
          if (markState.activeIdx === idx) { markState.activeIdx = -1; renderMarks(); }
          else focusMark(idx);
        }
      });
      extra.appendChild(nb);
    });

    var toggleAll = document.createElement('button');
    toggleAll.type = 'button';
    toggleAll.className = 'proto-dock-act';
    toggleAll.textContent = isAllMode ? '收起气泡' : '展开全部';
    toggleAll.addEventListener('click', function (e) {
      e.stopPropagation();
      var nextMode = isAllMode ? 'show' : 'all';
      notifyStateChange({ notes: nextMode });
    });
    extra.appendChild(toggleAll);

    var hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'proto-dock-act';
    hideBtn.textContent = '隐藏';
    hideBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      notifyStateChange({ notes: 'hide' });
    });
    extra.appendChild(hideBtn);

    dock.appendChild(extra);
    layer.appendChild(dock);
  }

  function scheduleMarkRefresh() {
    if (markState.rafPending || typeof global.requestAnimationFrame !== 'function') {
      if (!markState.rafPending) renderMarks();
      return;
    }
    markState.rafPending = true;
    global.requestAnimationFrame(function () {
      markState.rafPending = false;
      renderMarks();
    });
  }

  function applyWireframeDirectives(params) {
    if (typeof document === 'undefined' || !document.body) return;
    var merged = params || getParams();
    document.body.classList.toggle('hide-notes', merged.notes === 'hide');

    var whenNodes = document.querySelectorAll('[data-wf-when]');
    whenNodes.forEach(function (el) {
      var matched = matchWhenExpr(el.getAttribute('data-wf-when'), merged);
      el.hidden = !matched;
    });

    var setNodes = document.querySelectorAll('[data-wf-set]');
    setNodes.forEach(function (el) {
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

    scheduleMarkRefresh();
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

  function collectDefaultsFromListeners() {
    var combined = {};
    listeners.forEach(function (entry) {
      Object.keys(entry.defaults || {}).forEach(function (k) {
        if (combined[k] === undefined) combined[k] = entry.defaults[k];
      });
    });
    return combined;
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

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', invokeInitial, { once: true });
    } else {
      invokeInitial();
    }

    return function unsubscribe() {
      listeners = listeners.filter(function (item) {
        return item !== entry;
      });
    };
  }

  function notifyStateChange(partialParams) {
    var updated = updateUrlParams(partialParams, false);
    postToParent({
      type: 'DEV_STATE_SYNC',
      params: partialParams || {},
      allParams: updated,
      pathname: global.location.pathname,
      filename: getCurrentFilename()
    });
    emitChange({ initial: false, source: 'page' });
  }

  function navigateWithDevParams(targetUrl, extraParams) {
    var target = new URL(targetUrl, global.location.href);
    if (target.origin !== global.location.origin) {
      global.location.href = target.href;
      return;
    }
    var current = getParams();
    var urlParts = String(targetUrl || '').split('#');
    var baseAndQuery = urlParts[0].split('?');
    var path = baseAndQuery[0];
    var targetSearch = new URLSearchParams(baseAndQuery[1] || '');

    Object.keys(current).forEach(function (key) {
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

    var qs = targetSearch.toString();
    var hash = urlParts[1] ? '#' + urlParts[1] : '';
    global.location.href = path + (qs ? '?' + qs : '') + hash;
  }

  function setupLinkInterception() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      var target = event.target;
      var anchor = target && target.closest ? target.closest('a[href]') : null;
      if (!anchor) return;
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
        // Allow pure hash navigation on the same file
        if (resolved.pathname === global.location.pathname && resolved.hash && !resolved.search) return;

        var currentDir = global.location.pathname.replace(/\/[^/]*$/, '/');
        if (resolved.pathname.indexOf(currentDir) !== 0) return;

        event.preventDefault();
        var relPath = resolved.pathname.slice(currentDir.length) + resolved.search + resolved.hash;
        navigateWithDevParams(relPath || rawHref);
      } catch (err) {
        // Ignore invalid URLs
      }
    });
  }

  global.addEventListener('message', function (event) {
    if (global.parent === global || event.source !== global.parent || event.origin !== global.location.origin) return;
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'DEV_PARAMS_UPDATE') {
      updateUrlParams(data.params || {}, Boolean(data.replace));
      emitChange({ initial: false, source: 'dev' });
    }
  });

  function setupWireframeInteractions() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('click', function (event) {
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
      if (!target.closest('#proto-marks-layer') && markState.activeIdx >= 0) {
        markState.activeIdx = -1;
        renderMarks();
      }
    });
    document.addEventListener('toggle', scheduleMarkRefresh, true);
    global.addEventListener('scroll', scheduleMarkRefresh, true);
    global.addEventListener('resize', scheduleMarkRefresh);
  }

  setupLinkInterception();
  setupWireframeInteractions();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      mountReactiveSlots({ initial: true, source: 'dom' });
      applyWireframeDirectives(getParams(collectDefaultsFromListeners()));
      notifyBridgeReady();
    }, { once: true });
  } else {
    setTimeout(function () {
      mountReactiveSlots({ initial: true, source: 'dom' });
      applyWireframeDirectives(getParams(collectDefaultsFromListeners()));
      notifyBridgeReady();
    }, 0);
  }

  global.ProtoDevBridge = {
    getParams: getParams,
    getDevice: getDevice,
    onParamsChange: onParamsChange,
    notifyStateChange: notifyStateChange,
    navigateWithDevParams: navigateWithDevParams,
    registerSlot: registerSlot,
    mountSlots: mountSlots,
    toast: showToast,
    refreshMarks: scheduleMarkRefresh
  };
})(window);

(function (global) {
  'use strict';
  if (!global.ProtoDevBridge || !global.ProtoDevBridge._internal) return;

  var I = global.ProtoDevBridge._internal;

  var markState = {
    activeIdx: -1,
    hoverIdx: -1,
    hoverTimer: null,
    hoverHooksBound: false,
    items: [],
    rafPending: false,
    lastSig: '',
    lastSyncSig: ''
  };

  function clearHoverTimer() {
    if (markState.hoverTimer) {
      clearTimeout(markState.hoverTimer);
      markState.hoverTimer = null;
    }
  }

  function scheduleHoverClear(delayMs) {
    clearHoverTimer();
    markState.hoverTimer = setTimeout(function () {
      markState.hoverTimer = null;
      if (markState.activeIdx < 0 && markState.hoverIdx >= 0) {
        markState.hoverIdx = -1;
        renderMarkPopovers();
      }
    }, typeof delayMs === 'number' ? delayMs : 80);
  }

  function bindGlobalMarkHoverGuards() {
    if (markState.hoverHooksBound || typeof document === 'undefined') return;
    markState.hoverHooksBound = true;
    document.addEventListener('mousemove', function (e) {
      if (markState.activeIdx >= 0 || markState.hoverIdx < 0) return;
      var t = e.target;
      if (t && t.closest && t.closest('.proto-mark-pin, .proto-mark-card')) {
        clearHoverTimer();
      } else if (!markState.hoverTimer) {
        scheduleHoverClear(60);
      }
    });
    if (document.documentElement) {
      document.documentElement.addEventListener('mouseleave', function () {
        clearHoverTimer();
        if (markState.activeIdx < 0 && markState.hoverIdx >= 0) {
          markState.hoverIdx = -1;
          renderMarkPopovers();
        }
      });
    }
    global.addEventListener('blur', function () {
      clearHoverTimer();
      if (markState.activeIdx < 0 && markState.hoverIdx >= 0) {
        markState.hoverIdx = -1;
        renderMarkPopovers();
      }
    });
  }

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
        '#proto-marks-dock{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9600;background:rgba(24,24,27,.82);backdrop-filter:blur(6px);color:#fff;border-radius:999px;padding:4px 10px;height:30px;box-sizing:border-box;display:flex;align-items:center;gap:5px;box-shadow:0 4px 14px rgba(0,0,0,.22);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:11px;line-height:1;pointer-events:auto;opacity:.38;transition:opacity .18s,padding .18s,background .18s;max-width:calc(100vw - 24px);overflow-x:auto;overflow-y:hidden;scrollbar-width:none;white-space:nowrap;}',
        '#proto-marks-dock::-webkit-scrollbar{display:none;}',
        '#proto-marks-dock:hover,#proto-marks-dock:focus-within{opacity:.98;background:rgba(24,24,27,.95);padding:4px 8px 4px 11px;}',
        '.proto-dock-lbl{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;flex:none;}',
        '.proto-dock-extra{display:none;align-items:center;gap:4px;flex:none;}',
        '#proto-marks-dock:hover .proto-dock-extra,#proto-marks-dock:focus-within .proto-dock-extra{display:inline-flex;}',
        '.proto-dock-sep{width:1px;height:14px;background:rgba(255,255,255,.16);margin:0 2px;flex:none;}',
        '#proto-marks-dock button.proto-dock-num{width:20px;height:20px;min-height:0;border-radius:50%;border:1px solid #3f3f46;background:#27272a;color:#e4e4e7;font-family:"SF Mono",Menlo,monospace;font-size:10px;font-weight:700;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;flex:none;white-space:nowrap;}',
        '#proto-marks-dock button.proto-dock-num:hover,#proto-marks-dock button.proto-dock-num.active{background:#2563eb;border-color:#60a5fa;color:#fff;}',
        '#proto-marks-dock button.proto-dock-act{height:22px;min-height:0;border:1px solid #3f3f46;background:#27272a;color:#e4e4e7;border-radius:999px;padding:0 8px;font-size:10px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none;white-space:nowrap;}',
        '#proto-marks-dock button.proto-dock-act:hover{background:#3f3f46;color:#fff;}',
        '#proto-marks-dock button.proto-dock-act.active{background:#4f46e5;border-color:#818cf8;color:#fff;}'
      ].join('');
      document.head.appendChild(st);
    }
    var host = I.getActiveOpenDialog() || document.body;
    var layer = document.getElementById('proto-marks-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'proto-marks-layer';
      host.appendChild(layer);
    } else if (layer.parentNode !== host) {
      host.appendChild(layer);
    }
    return layer;
  }

  function collectVisibleMarks() {
    var openDlg = I.getActiveOpenDialog();
    var list = [];
    document.querySelectorAll('[data-mark]').forEach(function (el) {
      if (openDlg && el !== openDlg && !openDlg.contains(el)) return;
      if (I.isElementRenderable(el)) {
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
    if (!isAllMode) {
      card.addEventListener('mouseenter', clearHoverTimer);
      card.addEventListener('mouseleave', function () {
        if (markState.activeIdx < 0) scheduleHoverClear(80);
      });
    }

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

  function syncMarksToParent(mode, items, openIdx) {
    if (!(global.parent && global.parent !== global)) return;
    var lightItems = (items || []).map(function (it, idx) {
      return { idx: idx, title: (it && it.title) || '设计说明' };
    });
    var effectiveIdx = typeof openIdx === 'number' ? openIdx : -1;
    var fname = I.getCurrentFilename();
    var sig = String(mode || 'show') + ':' + effectiveIdx + ':' + lightItems.map(function (x) { return x.title; }).join('|') + ':' + fname;
    if (sig === markState.lastSyncSig) return;
    markState.lastSyncSig = sig;
    I.postToParent({
      type: 'DEV_MARKS_SYNC',
      mode: mode || 'show',
      activeIdx: effectiveIdx,
      items: lightItems,
      filename: fname
    });
  }

  function renderMarkPopovers() {
    var layer = document.getElementById('proto-marks-layer');
    var popLayer = document.getElementById('proto-marks-popovers');
    if (!layer || !popLayer) return;
    popLayer.innerHTML = '';

    var params = I.getParams(I.collectDefaults());
    var mode = params.notes || 'show';
    if (mode === 'hide' || !markState.items.length) return;

    var isAllMode = mode === 'all';
    var openIdx = markState.activeIdx >= 0 ? markState.activeIdx : markState.hoverIdx;
    var occupiedRects = [];

    markState.items.forEach(function (item, idx) {
      var anchor = getPinAnchor(item.rect, item.pos);
      if (!anchor.inViewport) return;
      var isActive = isAllMode || openIdx === idx;
      if (!isActive) return;

      var box = document.createElement('div');
      box.className = 'proto-mark-target-box';
      box.style.left = Math.max(0, Math.round(item.rect.left - 2)) + 'px';
      box.style.top = Math.max(0, Math.round(item.rect.top - 2)) + 'px';
      box.style.width = Math.round(item.rect.width + 4) + 'px';
      box.style.height = Math.round(item.rect.height + 4) + 'px';
      popLayer.appendChild(box);

      var cardEntry = createMarkCard(item, idx, markState.items.length, anchor, isAllMode, occupiedRects);
      popLayer.appendChild(cardEntry.el);
      cardEntry.place();
    });

    layer.querySelectorAll('.proto-mark-pin').forEach(function (pin) {
      var idx = +pin.getAttribute('data-mark-idx');
      pin.classList.toggle('active', isAllMode || openIdx === idx);
    });
    layer.querySelectorAll('.proto-dock-num').forEach(function (nb, idx) {
      nb.classList.toggle('active', openIdx === idx);
    });
    syncMarksToParent(mode, markState.items, openIdx);
  }

  function getScopeSummary() {
    var scopePlugin = I.getPlugin('scope');
    if (scopePlugin && typeof scopePlugin.collectCounts === 'function') {
      return scopePlugin.collectCounts();
    }
    var c = { p0: 0, p1: 0, reuse: 0, mock: 0 };
    document.querySelectorAll('[data-scope]').forEach(function (el) {
      var v = (el.getAttribute('data-scope') || '').toLowerCase();
      if (v === 'p1' || v === 'p2') c.p1++;
      else if (v === 'reuse') c.reuse++;
      else if (v === 'mock') c.mock++;
      else if (v) c.p0++;
    });
    return c;
  }

  function renderMarks() {
    var layer = ensureMarkAssets();
    if (!layer) return;
    bindGlobalMarkHoverGuards();
    var params = I.getParams(I.collectDefaults());
    var mode = params.notes || 'show';
    layer.innerHTML = '';
    markState.items = [];

    var items = collectVisibleMarks();
    var sCounts = getScopeSummary();
    var totalScoped = sCounts.p0 + sCounts.p1 + sCounts.reuse + sCounts.mock;
    var isEmbedded = Boolean(global.parent && global.parent !== global);
    var showScopeInDock = !isEmbedded && totalScoped > 0;

    var sig = items.map(function (it) { return it.title; }).join('|');
    if (sig !== markState.lastSig) {
      markState.lastSig = sig;
      if (markState.activeIdx >= items.length) markState.activeIdx = -1;
      if (markState.hoverIdx >= items.length) markState.hoverIdx = -1;
    }

    var isAllMode = mode === 'all';
    var openIdx = markState.activeIdx >= 0 ? markState.activeIdx : markState.hoverIdx;
    syncMarksToParent(mode, items, mode === 'hide' ? -1 : openIdx);

    if ((!items.length && !showScopeInDock) || mode === 'hide') return;
    markState.items = items;

    var popLayer = document.createElement('div');
    popLayer.id = 'proto-marks-popovers';
    layer.appendChild(popLayer);

    if (items.length) {
      items.forEach(function (item, idx) {
        var anchor = getPinAnchor(item.rect, item.pos);
        if (!anchor.inViewport) return;
        var isActive = isAllMode || openIdx === idx;

        var pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'proto-mark-pin' + (isActive ? ' active' : '');
        pin.setAttribute('data-mark-idx', String(idx));
        pin.style.left = anchor.left + 'px';
        pin.style.top = anchor.top + 'px';
        pin.setAttribute('aria-label', '#' + (idx + 1) + ' ' + item.title);
        pin.innerHTML = '<span>' + (idx + 1) + '</span>';

        pin.addEventListener('mouseenter', function () {
          if (I.isInspectEnabled()) return;
          clearHoverTimer();
          if (markState.activeIdx < 0 && markState.hoverIdx !== idx) {
            markState.hoverIdx = idx;
            renderMarkPopovers();
          }
        });
        pin.addEventListener('mouseleave', function () {
          if (markState.activeIdx < 0 && markState.hoverIdx === idx) {
            scheduleHoverClear(80);
          }
        });
        pin.addEventListener('click', function (e) {
          e.stopPropagation();
          clearHoverTimer();
          markState.hoverIdx = -1;
          markState.activeIdx = markState.activeIdx === idx ? -1 : idx;
          renderMarkPopovers();
        });

        layer.appendChild(pin);
      });
      renderMarkPopovers();
    }

    if (isEmbedded) return;

    var dock = document.createElement('div');
    dock.id = 'proto-marks-dock';
    var lblParts = [];
    if (items.length) lblParts.push('💬 标注 ' + items.length);
    if (showScopeInDock) lblParts.push('🎯 范围 ' + totalScoped);

    var lbl = document.createElement('span');
    lbl.className = 'proto-dock-lbl';
    lbl.textContent = lblParts.join(' · ');
    if (showScopeInDock) {
      lbl.title = 'P0:' + sCounts.p0 + ' · P1:' + sCounts.p1 + ' · 复用:' + sCounts.reuse + ' · 示意:' + sCounts.mock;
    }
    dock.appendChild(lbl);

    function appendSep(parent) {
      var sep = document.createElement('span');
      sep.className = 'proto-dock-sep';
      parent.appendChild(sep);
    }

    var extra = document.createElement('div');
    extra.className = 'proto-dock-extra';
    appendSep(extra);

    if (items.length) {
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
          } else if (markState.activeIdx === idx) {
            markState.activeIdx = -1;
            renderMarks();
          } else {
            focusMark(idx);
          }
        });
        extra.appendChild(nb);
      });
      appendSep(extra);

      var toggleAll = document.createElement('button');
      toggleAll.type = 'button';
      toggleAll.className = 'proto-dock-act';
      toggleAll.textContent = isAllMode ? '收起气泡' : '展开全部';
      toggleAll.addEventListener('click', function (e) {
        e.stopPropagation();
        I.notifyStateChange({ notes: isAllMode ? 'show' : 'all' });
      });
      extra.appendChild(toggleAll);
    }

    if (showScopeInDock) {
      if (items.length) appendSep(extra);
      var curScope = I.getEffectiveScopeMode(params);
      [{ m: 'badges', label: '微标' }, { m: 'xray', label: 'X-Ray' }, { m: 'p0_only', label: '仅P0' }, { m: 'off', label: '纯净' }].forEach(function (opt) {
        var sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'proto-dock-act' + (curScope === opt.m ? ' active' : '');
        sb.textContent = opt.label;
        sb.addEventListener('click', function (e) {
          e.stopPropagation();
          I.setScopeViewMode(opt.m, true);
        });
        extra.appendChild(sb);
      });
    }

    var hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'proto-dock-act';
    hideBtn.textContent = '隐藏';
    hideBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      I.notifyStateChange({ notes: 'hide' });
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

  global.ProtoDevBridge._registerPlugin('marks', {
    scheduleRefresh: scheduleMarkRefresh,
    onDocClick: function (target) {
      if (!target.closest('#proto-marks-layer') && (markState.activeIdx >= 0 || markState.hoverIdx >= 0)) {
        clearHoverTimer();
        markState.activeIdx = -1;
        markState.hoverIdx = -1;
        renderMarkPopovers();
      }
    },
    onDialogTransition: function () {
      markState.activeIdx = -1;
      markState.hoverIdx = -1;
    },
    onInspectOpen: function () {
      clearHoverTimer();
      if (markState.hoverIdx >= 0 || markState.activeIdx >= 0) {
        markState.hoverIdx = -1;
        markState.activeIdx = -1;
        renderMarkPopovers();
      }
    },
    onMessage: function (data) {
      if (data.type === 'DEV_MARK_FOCUS') {
        var targetMarkIdx = Number(data.idx);
        if (isNaN(targetMarkIdx)) return;
        var curNotesMode = (I.getParams(I.collectDefaults()).notes) || 'show';
        if (curNotesMode === 'all') {
          var items = markState.items.length ? markState.items : collectVisibleMarks();
          var targetItem = items[targetMarkIdx];
          if (targetItem && targetItem.el && targetItem.el.scrollIntoView) {
            targetItem.el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
          }
          setTimeout(renderMarks, 180);
        } else {
          clearHoverTimer();
          markState.hoverIdx = -1;
          if (markState.activeIdx === targetMarkIdx) {
            markState.activeIdx = -1;
            renderMarks();
          } else {
            focusMark(targetMarkIdx);
          }
        }
      } else if (data.type === 'DEV_MARKS_MODE') {
        var nextNotes = data.mode === 'all' ? 'all' : (data.mode === 'hide' ? 'hide' : 'show');
        I.notifyStateChange({ notes: nextNotes }, 'dev');
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);

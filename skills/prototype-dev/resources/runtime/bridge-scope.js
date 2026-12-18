(function (global) {
  'use strict';
  if (!global.ProtoDevBridge || !global.ProtoDevBridge._internal) return;

  var I = global.ProtoDevBridge._internal;

  var scopeState = {
    mode: 'badges',
    initializedFromUrl: false,
    rafPending: false,
    lastSyncSig: '',
    activeEl: null,
    hoverEl: null,
    hoverTimer: null
  };

  var SCOPE_TIER_SPECS = {
    p0: { tier: 'p0', code: 'P0', label: 'P0 本期开发', color: '#059669', bg: 'rgba(16,185,129,.08)', border: '2px solid #059669' },
    p1: { tier: 'p1', code: 'P1', label: 'P1 二期预留', color: '#7c3aed', bg: 'rgba(124,58,237,.08)', border: '2px dashed #7c3aed' },
    p2: { tier: 'p1', code: 'P2', label: 'P2 远期规划', color: '#7c3aed', bg: 'rgba(124,58,237,.08)', border: '2px dashed #7c3aed' },
    reuse: { tier: 'reuse', code: 'REUSE', label: 'REUSE 复用既有', color: '#0284c7', bg: 'rgba(2,132,199,.07)', border: '2px dotted #0284c7' },
    mock: { tier: 'mock', code: 'MOCK', label: 'MOCK 仅示意', color: '#64748b', bg: 'rgba(100,116,139,.10)', border: '2px dashed #64748b' }
  };

  function normalizeScopeTier(raw) {
    var val = String(raw || '').trim().toLowerCase();
    if (!val) return null;
    if (val === 'p0' || val === 'mvp' || val === 'batch1' || val === 'current') return SCOPE_TIER_SPECS.p0;
    if (val === 'p1' || val === 'v2' || val === 'batch2' || val === 'next' || val === 'future' || val === 'defer') return SCOPE_TIER_SPECS.p1;
    if (val === 'p2') return SCOPE_TIER_SPECS.p2;
    if (val === 'reuse' || val === 'existing') return SCOPE_TIER_SPECS.reuse;
    if (val === 'mock' || val === 'context' || val === 'demo' || val === 'decor') return SCOPE_TIER_SPECS.mock;
    return null;
  }

  function normalizeScopeViewMode(raw) {
    var val = String(raw || '').trim().toLowerCase();
    if (val === 'xray' || val === 'x-ray') return 'xray';
    if (val === 'p0_only' || val === 'p0' || val === 'mvp') return 'p0_only';
    if (val === 'off' || val === 'pure' || val === 'hide' || val === 'none') return 'off';
    return 'badges';
  }

  function extractElementScopeMeta(el) {
    if (!el || !el.getAttribute) return null;
    var rawScope = el.getAttribute('data-scope');
    var rawFor = el.getAttribute('data-scope-for');
    if (rawScope) {
      var spec = normalizeScopeTier(rawScope);
      if (!spec) {
        spec = {
          tier: 'p0',
          code: String(rawScope).trim().toUpperCase(),
          label: String(rawScope).trim(),
          color: '#059669',
          bg: 'rgba(16,185,129,.08)',
          border: '2px solid #059669'
        };
      }
      return {
        tier: spec.tier,
        code: spec.code,
        label: spec.label,
        color: spec.color,
        bg: spec.bg,
        border: spec.border,
        note: el.getAttribute('data-scope-note') || '',
        fallback: el.getAttribute('data-scope-fallback') || '',
        p0Rule: (el.getAttribute('data-scope-p0') || '').trim().toLowerCase(),
        isP0Fallback: false
      };
    }
    if (rawFor && rawFor.trim().toLowerCase() === 'p0') {
      return {
        tier: 'p0',
        code: 'P0-FALLBACK',
        label: 'P0 一期兜底态',
        color: '#059669',
        bg: 'rgba(16,185,129,.08)',
        border: '2px solid #059669',
        note: el.getAttribute('data-scope-note') || '',
        fallback: '',
        p0Rule: 'fallback',
        isP0Fallback: true
      };
    }
    return null;
  }

  function findReqContext(el) {
    var cur = el;
    var steps = 0;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'HTML' && steps < 12) {
      var raw = cur.getAttribute ? cur.getAttribute('data-req') : null;
      if (raw && raw.trim()) {
        var codes = raw.split(/[\s,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (codes.length) return { raw: codes.join(', '), codes: codes };
      }
      cur = cur.parentElement;
      steps++;
    }
    return null;
  }

  function getEffectiveScopeMode(params) {
    var merged = params || I.getParams(I.collectDefaults());
    if (!scopeState.initializedFromUrl) {
      scopeState.initializedFromUrl = true;
      var urlSearch = global.ProtoDevBridge._helpers.parseSearch(global.location ? global.location.search : '');
      var initRaw = urlSearch.scope_view || merged.scope_view || urlSearch.scope || merged.scope;
      if (initRaw) scopeState.mode = normalizeScopeViewMode(initRaw);
    }
    return scopeState.mode || 'badges';
  }

  function clearScopeHoverTimer() {
    if (scopeState.hoverTimer) {
      clearTimeout(scopeState.hoverTimer);
      scopeState.hoverTimer = null;
    }
  }

  function scheduleScopeHoverClear() {
    clearScopeHoverTimer();
    scopeState.hoverTimer = setTimeout(function () {
      scopeState.hoverTimer = null;
      if (!scopeState.activeEl && scopeState.hoverEl) {
        scopeState.hoverEl = null;
        renderScopeOverlay();
      }
    }, 90);
  }

  function ensureScopeAssets() {
    if (typeof document === 'undefined' || !document.head || !document.body) return null;
    if (!document.getElementById('proto-scope-style')) {
      var st = document.createElement('style');
      st.id = 'proto-scope-style';
      st.textContent = [
        '.proto-scope-mock-dim{opacity:0.36 !important;filter:grayscale(1) !important;pointer-events:none !important;user-select:none !important;}',
        '#proto-scope-layer{position:fixed;inset:0;pointer-events:none;z-index:9450;}',
        '.proto-scope-box{position:fixed;box-sizing:border-box;border-radius:4px;pointer-events:none;}',
        '.proto-scope-badge{position:fixed;display:inline-flex;align-items:center;gap:5px;max-width:290px;padding:2px 7px;border-radius:4px;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:10px;line-height:1.35;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.22);pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:9460;}',
        '.proto-scope-badge.is-subtle{pointer-events:auto;cursor:pointer;opacity:.76;border:1px solid rgba(255,255,255,.8);transition:opacity .15s,transform .12s;max-width:140px;}',
        '.proto-scope-badge.is-subtle:hover,.proto-scope-badge.is-subtle.active{opacity:1;transform:scale(1.04);z-index:9475;}',
        '.proto-scope-card{position:fixed;width:270px;background:#fff;color:#111110;border:1.5px solid #18181b;border-radius:8px;box-shadow:0 10px 26px rgba(0,0,0,.22),2px 2px 0 #18181b;padding:10px 12px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:12px;line-height:1.5;pointer-events:auto;z-index:9490;}',
        '.proto-scope-card-hd{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;}',
        '.proto-scope-card-pill{color:#fff;font-family:"SF Mono",Menlo,Consolas,monospace;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;}',
        '.proto-scope-card-ft{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;padding-top:6px;border-top:1px dashed #d4d4d8;}',
        '.proto-scope-card-ft button{border:1px solid #d4d4d8;background:#f4f4f5;color:#18181b;border-radius:4px;padding:2px 7px;font-size:10px;cursor:pointer;min-height:20px;}',
        '.proto-scope-card-ft button:hover{background:#e4e4e7;}',
        '.proto-scope-badge-code{font-family:"SF Mono",Menlo,Consolas,monospace;font-weight:800;letter-spacing:.02em;}',
        '.proto-scope-badge-sub{font-weight:400;opacity:.92;overflow:hidden;text-overflow:ellipsis;}',
        '.proto-scope-banner{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9480;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(17,24,39,.92);color:#f9fafb;border:1px solid rgba(255,255,255,.16);box-shadow:0 6px 20px rgba(0,0,0,.28);backdrop-filter:blur(8px);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;font-size:11px;pointer-events:auto;max-width:calc(100vw - 24px);flex-wrap:wrap;}',
        '.proto-scope-chip{display:inline-flex;align-items:center;gap:3px;padding:1px 6px;border-radius:999px;font-family:"SF Mono",Menlo,Consolas,monospace;font-size:10px;font-weight:700;}',
        '.proto-scope-banner button{border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.08);color:#e5e7eb;border-radius:999px;padding:2px 8px;font-size:10px;cursor:pointer;min-height:20px;line-height:1.3;}',
        '.proto-scope-banner button:hover{background:rgba(255,255,255,.18);color:#fff;}',
        '.proto-scope-banner button.active{background:#4f46e5;border-color:#818cf8;color:#fff;font-weight:700;}'
      ].join('');
      document.head.appendChild(st);
    }
    var host = I.getActiveOpenDialog() || document.body;
    var layer = document.getElementById('proto-scope-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'proto-scope-layer';
      host.appendChild(layer);
    } else if (layer.parentNode !== host) {
      host.appendChild(layer);
    }
    return layer;
  }

  function collectScopeCounts() {
    var counts = { p0: 0, p1: 0, reuse: 0, mock: 0, hiddenP1: 0, fallbackP0: 0 };
    if (typeof document === 'undefined' || !document.querySelectorAll) return counts;
    document.querySelectorAll('[data-scope]').forEach(function (el) {
      var meta = extractElementScopeMeta(el);
      if (!meta) return;
      if (meta.tier === 'p0') counts.p0++;
      else if (meta.tier === 'p1') {
        counts.p1++;
        if (el.hidden) counts.hiddenP1++;
      } else if (meta.tier === 'reuse') counts.reuse++;
      else if (meta.tier === 'mock') counts.mock++;
    });
    document.querySelectorAll('[data-scope-for]').forEach(function (el) {
      var meta = extractElementScopeMeta(el);
      if (meta && meta.isP0Fallback && !el.hidden) counts.fallbackP0++;
    });
    return counts;
  }

  function createScopeDetailCard(el, meta, rect, vw, vh) {
    var card = document.createElement('div');
    card.className = 'proto-scope-card';
    card.addEventListener('mouseenter', clearScopeHoverTimer);
    card.addEventListener('mouseleave', function () {
      if (!scopeState.activeEl) scheduleScopeHoverClear();
    });
    card.addEventListener('click', function (e) { e.stopPropagation(); });

    var hd = document.createElement('div');
    hd.className = 'proto-scope-card-hd';
    var pill = document.createElement('span');
    pill.className = 'proto-scope-card-pill';
    pill.style.background = meta.color;
    pill.textContent = meta.label;
    hd.appendChild(pill);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.style.cssText = 'border:0;background:transparent;cursor:pointer;color:#666;font-size:13px;padding:0 3px;line-height:1;min-height:auto;';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      scopeState.activeEl = null;
      scopeState.hoverEl = null;
      renderScopeOverlay();
    });
    hd.appendChild(closeBtn);
    card.appendChild(hd);

    if (meta.note) {
      var noteEl = document.createElement('div');
      noteEl.textContent = meta.note;
      card.appendChild(noteEl);
    }
    if (meta.fallback) {
      var fbEl = document.createElement('div');
      fbEl.style.cssText = 'margin-top:4px;padding:4px 6px;border-radius:4px;background:#f4f4f5;font-size:11px;color:#3f3f46;';
      fbEl.textContent = '一期兜底：' + meta.fallback;
      card.appendChild(fbEl);
    }
    if (!meta.note && !meta.fallback) {
      var defEl = document.createElement('div');
      defEl.style.color = '#52525b';
      defEl.textContent = meta.tier === 'p1' ? '二期预留区块，一期不实现业务逻辑。' : (meta.tier === 'reuse' ? '复用线上既有组件，保持原有接口与样式。' : '仅作背景/上下文示意，无需开发。');
      card.appendChild(defEl);
    }

    var reqInfo = findReqContext(el);
    if (reqInfo && reqInfo.codes.length) {
      var reqWrap = document.createElement('div');
      reqWrap.style.cssText = 'margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;';
      var reqBtn = document.createElement('button');
      reqBtn.type = 'button';
      reqBtn.style.cssText = 'border:1px solid #c7d2fe;background:#eef2ff;color:#3730a3;border-radius:4px;padding:1px 6px;font-family:"SF Mono",Menlo,monospace;font-size:10px;font-weight:700;cursor:pointer;min-height:18px;';
      reqBtn.textContent = '📄 ' + reqInfo.raw + ' · 查看 PRD →';
      reqBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        scopeState.activeEl = null;
        scopeState.hoverEl = null;
        if (global.parent && global.parent !== global) {
          I.postToParent({ type: 'DEV_OPEN_PRD', hash: reqInfo.codes[0] });
        } else {
          I.navigateWithDevParams('prd.html#' + reqInfo.codes[0]);
        }
      });
      reqWrap.appendChild(reqBtn);
      card.appendChild(reqWrap);
    }

    var ft = document.createElement('div');
    ft.className = 'proto-scope-card-ft';
    [{ mode: 'p0_only', text: '仅看 P0 一期' }, { mode: 'xray', text: 'X-Ray 全框' }, { mode: 'off', text: '隐去范围标' }].forEach(function (act) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = act.text;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        scopeState.activeEl = null;
        scopeState.hoverEl = null;
        global.ProtoDevBridge.setScopeView(act.mode, true);
      });
      ft.appendChild(b);
    });
    card.appendChild(ft);

    var left = Math.max(8, Math.min(vw - 280, Math.round(rect.left + 2)));
    var top = Math.round(rect.top + 24);
    if (top + 160 > vh) top = Math.max(8, Math.round(rect.top - 148));
    card.style.left = left + 'px';
    card.style.top = top + 'px';
    return card;
  }

  function renderScopeOverlay() {
    var layer = ensureScopeAssets();
    if (!layer) return;
    var merged = I.getParams(I.collectDefaults());
    var mode = getEffectiveScopeMode(merged);
    var counts = collectScopeCounts();
    var sig = mode + ':' + JSON.stringify(counts);
    if (sig !== scopeState.lastSyncSig) {
      scopeState.lastSyncSig = sig;
      I.postToParent({ type: 'DEV_SCOPE_SYNC', mode: mode, counts: counts, filename: I.getCurrentFilename() });
    }

    layer.innerHTML = '';
    if (mode === 'off' || (mode === 'badges' && merged.notes === 'hide')) return;

    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var placedBadges = [];
    var openDlg = I.getActiveOpenDialog();
    var targets = [];
    document.querySelectorAll('[data-scope], [data-scope-for]').forEach(function (el) {
      if (openDlg && el !== openDlg && !openDlg.contains(el)) return;
      targets.push(el);
    });

    if (mode === 'badges') {
      var focusedEl = (scopeState.activeEl && document.contains(scopeState.activeEl)) ? scopeState.activeEl
        : ((scopeState.hoverEl && document.contains(scopeState.hoverEl)) ? scopeState.hoverEl : null);
      var focusedMeta = null;
      var focusedRect = null;

      targets.forEach(function (el) {
        var meta = extractElementScopeMeta(el);
        if (!meta || meta.isP0Fallback || (meta.tier === 'p0' && el !== openDlg)) return;
        if (!I.isElementRenderable(el)) return;

        var rect = el.getBoundingClientRect();
        if (rect.bottom < 4 || rect.top > vh - 4 || rect.right < 4 || rect.left > vw - 4) return;

        var isFocused = focusedEl === el;
        if (isFocused) {
          focusedMeta = meta;
          focusedRect = rect;
          var hBox = document.createElement('div');
          hBox.className = 'proto-scope-box';
          hBox.style.left = Math.max(1, Math.round(rect.left)) + 'px';
          hBox.style.top = Math.max(1, Math.round(rect.top)) + 'px';
          hBox.style.width = Math.max(4, Math.round(rect.width)) + 'px';
          hBox.style.height = Math.max(4, Math.round(rect.height)) + 'px';
          hBox.style.border = meta.border;
          hBox.style.background = meta.bg;
          layer.appendChild(hBox);
        }

        var badge = document.createElement('button');
        badge.type = 'button';
        badge.className = 'proto-scope-badge is-subtle' + (isFocused ? ' active' : '');
        badge.style.background = meta.color;
        badge.title = meta.label + (meta.note ? (' · ' + meta.note) : '');

        var codeSpan = document.createElement('span');
        codeSpan.className = 'proto-scope-badge-code';
        codeSpan.textContent = meta.label;
        badge.appendChild(codeSpan);

        var bLeft = Math.max(4, Math.min(vw - 148, Math.round(rect.left + 4)));
        var anchorTop = rect.top + 4;
        if (el.matches('a[href], button, input, select, textarea, summary, [role="button"]')) {
          anchorTop = rect.bottom + 28 <= vh ? rect.bottom + 4 : rect.top - 24;
        }
        var bTop = Math.max(4, Math.min(vh - 28, Math.round(anchorTop)));
        for (var t = 0; t < 4; t++) {
          var collide = placedBadges.some(function (pb) {
            return Math.abs(pb.left - bLeft) < 120 && Math.abs(pb.top - bTop) < 20;
          });
          if (!collide) break;
          bTop = Math.min(vh - 28, bTop + 20);
        }
        placedBadges.push({ left: bLeft, top: bTop });
        badge.style.left = bLeft + 'px';
        badge.style.top = bTop + 'px';

        badge.addEventListener('mouseenter', function () {
          if (I.isInspectEnabled()) return;
          clearScopeHoverTimer();
          if (!scopeState.activeEl && scopeState.hoverEl !== el) {
            scopeState.hoverEl = el;
            renderScopeOverlay();
          }
        });
        badge.addEventListener('mouseleave', function () {
          if (!scopeState.activeEl && scopeState.hoverEl === el) scheduleScopeHoverClear();
        });
        badge.addEventListener('click', function (e) {
          e.stopPropagation();
          clearScopeHoverTimer();
          scopeState.hoverEl = null;
          scopeState.activeEl = scopeState.activeEl === el ? null : el;
          renderScopeOverlay();
        });
        layer.appendChild(badge);
      });

      if (focusedEl && focusedMeta && focusedRect) {
        layer.appendChild(createScopeDetailCard(focusedEl, focusedMeta, focusedRect, vw, vh));
      }
      return;
    }

    targets.forEach(function (el) {
      var meta = extractElementScopeMeta(el);
      if (!meta) return;
      if (meta.isP0Fallback && mode !== 'p0_only') return;
      if (!I.isElementRenderable(el)) return;

      var rect = el.getBoundingClientRect();
      if (rect.bottom < 4 || rect.top > vh - 4 || rect.right < 4 || rect.left > vw - 4) return;

      var box = document.createElement('div');
      box.className = 'proto-scope-box';
      box.style.left = Math.max(1, Math.round(rect.left)) + 'px';
      box.style.top = Math.max(1, Math.round(rect.top)) + 'px';
      box.style.width = Math.max(4, Math.round(rect.width)) + 'px';
      box.style.height = Math.max(4, Math.round(rect.height)) + 'px';
      box.style.border = meta.border;
      box.style.background = meta.bg;
      layer.appendChild(box);

      var badge = document.createElement('div');
      badge.className = 'proto-scope-badge';
      badge.style.background = meta.color;
      var codeSpan = document.createElement('span');
      codeSpan.className = 'proto-scope-badge-code';
      codeSpan.textContent = meta.isP0Fallback ? 'P0 兜底' : meta.code;
      badge.appendChild(codeSpan);

      var subText = '';
      if (meta.tier === 'p1' && meta.fallback) subText = '一期: ' + meta.fallback;
      else if (meta.note) subText = meta.note;
      else if (!meta.isP0Fallback) subText = meta.label.replace(/^[^\s]+\s+/, '');
      if (subText) {
        var subSpan = document.createElement('span');
        subSpan.className = 'proto-scope-badge-sub';
        subSpan.textContent = subText;
        badge.appendChild(subSpan);
      }

      var isEmbedded = Boolean(global.parent && global.parent !== global);
      var totalScoped = counts.p0 + counts.p1 + counts.reuse + counts.mock;
      var topFloor = (!isEmbedded && totalScoped > 0) ? 44 : 6;
      var bLeft = Math.max(4, Math.min(vw - 240, Math.round(rect.left + 2)));
      var bTop = Math.round(rect.top) - 20;
      if (bTop < topFloor) bTop = Math.max(topFloor, Math.round(rect.top + 4));
      for (var t = 0; t < 4; t++) {
        var collide = placedBadges.some(function (pb) {
          return Math.abs(pb.left - bLeft) < 150 && Math.abs(pb.top - bTop) < 20;
        });
        if (!collide) break;
        bTop = Math.min(vh - 28, bTop + 20);
      }
      placedBadges.push({ left: bLeft, top: bTop });
      badge.style.left = bLeft + 'px';
      badge.style.top = bTop + 'px';
      layer.appendChild(badge);
    });

    var isEmbeddedView = Boolean(global.parent && global.parent !== global);
    var scopedTotal = counts.p0 + counts.p1 + counts.reuse + counts.mock;
    if (!isEmbeddedView && scopedTotal > 0) {
      var banner = document.createElement('div');
      banner.className = 'proto-scope-banner';
      var modeTitle = document.createElement('span');
      modeTitle.style.fontWeight = '700';
      modeTitle.textContent = mode === 'p0_only' ? '🎯 仅看 P0 一期交付' : '🔍 Scope X-Ray 透视';
      banner.appendChild(modeTitle);
      [
        { label: 'P0 ' + counts.p0, bg: '#059669' },
        { label: 'P1 ' + counts.p1 + (mode === 'p0_only' && counts.hiddenP1 ? ' (已隐' + counts.hiddenP1 + ')' : ''), bg: '#7c3aed' },
        { label: '复用 ' + counts.reuse, bg: '#0284c7' },
        { label: '示意 ' + counts.mock, bg: '#475569' }
      ].forEach(function (c) {
        var sp = document.createElement('span');
        sp.className = 'proto-scope-chip';
        sp.style.background = c.bg;
        sp.textContent = c.label;
        banner.appendChild(sp);
      });
      [{ m: 'badges', label: '微标' }, { m: 'xray', label: 'X-Ray' }, { m: 'p0_only', label: '仅看 P0' }, { m: 'off', label: '纯净' }].forEach(function (opt) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = mode === opt.m ? 'active' : '';
        btn.textContent = opt.label;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          setScopeViewMode(opt.m, true);
        });
        banner.appendChild(btn);
      });
      layer.appendChild(banner);
    }
  }

  function scheduleScopeRefresh() {
    if (scopeState.rafPending || typeof global.requestAnimationFrame !== 'function') {
      if (!scopeState.rafPending) renderScopeOverlay();
      return;
    }
    scopeState.rafPending = true;
    global.requestAnimationFrame(function () {
      scopeState.rafPending = false;
      renderScopeOverlay();
    });
  }

  function applyScopeDirectives(merged) {
    if (typeof document === 'undefined' || !document.body) return;
    var mode = getEffectiveScopeMode(merged);

    document.querySelectorAll('[data-scope-for]').forEach(function (el) {
      var meta = extractElementScopeMeta(el);
      if (!meta || !meta.isP0Fallback) return;
      var wfExpr = el.getAttribute('data-wf-when');
      var whenMatched = wfExpr ? I.matchWhenExpr(wfExpr, merged) : true;
      el.hidden = !(whenMatched && mode === 'p0_only');
    });

    document.querySelectorAll('[data-scope]').forEach(function (el) {
      var wfExpr = el.getAttribute('data-wf-when');
      var whenMatched = wfExpr ? I.matchWhenExpr(wfExpr, merged) : true;
      var meta = extractElementScopeMeta(el);
      if (!meta) return;

      var shouldScopeHide = mode === 'p0_only' && (
        (meta.tier === 'p1' && meta.p0Rule !== 'keep' && meta.p0Rule !== 'placeholder') ||
        (meta.tier === 'mock' && meta.p0Rule === 'hide')
      );

      if (shouldScopeHide) {
        if (!el._protoScopeHid) {
          el._protoScopePrevHidden = Boolean(el.hidden);
          el._protoScopeHid = true;
        }
        el.classList.remove('proto-scope-mock-dim');
        el.hidden = true;
        return;
      }

      if (el._protoScopeHid) {
        el._protoScopeHid = false;
        el.hidden = wfExpr ? !whenMatched : Boolean(el._protoScopePrevHidden);
      } else if (wfExpr) {
        el.hidden = !whenMatched;
      }

      el.classList.toggle('proto-scope-mock-dim', mode === 'p0_only' && meta.tier === 'mock' && whenMatched && !el.hidden);
    });
  }

  function setScopeViewMode(mode, syncParamIfConfigured) {
    var nextMode = normalizeScopeViewMode(mode);
    scopeState.mode = nextMode;
    scopeState.initializedFromUrl = true;
    scopeState.activeEl = null;
    scopeState.hoverEl = null;
    var curParams = I.getParams(I.collectDefaults());
    if (syncParamIfConfigured && curParams.scope_view !== undefined) {
      I.notifyStateChange({ scope_view: nextMode });
      return;
    }
    I.applyWireframeDirectives(curParams);
    I.scheduleMarkRefresh();
  }

  global.ProtoDevBridge._registerPlugin('scope', {
    applyDirectives: applyScopeDirectives,
    scheduleRefresh: scheduleScopeRefresh,
    setMode: setScopeViewMode,
    getMode: getEffectiveScopeMode,
    collectCounts: collectScopeCounts,
    extractMeta: extractElementScopeMeta,
    onDocClick: function (target) {
      if (!target.closest('#proto-scope-layer') && (scopeState.activeEl || scopeState.hoverEl)) {
        clearScopeHoverTimer();
        scopeState.activeEl = null;
        scopeState.hoverEl = null;
        renderScopeOverlay();
      }
    },
    onDialogTransition: function () {
      scopeState.activeEl = null;
      scopeState.hoverEl = null;
    },
    onMessage: function (data) {
      if (data.type === 'DEV_PARAMS_UPDATE' && data.params && data.params.scope_view !== undefined) {
        scopeState.mode = normalizeScopeViewMode(data.params.scope_view);
        scopeState.initializedFromUrl = true;
        applyScopeDirectives(I.getParams(I.collectDefaults()));
        scheduleScopeRefresh();
      } else if (data.type === 'DEV_SCOPE_VIEW') {
        setScopeViewMode(data.mode, false);
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);

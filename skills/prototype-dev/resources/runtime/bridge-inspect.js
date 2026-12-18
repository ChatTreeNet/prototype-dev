(function (global) {
  'use strict';
  if (!global.ProtoDevBridge || !global.ProtoDevBridge._internal) return;

  var I = global.ProtoDevBridge._internal;

  var inspectState = {
    enabled: false,
    slot: 1,
    pointerDown: false,
    dragging: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    startTarget: null,
    hoverEl: null,
    lockedEl: null,
    lockedRegion: null,
    chainRefs: [],
    activeChainIdx: -1,
    pins: [],
    listenersBound: false
  };

  function ensureInspectLayer() {
    if (typeof document === 'undefined' || !document.head || !document.body) return null;
    if (!document.getElementById('proto-inspect-style')) {
      var st = document.createElement('style');
      st.id = 'proto-inspect-style';
      st.textContent = [
        '#proto-inspect-layer{position:fixed;inset:0;pointer-events:none;z-index:9800;}',
        '.proto-inspect-hover{position:fixed;border:2px solid #2563eb;background:rgba(37,99,235,.08);border-radius:3px;pointer-events:none;box-sizing:border-box;}',
        '.proto-inspect-locked{position:fixed;border:2px solid #10b981;background:rgba(16,185,129,.09);border-radius:3px;pointer-events:none;box-sizing:border-box;box-shadow:0 0 0 1px rgba(16,185,129,.35);}',
        '.proto-inspect-marquee{position:fixed;border:2px dashed #f59e0b;background:rgba(245,158,11,.10);border-radius:3px;pointer-events:none;box-sizing:border-box;}',
        '.proto-inspect-hud{position:fixed;background:#18181b;color:#f4f4f5;border:1px solid #3f3f46;border-radius:4px;padding:2px 7px;font-family:"SF Mono",Menlo,Consolas,monospace;font-size:11px;line-height:1.4;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.28);pointer-events:none;z-index:9820;max-width:420px;overflow:hidden;text-overflow:ellipsis;}',
        '.proto-inspect-hud .warn{color:#fbbf24;margin-left:6px;font-weight:700;}',
        '.proto-inspect-pin{position:fixed;width:20px;height:20px;border-radius:999px;background:#10b981;color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);font-family:"SF Mono",Menlo,monospace;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:9810;}',
        '.proto-inspect-pin.region{background:#f59e0b;color:#111;}',
        '.proto-inspect-pin-box{position:fixed;border:1.5px dashed rgba(16,185,129,.65);background:rgba(16,185,129,.04);border-radius:3px;pointer-events:none;z-index:9802;}',
        '.proto-inspect-pin-box.region{border-color:rgba(245,158,11,.75);background:rgba(245,158,11,.05);}'
      ].join('');
      document.head.appendChild(st);
    }
    var host = I.getActiveOpenDialog() || document.body;
    var layer = document.getElementById('proto-inspect-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'proto-inspect-layer';
      host.appendChild(layer);
    } else if (layer.parentNode !== host) {
      host.appendChild(layer);
    }
    return layer;
  }

  function silentCopyText(text, onResult) {
    var payload = String(text || '');
    var finish = function (ok) { if (typeof onResult === 'function') onResult(Boolean(ok)); };
    var fallback = function () {
      if (typeof document === 'undefined' || !document.body) { finish(false); return; }
      var ok = false;
      var prevActive = document.activeElement;
      try {
        var ta = document.createElement('textarea');
        ta.value = payload;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        if (ta.select) ta.select();
        if (ta.setSelectionRange) ta.setSelectionRange(0, payload.length);
        if (document.execCommand) ok = Boolean(document.execCommand('copy'));
        if (ta.parentNode) ta.parentNode.removeChild(ta);
        if (prevActive && typeof prevActive.focus === 'function') {
          try { prevActive.focus({ preventScroll: true }); } catch (e2) {}
        }
      } catch (err) { ok = false; }
      finish(ok);
    };
    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
      try {
        var res = global.navigator.clipboard.writeText(payload);
        if (res && typeof res.then === 'function') {
          res.then(function () { finish(true); }, fallback);
          return;
        }
        finish(true);
        return;
      } catch (err) {}
    }
    fallback();
  }

  function isIgnoredInspectNode(el) {
    if (!el || el.nodeType !== 1) return true;
    var tag = el.tagName;
    if (tag === 'HTML' || tag === 'BODY') return true;
    return Boolean(el.closest && (
      el.closest('#proto-inspect-layer') || el.closest('#proto-marks-layer') ||
      el.closest('#proto-scope-layer') || el.closest('#wf-toast-box') ||
      el.closest('#wf-diagram-lightbox') || el.closest('.wf-diagram-toolbar')
    ));
  }

  function normalizeInspectTarget(el) {
    if (!el || el.nodeType !== 1 || !el.closest) return el;
    if (el.closest('.wf-diagram-svg')) {
      var tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (',rect,path,polygon,circle,ellipse,line,polyline,tspan,text,foreignobject,'.indexOf(',' + tag + ',') >= 0) {
        var semNode = el.closest('.node, .statediagram-state, .cluster, .wf-mermaid-linkable');
        if (semNode) return semNode;
        var cur = el.parentElement;
        var hops = 0;
        while (cur && cur.nodeType === 1 && hops < 4) {
          if (cur.classList && cur.classList.contains('wf-diagram-svg')) break;
          if (cur.tagName && cur.tagName.toLowerCase() === 'g') {
            var parentTag = cur.parentElement && cur.parentElement.tagName ? cur.parentElement.tagName.toLowerCase() : '';
            var hasLabel = cur.querySelector && cur.querySelector('text, tspan, .actor, foreignobject');
            if (parentTag !== 'svg' && (hasLabel || (cur.id && cur.id.indexOf('root-') === 0))) return cur;
          }
          cur = cur.parentElement;
          hops++;
        }
      }
    }
    return el;
  }

  function getInspectTarget(x, y) {
    if (typeof document === 'undefined' || !document.elementsFromPoint) return null;
    var stack = document.elementsFromPoint(x, y) || [];
    for (var i = 0; i < stack.length; i++) {
      if (!isIgnoredInspectNode(stack[i])) return normalizeInspectTarget(stack[i]);
    }
    return null;
  }

  function cssEscapeId(id) {
    if (global.CSS && typeof global.CSS.escape === 'function') return global.CSS.escape(id);
    return String(id).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function shortAttrSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    var tag = el.tagName.toLowerCase();
    if (el.id && /^[A-Za-z_][\w-]*$/.test(el.id)) {
      try { if (document.querySelectorAll('#' + cssEscapeId(el.id)).length === 1) return '#' + el.id; } catch (err) {}
    }
    var attrs = ['data-proto-slot', 'data-wf-set', 'data-wf-when', 'data-scope', 'data-scope-for', 'data-req', 'name'];
    for (var i = 0; i < attrs.length; i++) {
      var val = el.getAttribute(attrs[i]);
      if (val && val.length <= 48 && val.indexOf('"') < 0) return tag + '[' + attrs[i] + '="' + val + '"]';
    }
    var cls = typeof el.className === 'string'
      ? el.className.trim().split(/\s+/).filter(function (c) { return c && c !== 'on' && c !== 'active' && c !== 'hidden' && c.length <= 24; })
      : [];
    if (cls.length && cls[0].indexOf(':') < 0) return tag + '.' + cls[0];
    if (el.parentElement) {
      var sameTag = [];
      var children = el.parentElement.children;
      for (var j = 0; j < children.length; j++) if (children[j].tagName === el.tagName) sameTag.push(children[j]);
      if (sameTag.length > 1) return tag + ':nth-of-type(' + (sameTag.indexOf(el) + 1) + ')';
    }
    return tag;
  }

  function buildUniqueSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id && /^[A-Za-z_][\w-]*$/.test(el.id)) {
      try { if (document.querySelectorAll('#' + cssEscapeId(el.id)).length === 1) return '#' + el.id; } catch (err) {}
    }
    var parts = [];
    var cur = el;
    var depth = 0;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'BODY' && cur.tagName !== 'HTML' && depth < 6) {
      var seg = shortAttrSelector(cur);
      parts.unshift(seg);
      if (seg.charAt(0) === '#') break;
      try { if (document.querySelectorAll(parts.join(' > ')).length === 1) return parts.join(' > '); } catch (err) {}
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ');
  }

  function compactText(str, maxLen) {
    var clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (!maxLen || clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen - 1) + '…';
  }

  function readElScopeMeta(el) {
    var sp = I.getPlugin('scope');
    if (sp && typeof sp.extractMeta === 'function') return sp.extractMeta(el);
    if (!el || !el.getAttribute) return null;
    var raw = el.getAttribute('data-scope');
    var rawFor = el.getAttribute('data-scope-for');
    if (!raw && (!rawFor || rawFor.toLowerCase() !== 'p0')) return null;
    var v = (raw || 'p0').trim().toLowerCase();
    var map = {
      p0: { tier: 'p0', code: 'P0', label: 'P0 本期开发' },
      p1: { tier: 'p1', code: 'P1', label: 'P1 二期预留' },
      p2: { tier: 'p1', code: 'P2', label: 'P2 远期规划' },
      reuse: { tier: 'reuse', code: 'REUSE', label: 'REUSE 复用既有' },
      mock: { tier: 'mock', code: 'MOCK', label: 'MOCK 仅示意' }
    };
    var spec = rawFor ? { tier: 'p0', code: 'P0-FALLBACK', label: 'P0 一期兜底态' } : (map[v] || { tier: 'p0', code: v.toUpperCase(), label: raw });
    return {
      tier: spec.tier,
      code: spec.code,
      label: spec.label,
      note: el.getAttribute('data-scope-note') || '',
      fallback: el.getAttribute('data-scope-fallback') || '',
      p0Rule: (el.getAttribute('data-scope-p0') || '').trim().toLowerCase(),
      isP0Fallback: Boolean(rawFor)
    };
  }

  function findScopeContext(el) {
    var cur = el;
    var steps = 0;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'HTML' && steps < 12) {
      var meta = readElScopeMeta(cur);
      if (meta) {
        return {
          tier: meta.tier, code: meta.code, label: meta.label,
          note: meta.note, fallback: meta.fallback, p0Rule: meta.p0Rule,
          isP0Fallback: meta.isP0Fallback, selector: buildUniqueSelector(cur)
        };
      }
      cur = cur.parentElement;
      steps++;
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
        if (codes.length) return { raw: codes.join(', '), codes: codes, selector: buildUniqueSelector(cur) };
      }
      cur = cur.parentElement;
      steps++;
    }
    return null;
  }

  function extractCleanCaptionText(figEl) {
    if (!figEl) return '';
    var cap = figEl.querySelector ? figEl.querySelector('figcaption, .wf-diagram-bar') : null;
    if (cap) {
      var parts = [];
      var children = cap.childNodes || [];
      for (var i = 0; i < children.length; i++) {
        var ch = children[i];
        if (ch.nodeType === 1 && ch.classList && ch.classList.contains('wf-diagram-toolbar')) continue;
        parts.push(ch.textContent || '');
      }
      var joined = compactText(parts.join(' '), 60);
      if (joined) return joined;
    }
    return compactText((figEl.getAttribute && figEl.getAttribute('data-diagram-title')) || '', 60);
  }

  function findSemanticContext(el) {
    var ctx = [];
    var seen = {};
    function pushCtx(label, val) {
      var clean = compactText(val, 42);
      if (!clean) return;
      var key = label + ':' + clean;
      if (seen[key]) return;
      seen[key] = true;
      ctx.push(label + '「' + clean + '」');
    }
    var scopeInfo = findScopeContext(el);
    if (scopeInfo) pushCtx('范围', scopeInfo.label + (scopeInfo.note ? ' · ' + compactText(scopeInfo.note, 24) : ''));
    var reqInfo = findReqContext(el);
    if (reqInfo) pushCtx('需求', reqInfo.raw);

    var cur = el;
    var steps = 0;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'BODY' && steps < 10) {
      var tag = cur.tagName;
      if (tag === 'FIELDSET') { var lg = cur.querySelector(':scope > legend'); if (lg) pushCtx('区块', lg.textContent); }
      else if (tag === 'DETAILS') { var sm = cur.querySelector(':scope > summary'); if (sm) pushCtx('折叠项', sm.textContent); }
      else if (tag === 'DIALOG') { var hd = cur.querySelector(':scope > header'); if (hd) pushCtx('弹窗', hd.textContent); }
      else if (tag === 'FIGURE') { var figTxt = extractCleanCaptionText(cur); if (figTxt) pushCtx('图表', figTxt); }
      var slotName = cur.getAttribute('data-proto-slot'); if (slotName) pushCtx('Slot', slotName);
      var markTitle = cur.getAttribute('data-mark-title'); if (markTitle) pushCtx('标注', markTitle);
      var wfWhen = cur.getAttribute('data-wf-when'); if (wfWhen) pushCtx('条件', wfWhen);
      if (!seen._heading && (tag === 'SECTION' || tag === 'MAIN' || tag === 'ASIDE' || tag === 'ARTICLE')) {
        var h = cur.querySelector('h1, h2, h3');
        if (h) { seen._heading = true; pushCtx('标题', h.textContent); }
      }
      cur = cur.parentElement;
      steps++;
    }
    return ctx;
  }

  function describeNodeShort(el) {
    if (!el || el.nodeType !== 1) return '';
    var tag = el.tagName.toLowerCase();
    if (el.id) return tag + '#' + el.id;
    var cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    return cls.length ? (tag + '.' + cls.join('.')) : tag;
  }

  function collectLayoutInfo(el) {
    var rect = el.getBoundingClientRect();
    var cs = global.getComputedStyle ? global.getComputedStyle(el) : {};
    var warnings = [];

    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) {
      warnings.push('自身横向溢出 (scrollWidth ' + Math.round(el.scrollWidth) + 'px > clientWidth ' + Math.round(el.clientWidth) + 'px)');
    }
    if (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2 &&
        (cs.overflowY === 'hidden' || cs.overflowY === 'clip' || cs.overflow === 'hidden')) {
      warnings.push('自身纵向裁剪 (scrollHeight ' + Math.round(el.scrollHeight) + 'px > clientHeight ' + Math.round(el.clientHeight) + 'px)');
    }

    var cur = el.parentElement;
    var steps = 0;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'HTML' && steps < 6) {
      var pcs = global.getComputedStyle ? global.getComputedStyle(cur) : {};
      var clipsX = pcs.overflowX === 'hidden' || pcs.overflowX === 'clip' || pcs.overflowX === 'auto' || pcs.overflowX === 'scroll';
      var clipsY = pcs.overflowY === 'hidden' || pcs.overflowY === 'clip' || pcs.overflowY === 'auto' || pcs.overflowY === 'scroll';
      if (clipsX || clipsY) {
        var ar = cur.getBoundingClientRect();
        var edges = [];
        if (clipsX && rect.right > ar.right + 2) edges.push('右侧被裁 ' + Math.round(rect.right - ar.right) + 'px');
        if (clipsX && rect.left < ar.left - 2) edges.push('左侧被裁 ' + Math.round(ar.left - rect.left) + 'px');
        if (clipsY && rect.bottom > ar.bottom + 2) edges.push('底部被裁 ' + Math.round(rect.bottom - ar.bottom) + 'px');
        if (clipsY && rect.top < ar.top - 2) edges.push('顶部被裁 ' + Math.round(ar.top - rect.top) + 'px');
        if (edges.length) {
          warnings.push('被容器 `' + describeNodeShort(cur) + '` 遮挡 (' + edges.join('、') + ')');
          break;
        }
      }
      cur = cur.parentElement;
      steps++;
    }

    return {
      rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
      styles: { display: cs.display || '', position: cs.position || '', flexDirection: cs.flexDirection || '', overflow: (cs.overflowX || '') + '/' + (cs.overflowY || ''), fontSize: cs.fontSize || '', padding: cs.padding || '' },
      warnings: warnings
    };
  }

  function extractOpeningTag(el) {
    if (!el || el.nodeType !== 1) return '';
    var keep = ['id', 'class', 'role', 'type', 'name', 'href', 'onclick', 'onchange', 'oninput', 'data-wf-when', 'data-wf-set', 'data-wf-scenario', 'data-proto-slot', 'data-mark-title', 'data-scope', 'data-scope-note', 'data-scope-fallback', 'data-scope-for', 'data-req'];
    var parts = ['<' + el.tagName.toLowerCase()];
    for (var i = 0; i < keep.length; i++) {
      var val = el.getAttribute(keep[i]);
      if (val !== null && val !== '') parts.push(keep[i] + '="' + compactText(val, 64) + '"');
    }
    var st = el.getAttribute('style');
    if (st) parts.push('style="' + compactText(st, 80) + '"');
    var out = parts.join(' ') + '>';
    return out.length > 240 ? out.slice(0, 239) + '…' : out;
  }

  function collectSvgVisibleText(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    var t = node.tagName ? node.tagName.toLowerCase() : '';
    if (t === 'title' || t === 'desc') return '';
    var out = [];
    var kids = node.childNodes || [];
    for (var i = 0; i < kids.length; i++) {
      var txt = collectSvgVisibleText(kids[i]);
      if (txt) out.push(txt);
    }
    return out.join(' ');
  }

  function extractTextSnippet(el) {
    if (!el) return '';
    var tag = el.tagName ? el.tagName.toLowerCase() : '';
    var isSvg = (el.namespaceURI && el.namespaceURI.indexOf('svg') >= 0) || tag === 'svg' || tag === 'g' || tag === 'rect' || tag === 'path' || tag === 'text';
    if (isSvg) return compactText(collectSvgVisibleText(el), 120);
    var txt = typeof el.innerText === 'string' && el.innerText.trim() ? el.innerText : el.textContent;
    return compactText(txt || '', 120);
  }

  function buildAncestorChain(el) {
    var nodes = [];
    var cur = el;
    while (cur && cur.nodeType === 1 && cur.tagName !== 'BODY' && cur.tagName !== 'HTML') {
      nodes.unshift(cur);
      cur = cur.parentElement;
    }
    if (nodes.length > 8) nodes = nodes.slice(nodes.length - 8);
    inspectState.chainRefs = nodes;
    inspectState.activeChainIdx = nodes.length - 1;
    return nodes.map(function (n, idx) {
      return { idx: idx, label: describeNodeShort(n), tag: n.tagName.toLowerCase(), id: n.id || '' };
    });
  }

  function buildElementPayload(el, rebuildChain) {
    var chain = rebuildChain !== false
      ? buildAncestorChain(el)
      : inspectState.chainRefs.map(function (n, idx) {
          return { idx: idx, label: describeNodeShort(n), tag: n.tagName.toLowerCase(), id: n.id || '' };
        });
    var layout = collectLayoutInfo(el);
    var selector = buildUniqueSelector(el);
    var textSnippet = extractTextSnippet(el);
    var semCtx = findSemanticContext(el);
    var figEl = el.closest ? el.closest('figure.wf-diagram, .wf-diagram, figure') : null;
    var diagramCaption = figEl ? extractCleanCaptionText(figEl) : '';
    var inDiagramSvg = Boolean(el.closest && el.closest('.wf-diagram-svg'));
    var friendlyTitle = '';
    if (inDiagramSvg) {
      var diagPrefix = diagramCaption ? (((diagramCaption.match(/^(图\s*\d+)/) || [])[1]) || compactText(diagramCaption, 22)) : '流程图';
      friendlyTitle = textSnippet ? (diagPrefix + ' · 节点「' + compactText(textSnippet, 26) + '」') : diagPrefix;
    } else if (textSnippet) {
      friendlyTitle = '「' + compactText(textSnippet, 32) + '」';
    } else {
      for (var si = 0; si < semCtx.length; si++) {
        if (semCtx[si].indexOf('范围') !== 0 && semCtx[si].indexOf('需求') !== 0 && semCtx[si].indexOf('条件') !== 0) {
          friendlyTitle = semCtx[si];
          break;
        }
      }
      if (!friendlyTitle) friendlyTitle = selector;
    }
    return {
      kind: 'element',
      selector: selector,
      friendlyTitle: friendlyTitle,
      diagramCaption: diagramCaption,
      label: describeNodeShort(el),
      openingTag: extractOpeningTag(el),
      text: textSnippet,
      rect: layout.rect,
      styles: layout.styles,
      warnings: layout.warnings,
      semanticContext: semCtx,
      scope: findScopeContext(el),
      req: findReqContext(el),
      chain: chain,
      activeChainIdx: inspectState.activeChainIdx
    };
  }

  function rectsIntersect(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function nearestCommonAncestor(els) {
    if (!els || !els.length) return null;
    var firstChain = [];
    var cur = els[0];
    while (cur && cur.nodeType === 1 && cur.tagName !== 'HTML') {
      firstChain.push(cur);
      cur = cur.parentElement;
    }
    for (var i = 0; i < firstChain.length; i++) {
      var cand = firstChain[i];
      var allIn = true;
      for (var j = 1; j < els.length; j++) {
        if (!cand.contains(els[j])) { allIn = false; break; }
      }
      if (allIn && cand.tagName !== 'HTML') return cand;
    }
    return document.body;
  }

  function buildRegionPayload(regionRect) {
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var box = { left: regionRect.x, top: regionRect.y, right: regionRect.x + regionRect.w, bottom: regionRect.y + regionRect.h };
    var matched = [];
    var seenRect = {};
    document.querySelectorAll('button, a, input, select, textarea, fieldset, details, article, table, figure, dialog, section, header, aside, main, [id], [data-wf-when], [data-proto-slot], [data-mark-title], [data-scope], [data-scope-for], [data-req]').forEach(function (el) {
      if (isIgnoredInspectNode(el) || !I.isElementRenderable(el)) return;
      var r = el.getBoundingClientRect();
      if (r.width >= vw * 0.92 && r.height >= vh * 0.92) return;
      if (!rectsIntersect(box, r)) return;
      var rKey = Math.round(r.left) + ':' + Math.round(r.top) + ':' + Math.round(r.width) + ':' + Math.round(r.height);
      if (seenRect[rKey]) return;
      seenRect[rKey] = true;
      matched.push({ el: el, rect: r });
    });

    var filtered = matched.filter(function (entry) {
      var r = entry.rect;
      return !(r.width > regionRect.w * 2.2 && r.height > regionRect.h * 2.2 && matched.length > 3);
    });
    if (!filtered.length) filtered = matched;
    filtered.sort(function (a, b) {
      if (Math.abs(a.rect.top - b.rect.top) > 6) return a.rect.top - b.rect.top;
      return a.rect.left - b.rect.left;
    });

    var topEntries = filtered.slice(0, 8);
    var commonEl = nearestCommonAncestor(topEntries.map(function (x) { return x.el; }));
    var warnings = commonEl && commonEl !== document.body ? collectLayoutInfo(commonEl).warnings.slice() : [];
    topEntries.forEach(function (entry) {
      var lw = collectLayoutInfo(entry.el).warnings;
      if (lw.length && warnings.length < 4) warnings.push(describeNodeShort(entry.el) + ': ' + lw[0]);
    });

    return {
      kind: 'region',
      rect: regionRect,
      commonSelector: commonEl ? buildUniqueSelector(commonEl) : 'body',
      commonLabel: commonEl ? describeNodeShort(commonEl) : 'body',
      semanticContext: commonEl ? findSemanticContext(commonEl) : [],
      scope: commonEl ? findScopeContext(commonEl) : null,
      req: commonEl ? findReqContext(commonEl) : null,
      warnings: warnings,
      totalMatched: filtered.length,
      items: topEntries.map(function (entry) {
        return {
          selector: buildUniqueSelector(entry.el),
          label: describeNodeShort(entry.el),
          text: extractTextSnippet(entry.el),
          scope: findScopeContext(entry.el),
          req: findReqContext(entry.el),
          rect: { x: Math.round(entry.rect.left), y: Math.round(entry.rect.top), w: Math.round(entry.rect.width), h: Math.round(entry.rect.height) }
        };
      })
    };
  }

  function createInspectBox(cls, rect) {
    var box = document.createElement('div');
    box.className = cls;
    box.style.left = Math.round(rect.x) + 'px';
    box.style.top = Math.round(rect.y) + 'px';
    box.style.width = Math.max(2, Math.round(rect.w)) + 'px';
    box.style.height = Math.max(2, Math.round(rect.h)) + 'px';
    return box;
  }

  function createInspectHud(text, warnText, rect) {
    var vw = global.innerWidth || 1280;
    var vh = global.innerHeight || 800;
    var hud = document.createElement('div');
    hud.className = 'proto-inspect-hud';
    hud.textContent = text;
    if (warnText) {
      var ws = document.createElement('span');
      ws.className = 'warn';
      ws.textContent = warnText;
      hud.appendChild(ws);
    }
    var left = Math.max(6, Math.min(vw - 260, Math.round(rect.x)));
    var top = Math.round(rect.y) - 24;
    if (top < 6) top = Math.min(vh - 28, Math.round(rect.y + rect.h + 4));
    hud.style.left = left + 'px';
    hud.style.top = top + 'px';
    return hud;
  }

  function renderInspectOverlay() {
    var layer = ensureInspectLayer();
    if (!layer) return;
    layer.innerHTML = '';

    if (inspectState.enabled && inspectState.pins && inspectState.pins.length) {
      inspectState.pins.forEach(function (p) {
        var r = p.rect;
        if (p.selector) {
          try {
            var found = document.querySelector(p.selector);
            if (found && I.isElementRenderable(found)) {
              var fr = found.getBoundingClientRect();
              r = { x: fr.left, y: fr.top, w: fr.width, h: fr.height };
            }
          } catch (err) {}
        }
        if (!r || r.w <= 0 || r.h <= 0) return;
        layer.appendChild(createInspectBox('proto-inspect-pin-box' + (p.kind === 'region' ? ' region' : ''), r));
        var badge = document.createElement('div');
        badge.className = 'proto-inspect-pin' + (p.kind === 'region' ? ' region' : '');
        badge.textContent = String(p.no);
        badge.style.left = Math.max(2, Math.round(r.x - 8)) + 'px';
        badge.style.top = Math.max(2, Math.round(r.y - 8)) + 'px';
        layer.appendChild(badge);
      });
    }

    if (!inspectState.enabled) return;

    if (inspectState.lockedEl && document.contains(inspectState.lockedEl)) {
      var lInfo = collectLayoutInfo(inspectState.lockedEl);
      layer.appendChild(createInspectBox('proto-inspect-locked', lInfo.rect));
      var lWarn = lInfo.warnings.length ? ('⚠ ' + lInfo.warnings.length + ' 异常') : '';
      layer.appendChild(createInspectHud('已锁定 ' + describeNodeShort(inspectState.lockedEl) + ' · ' + lInfo.rect.w + '×' + lInfo.rect.h, lWarn, lInfo.rect));
    } else if (inspectState.lockedRegion) {
      var lr = inspectState.lockedRegion;
      layer.appendChild(createInspectBox('proto-inspect-locked', lr));
      layer.appendChild(createInspectHud('已框选区域 · ' + lr.w + '×' + lr.h, '', lr));
    }

    if (inspectState.dragging) {
      var mr = {
        x: Math.min(inspectState.startX, inspectState.curX),
        y: Math.min(inspectState.startY, inspectState.curY),
        w: Math.abs(inspectState.curX - inspectState.startX),
        h: Math.abs(inspectState.curY - inspectState.startY)
      };
      layer.appendChild(createInspectBox('proto-inspect-marquee', mr));
      layer.appendChild(createInspectHud('拖拽框选 ' + Math.round(mr.w) + '×' + Math.round(mr.h), '', mr));
    } else if (inspectState.hoverEl && inspectState.hoverEl !== inspectState.lockedEl && document.contains(inspectState.hoverEl)) {
      var hInfo = collectLayoutInfo(inspectState.hoverEl);
      layer.appendChild(createInspectBox('proto-inspect-hover', hInfo.rect));
      layer.appendChild(createInspectHud(describeNodeShort(inspectState.hoverEl) + ' · ' + hInfo.rect.w + '×' + hInfo.rect.h, hInfo.warnings.length ? '⚠ 溢出/裁剪' : '', hInfo.rect));
    }
  }

  function emitInspectPick(item) {
    I.postToParent({
      type: 'DEV_INSPECT_PICK',
      slot: inspectState.slot,
      filename: I.getCurrentFilename(),
      pathname: global.location.pathname,
      viewport: { w: global.innerWidth || 0, h: global.innerHeight || 0 },
      params: I.getParams(),
      item: item
    });
  }

  function selectInspectChainIdx(idx) {
    if (!inspectState.chainRefs.length) return;
    var safeIdx = Math.max(0, Math.min(inspectState.chainRefs.length - 1, idx));
    var el = inspectState.chainRefs[safeIdx];
    if (!el || !document.contains(el)) return;
    inspectState.activeChainIdx = safeIdx;
    inspectState.lockedRegion = null;
    inspectState.lockedEl = el;
    renderInspectOverlay();
    emitInspectPick(buildElementPayload(el, false));
  }

  function bindInspectListeners() {
    if (inspectState.listenersBound || typeof window === 'undefined') return;
    inspectState.listenersBound = true;

    global.addEventListener('mousedown', function (e) {
      if (!inspectState.enabled || e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      inspectState.pointerDown = true;
      inspectState.dragging = false;
      inspectState.startX = e.clientX; inspectState.startY = e.clientY;
      inspectState.curX = e.clientX; inspectState.curY = e.clientY;
      inspectState.startTarget = getInspectTarget(e.clientX, e.clientY);
    }, true);

    global.addEventListener('mousemove', function (e) {
      if (!inspectState.enabled) return;
      inspectState.curX = e.clientX; inspectState.curY = e.clientY;
      if (inspectState.pointerDown) {
        if (Math.hypot(e.clientX - inspectState.startX, e.clientY - inspectState.startY) >= 12) {
          inspectState.dragging = true;
          inspectState.hoverEl = null;
        }
      } else {
        inspectState.hoverEl = getInspectTarget(e.clientX, e.clientY);
      }
      renderInspectOverlay();
    }, true);

    global.addEventListener('mouseup', function (e) {
      if (!inspectState.enabled || !inspectState.pointerDown) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      var wasDragging = inspectState.dragging;
      inspectState.pointerDown = false;
      inspectState.dragging = false;
      if (wasDragging) {
        var regionRect = {
          x: Math.round(Math.min(inspectState.startX, e.clientX)),
          y: Math.round(Math.min(inspectState.startY, e.clientY)),
          w: Math.round(Math.abs(e.clientX - inspectState.startX)),
          h: Math.round(Math.abs(e.clientY - inspectState.startY))
        };
        inspectState.lockedEl = null;
        inspectState.lockedRegion = regionRect;
        inspectState.chainRefs = [];
        inspectState.activeChainIdx = -1;
        renderInspectOverlay();
        emitInspectPick(buildRegionPayload(regionRect));
      } else {
        var target = inspectState.startTarget || getInspectTarget(e.clientX, e.clientY);
        if (target && !isIgnoredInspectNode(target)) {
          inspectState.lockedRegion = null;
          inspectState.lockedEl = target;
          var payload = buildElementPayload(target, true);
          renderInspectOverlay();
          emitInspectPick(payload);
        }
      }
    }, true);

    global.addEventListener('click', function (e) {
      if (!inspectState.enabled) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }, true);

    global.addEventListener('keydown', function (e) {
      if (!inspectState.enabled) return;
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        setInspectMode(false);
        I.postToParent({ type: 'DEV_INSPECT_EXIT', slot: inspectState.slot });
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === '[') && inspectState.lockedEl && inspectState.activeChainIdx > 0) {
        e.preventDefault(); selectInspectChainIdx(inspectState.activeChainIdx - 1);
      } else if ((e.key === 'ArrowDown' || e.key === ']') && inspectState.lockedEl && inspectState.activeChainIdx < inspectState.chainRefs.length - 1) {
        e.preventDefault(); selectInspectChainIdx(inspectState.activeChainIdx + 1);
      }
    }, true);

    global.addEventListener('scroll', function () { if (inspectState.enabled) renderInspectOverlay(); }, true);
    global.addEventListener('resize', function () { if (inspectState.enabled) renderInspectOverlay(); });
  }

  function setInspectMode(enabled, slot) {
    bindInspectListeners();
    inspectState.enabled = Boolean(enabled);
    if (slot) inspectState.slot = slot;
    inspectState.pointerDown = false;
    inspectState.dragging = false;
    inspectState.hoverEl = null;
    if (!inspectState.enabled) {
      inspectState.lockedEl = null;
      inspectState.lockedRegion = null;
      inspectState.chainRefs = [];
      inspectState.activeChainIdx = -1;
    } else {
      var mp = I.getPlugin('marks');
      if (mp && typeof mp.onInspectOpen === 'function') mp.onInspectOpen();
    }
    if (document.body) document.body.style.cursor = inspectState.enabled ? 'crosshair' : '';
    renderInspectOverlay();
  }

  global.ProtoDevBridge._registerPlugin('inspect', {
    isEnabled: function () { return inspectState.enabled; },
    onLayoutDirty: function () { if (inspectState.enabled) renderInspectOverlay(); },
    onMessage: function (data) {
      if (data.type === 'DEV_INSPECT_MODE') {
        setInspectMode(data.enabled, data.slot);
      } else if (data.type === 'DEV_INSPECT_SELECT_CHAIN_IDX') {
        selectInspectChainIdx(Number(data.idx));
      } else if (data.type === 'DEV_INSPECT_COPY') {
        silentCopyText(data.text || '', function (ok) {
          I.postToParent({ type: 'DEV_INSPECT_COPY_RESULT', reqId: data.reqId, ok: ok });
        });
      } else if (data.type === 'DEV_INSPECT_SYNC_PINS') {
        inspectState.pins = Array.isArray(data.pins) ? data.pins : [];
        renderInspectOverlay();
      } else if (data.type === 'DEV_INSPECT_CLEAR_LOCK') {
        inspectState.lockedEl = null;
        inspectState.lockedRegion = null;
        inspectState.chainRefs = [];
        inspectState.activeChainIdx = -1;
        renderInspectOverlay();
      } else if (data.type === 'DEV_INSPECT_HIGHLIGHT_PIN') {
        if (data.selector) {
          try {
            var target = document.querySelector(data.selector);
            if (target && !isIgnoredInspectNode(target)) {
              if (target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
              inspectState.lockedRegion = null;
              inspectState.lockedEl = target;
              buildElementPayload(target, true);
              renderInspectOverlay();
              return;
            }
          } catch (err) {}
        }
        if (data.rect && data.rect.w > 0) {
          inspectState.lockedEl = null;
          inspectState.lockedRegion = data.rect;
          renderInspectOverlay();
        }
      }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);

(function (global) {
  'use strict';
  if (!global.ProtoDevBridge || !global.ProtoDevBridge._internal) return;

  var I = global.ProtoDevBridge._internal;

  var diagramState = {
    initialized: false,
    failed: false,
    loadingPromise: null,
    seq: 0,
    rafPending: false
  };

  function ensureDiagramStyles() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('proto-diagram-style')) return;
    var st = document.createElement('style');
    st.id = 'proto-diagram-style';
    st.textContent = [
      '.wf-diagram-toolbar{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto;}',
      '.wf-diagram-btn{min-height:22px !important;padding:1px 8px !important;font-size:11px !important;font-weight:600;border:1px solid #888;border-radius:3px;background:#fff;color:#111110;cursor:pointer;}',
      '.wf-diagram-btn:hover{background:#ecece8;}',
      '.wf-diagram-btn[aria-pressed="true"]{background:#111110;color:#fff;border-color:#111110;}',
      '.wf-diagram-hint{font-size:10px;font-weight:600;color:#333330;background:#ecece8;border:1px dashed #666660;border-radius:3px;padding:1px 6px;}',
      '.wf-diagram-svg{display:flex;justify-content:center;align-items:center;min-height:48px;}',
      '.wf-diagram-svg svg{max-width:100%;height:auto;display:block;}',
      '.wf-diagram-src{margin:0;padding:10px 12px;background:#f5f5f2;border:1px solid #b4b4ac;border-radius:3px;font-family:"SF Mono",Menlo,Consolas,monospace;font-size:11px;line-height:1.5;overflow-x:auto;color:#111110;white-space:pre;}',
      '.wf-diagram-status{font-size:11px;color:#666660;margin-bottom:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}',
      '.wf-diagram-status.is-error{color:#b91c1c;}',
      '.wf-mermaid-linkable{cursor:pointer !important;}',
      '.wf-mermaid-linkable:hover rect,.wf-mermaid-linkable:hover polygon,.wf-mermaid-linkable:hover circle,.wf-mermaid-linkable:hover path,.wf-mermaid-linkable:hover .label-container{stroke:#111110 !important;stroke-width:2.5px !important;filter:drop-shadow(0 2px 4px rgba(17,17,16,.22));}',
      '.wf-diagram-flash{outline:3px solid #111110 !important;outline-offset:3px;box-shadow:0 0 0 6px rgba(17,17,16,.14) !important;transition:outline .2s,box-shadow .2s;}',
      '#wf-diagram-lightbox{width:min(94vw,1220px);max-width:94vw;max-height:90vh;padding:0;border:2px solid #111110;border-radius:4px;box-shadow:6px 6px 0 #111110;background:#fff;color:#111110;}',
      '#wf-diagram-lightbox::backdrop{background:rgba(17,17,16,.55);}',
      '.wf-diagram-lb-hd{padding:10px 14px;border-bottom:1.5px solid #111110;background:#ecece8;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}',
      '.wf-diagram-lb-stage{padding:18px;overflow:auto;max-height:calc(90vh - 60px);background:#fff;display:flex;justify-content:center;align-items:flex-start;}',
      '.wf-diagram-lb-canvas{transform-origin:top center;transition:transform .12s ease-out;}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function configureMermaid(lib) {
    if (!lib) return null;
    if (!diagramState.initialized && typeof lib.initialize === 'function') {
      try {
        lib.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis' },
          sequence: { useMaxWidth: true },
          themeVariables: {
            background: '#ffffff',
            primaryColor: '#ffffff',
            primaryTextColor: '#111110',
            primaryBorderColor: '#111110',
            secondaryColor: '#ecece8',
            secondaryTextColor: '#111110',
            secondaryBorderColor: '#666660',
            tertiaryColor: '#f5f5f2',
            tertiaryTextColor: '#111110',
            tertiaryBorderColor: '#b4b4ac',
            lineColor: '#333330',
            textColor: '#111110',
            noteBkgColor: '#f5f5f2',
            noteTextColor: '#111110',
            noteBorderColor: '#111110',
            fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif',
            fontSize: '12px'
          }
        });
      } catch (err) {}
      diagramState.initialized = true;
    }
    return lib;
  }

  function loadScriptUrl(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (typeof document === 'undefined' || !document.head) {
        reject(new Error('No document head'));
        return;
      }
      var settled = false;
      var sc = document.createElement('script');
      sc.src = url;
      sc.async = true;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        if (sc.parentNode) sc.parentNode.removeChild(sc);
        reject(new Error('Timeout loading ' + url));
      }, timeoutMs || 4000);
      sc.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (global.mermaid) resolve(global.mermaid);
        else reject(new Error('Script loaded without window.mermaid: ' + url));
      };
      sc.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (sc.parentNode) sc.parentNode.removeChild(sc);
        reject(new Error('Failed to load ' + url));
      };
      document.head.appendChild(sc);
    });
  }

  function loadMermaidLibrary() {
    if (global.mermaid) return Promise.resolve(configureMermaid(global.mermaid));
    if (diagramState.failed) return Promise.reject(new Error('Mermaid unavailable'));
    if (diagramState.loadingPromise) return diagramState.loadingPromise;

    var candidates = [];
    var metaSrc = typeof document !== 'undefined' && document.querySelector
      ? document.querySelector('meta[name="proto-mermaid-src"]')
      : null;
    var customSrc = global.PROTO_MERMAID_SRC || (metaSrc && metaSrc.getAttribute ? metaSrc.getAttribute('content') : '');
    if (customSrc) candidates.push({ url: String(customSrc).trim(), timeout: 4000 });
    candidates.push({ url: '../../node_modules/mermaid/dist/mermaid.min.js', timeout: 2500 });
    candidates.push({ url: '/node_modules/mermaid/dist/mermaid.min.js', timeout: 2500 });

    var idx = 0;
    function tryNext() {
      if (global.mermaid) return Promise.resolve(configureMermaid(global.mermaid));
      if (idx >= candidates.length) {
        diagramState.failed = true;
        return Promise.reject(new Error('All Mermaid sources failed'));
      }
      var item = candidates[idx++];
      return loadScriptUrl(item.url, item.timeout).then(configureMermaid, tryNext);
    }

    diagramState.loadingPromise = tryNext().then(function (lib) {
      diagramState.loadingPromise = null;
      return lib;
    }, function (err) {
      diagramState.loadingPromise = null;
      throw err;
    });
    return diagramState.loadingPromise;
  }

  function fallbackCopyText(text, onDone) {
    if (typeof document === 'undefined' || !document.body) return;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      if (ta.select) ta.select();
      if (document.execCommand) document.execCommand('copy');
      if (ta.parentNode) ta.parentNode.removeChild(ta);
      if (typeof onDone === 'function') onDone();
    } catch (err) {}
  }

  function copyTextToClipboard(text, okMsg) {
    var payload = String(text || '');
    var notifyOk = function () { I.showToast(okMsg || '已复制 Mermaid 代码块'); };
    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === 'function') {
      try {
        var res = global.navigator.clipboard.writeText(payload);
        if (res && typeof res.then === 'function') {
          res.then(notifyOk, function () { fallbackCopyText(payload, notifyOk); });
          return;
        }
        notifyOk();
        return;
      } catch (err) {}
    }
    fallbackCopyText(payload, notifyOk);
  }

  function parseDiagramLinks(host) {
    if (!host) return {};
    if (host._wfDiagramLinks) return host._wfDiagramLinks;
    var raw = host.getAttribute ? host.getAttribute('data-diagram-links') : '';
    if (!raw && host.querySelector) {
      var jsonEl = host.querySelector('.wf-diagram-links');
      if (jsonEl) raw = jsonEl.textContent || '';
    }
    var parsed = {};
    if (raw) {
      try {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) parsed = obj;
      } catch (err) {}
    }
    host._wfDiagramLinks = parsed;
    return parsed;
  }

  function findMermaidNodeMatches(svgEl, nodeKey) {
    var matches = [];
    if (!svgEl || !nodeKey || !svgEl.querySelectorAll) return matches;
    var addUnique = function (el) {
      if (el && matches.indexOf(el) < 0) matches.push(el);
    };

    svgEl.querySelectorAll('[id]').forEach(function (candidate) {
      var id = candidate.getAttribute ? (candidate.getAttribute('id') || '') : (candidate.id || '');
      if (!id || id.indexOf('L-') === 0 || id.indexOf('LS-') === 0 || id.indexOf('LE-') === 0) return;
      var matched = id === nodeKey
        || id === 'flowchart-' + nodeKey || id.indexOf('flowchart-' + nodeKey + '-') === 0
        || id === 'state-' + nodeKey || id.indexOf('state-' + nodeKey + '-') === 0
        || id === 'classId-' + nodeKey || id.indexOf('classId-' + nodeKey + '-') === 0;
      if (matched) addUnique(candidate);
    });
    if (matches.length > 0) return matches;

    svgEl.querySelectorAll('.node, .statediagram-state, text.actor, .messageText, [data-node-id]').forEach(function (candidate) {
      var dataId = candidate.getAttribute ? candidate.getAttribute('data-node-id') : '';
      var txt = String(candidate.textContent || '').replace(/\s+/g, ' ').trim();
      var isActorOrMsg = candidate.classList && (candidate.classList.contains('actor') || candidate.classList.contains('messageText'));
      var matched = dataId === nodeKey || txt === nodeKey || txt.indexOf(nodeKey) === 0 || (isActorOrMsg && txt.indexOf(nodeKey) >= 0);
      if (!matched) return;
      if (candidate.tagName && candidate.tagName.toLowerCase() === 'text' && candidate.parentNode && candidate.parentNode.tagName && candidate.parentNode.tagName.toLowerCase() === 'g' && candidate.parentNode.querySelector && candidate.parentNode.querySelector('.actor')) {
        addUnique(candidate.parentNode);
      } else {
        addUnique(candidate);
      }
    });
    return matches;
  }

  function bindDiagramNodeLinks(host, svgEl, onBeforeNavigate) {
    if (!host || !svgEl) return 0;
    var links = parseDiagramLinks(host);
    var keys = Object.keys(links);
    if (!keys.length) return 0;
    var boundCount = 0;

    keys.forEach(function (nodeKey) {
      var target = String(links[nodeKey] || '').trim();
      if (!target) return;
      findMermaidNodeMatches(svgEl, nodeKey).forEach(function (nodeEl) {
        if (nodeEl.classList) nodeEl.classList.add('wf-mermaid-linkable');
        if (nodeEl.setAttribute) {
          nodeEl.setAttribute('data-wf-diagram-target', target);
          nodeEl.setAttribute('role', 'button');
        }
        if (typeof document !== 'undefined' && nodeEl.appendChild && !(nodeEl.querySelector && nodeEl.querySelector('title'))) {
          try {
            var ns = svgEl.namespaceURI || 'http://www.w3.org/2000/svg';
            var titleEl = document.createElementNS ? document.createElementNS(ns, 'title') : document.createElement('title');
            titleEl.textContent = '点击直达: ' + target;
            nodeEl.appendChild(titleEl);
          } catch (err) {}
        }
        boundCount++;
        if (nodeEl._wfDiagramLinkBound) return;
        nodeEl._wfDiagramLinkBound = true;
        nodeEl.addEventListener('click', function (e) {
          if (I.isInspectEnabled()) return;
          if (e && e.stopPropagation) e.stopPropagation();
          if (typeof onBeforeNavigate === 'function') onBeforeNavigate();
          if (target.indexOf('scenario:') === 0) {
            I.postToParent({ type: 'DEV_OPEN_SCENARIO', scenarioId: target.slice(9).trim() });
          } else if (target.charAt(0) === '#') {
            var anchor = document.getElementById(target.slice(1));
            if (anchor) {
              if (anchor.scrollIntoView) anchor.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (anchor.classList) {
                anchor.classList.add('wf-diagram-flash');
                setTimeout(function () { anchor.classList.remove('wf-diagram-flash'); }, 1500);
              }
            }
          } else {
            I.navigateWithDevParams(target);
          }
        });
      });
    });
    return boundCount;
  }

  function openDiagramLightbox(host, svgBox, titleText) {
    if (typeof document === 'undefined' || !document.body || !svgBox) return;
    var svgEl = svgBox.querySelector ? svgBox.querySelector('svg') : null;
    if (!svgEl) return;

    var dlg = document.getElementById('wf-diagram-lightbox');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'wf-diagram-lightbox';
      dlg.innerHTML = [
        '<header class="wf-diagram-lb-hd">',
        '  <span class="b fs12" data-lb-title>流程图预览</span>',
        '  <div class="row center gap4">',
        '    <button type="button" class="wf-diagram-btn" data-lb-zoom="out" title="缩小">−</button>',
        '    <span class="mono fs11" data-lb-scale style="min-width:44px;text-align:center">100%</span>',
        '    <button type="button" class="wf-diagram-btn" data-lb-zoom="in" title="放大">+</button>',
        '    <button type="button" class="wf-diagram-btn" data-lb-zoom="reset">适配</button>',
        '    <button type="button" class="wf-diagram-btn" data-lb-close>关闭 ×</button>',
        '  </div>',
        '</header>',
        '<div class="wf-diagram-lb-stage"><div class="wf-diagram-lb-canvas"></div></div>'
      ].join('');
      document.body.appendChild(dlg);
      dlg.addEventListener('click', function (e) {
        if (e.target === dlg) {
          if (dlg.close) dlg.close();
          else if (dlg.removeAttribute) dlg.removeAttribute('open');
        }
      });
    }

    var scale = 1;
    var titleNode = dlg.querySelector('[data-lb-title]');
    var scaleNode = dlg.querySelector('[data-lb-scale]');
    var canvas = dlg.querySelector('.wf-diagram-lb-canvas');
    if (titleNode) titleNode.textContent = titleText || '流程图放大预览';

    function applyZoom(nextScale) {
      scale = Math.max(0.6, Math.min(2.5, Math.round(nextScale * 10) / 10));
      if (canvas) canvas.style.transform = 'scale(' + scale + ')';
      if (scaleNode) scaleNode.textContent = Math.round(scale * 100) + '%';
    }

    if (canvas) {
      canvas.innerHTML = '';
      var cloned = svgEl.cloneNode ? svgEl.cloneNode(true) : svgEl;
      canvas.appendChild(cloned);
      bindDiagramNodeLinks(host, cloned, function () {
        if (dlg.close) dlg.close();
        else if (dlg.removeAttribute) dlg.removeAttribute('open');
      });
    }
    applyZoom(1);

    dlg.querySelector('[data-lb-zoom="in"]').onclick = function () { applyZoom(scale + 0.2); };
    dlg.querySelector('[data-lb-zoom="out"]').onclick = function () { applyZoom(scale - 0.2); };
    dlg.querySelector('[data-lb-zoom="reset"]').onclick = function () { applyZoom(1); };
    dlg.querySelector('[data-lb-close]').onclick = function () {
      if (dlg.close) dlg.close();
      else if (dlg.removeAttribute) dlg.removeAttribute('open');
    };

    if (typeof dlg.showModal === 'function') {
      try { if (!dlg.open) dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); }
    } else if (dlg.setAttribute) {
      dlg.setAttribute('open', '');
    }
  }

  function isDiagramVisible(host, el) {
    if (!host || !el) return false;
    var cur = host;
    while (cur && cur.nodeType === 1) {
      if (cur.hidden) return false;
      if (cur.getAttribute && cur.getAttribute('hidden') !== null) return false;
      if (cur.tagName === 'DETAILS' && !cur.open && !(cur.getAttribute && cur.getAttribute('open') !== null)) return false;
      cur = cur.parentElement;
    }
    if (host.getBoundingClientRect) {
      var rect = host.getBoundingClientRect();
      if (rect && rect.width <= 0) return false;
    }
    return true;
  }

  function prepareDiagramNode(el) {
    if (!el || el._wfDiagramPrepared) return el && el._wfDiagramMeta ? el._wfDiagramMeta : null;
    var rawSrc = (el.textContent || '').trim();
    el._wfDiagramPrepared = true;
    el._wfMermaidSrc = rawSrc;

    var host = el.closest ? el.closest('.wf-diagram') : null;
    if (!host && el.parentNode) {
      host = document.createElement('div');
      host.className = 'wf-diagram';
      el.parentNode.insertBefore(host, el);
      host.appendChild(el);
    }
    if (!host) return null;

    var bodyEl = host.querySelector ? host.querySelector('.wf-diagram-body') : null;
    if (!bodyEl) {
      bodyEl = document.createElement('div');
      bodyEl.className = 'wf-diagram-body';
      if (el.parentNode === host) {
        host.insertBefore(bodyEl, el);
        bodyEl.appendChild(el);
      } else {
        host.appendChild(bodyEl);
      }
    }

    var caption = host.querySelector ? host.querySelector('figcaption, .wf-diagram-bar') : null;
    if (!caption) {
      caption = document.createElement('div');
      caption.className = 'wf-diagram-bar';
      var titleSpan = document.createElement('span');
      titleSpan.textContent = host.getAttribute('data-diagram-title') || '流程与状态图';
      caption.appendChild(titleSpan);
      if (host.children && host.children.length > 0) host.insertBefore(caption, host.children[0]);
      else host.appendChild(caption);
    }

    var titleText = caption.textContent ? caption.textContent.trim() : '流程图';
    var statusEl = document.createElement('div');
    statusEl.className = 'wf-diagram-status';
    statusEl.textContent = '正在准备图形预览...';

    var svgBox = document.createElement('div');
    svgBox.className = 'wf-diagram-svg';
    svgBox.hidden = true;

    var srcBox = document.createElement('pre');
    srcBox.className = 'wf-diagram-src';
    srcBox.textContent = rawSrc;
    srcBox.hidden = false;

    el.hidden = true;
    bodyEl.appendChild(statusEl);
    bodyEl.appendChild(svgBox);
    bodyEl.appendChild(srcBox);

    var zoomBtn = null;
    var srcBtn = null;
    var toolbar = caption.querySelector ? caption.querySelector('.wf-diagram-toolbar') : null;
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'wf-diagram-toolbar';
      if (Object.keys(parseDiagramLinks(host)).length > 0) {
        var hint = document.createElement('span');
        hint.className = 'wf-diagram-hint';
        hint.textContent = '点击节点直达原型';
        toolbar.appendChild(hint);
      }

      zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'wf-diagram-btn';
      zoomBtn.textContent = '放大';
      zoomBtn.hidden = true;
      zoomBtn.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        openDiagramLightbox(host, svgBox, titleText);
      });

      srcBtn = document.createElement('button');
      srcBtn.type = 'button';
      srcBtn.className = 'wf-diagram-btn';
      srcBtn.textContent = '源码';
      srcBtn.setAttribute('aria-pressed', 'false');
      srcBtn.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        var showSrc = srcBox.hidden;
        srcBox.hidden = !showSrc;
        svgBox.hidden = showSrc || !svgBox._hasSvg;
        srcBtn.setAttribute('aria-pressed', showSrc ? 'true' : 'false');
      });

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'wf-diagram-btn';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        copyTextToClipboard('```mermaid\n' + rawSrc + '\n```', '已复制 Mermaid 代码块');
      });

      toolbar.appendChild(zoomBtn);
      toolbar.appendChild(srcBtn);
      toolbar.appendChild(copyBtn);
      caption.appendChild(toolbar);
    }

    var meta = { el: el, host: host, rawSrc: rawSrc, statusEl: statusEl, svgBox: svgBox, srcBox: srcBox, zoomBtn: zoomBtn, srcBtn: srcBtn, state: 'pending' };
    el._wfDiagramMeta = meta;
    return meta;
  }

  function renderDiagramMeta(meta) {
    if (!meta || meta.state === 'rendering' || meta.state === 'done') return;
    if (!isDiagramVisible(meta.host, meta.el)) return;

    meta.state = 'rendering';
    meta.statusEl.className = 'wf-diagram-status';
    meta.statusEl.textContent = '正在渲染 Mermaid 图形...';
    meta.statusEl.hidden = false;

    loadMermaidLibrary().then(function (lib) {
      if (!lib || typeof lib.render !== 'function') throw new Error('Mermaid render API unavailable');
      var renderId = 'wf-mmd-' + (++diagramState.seq);

      var onSuccess = function (res) {
        var svgCode = typeof res === 'string' ? res : (res && res.svg ? res.svg : '');
        meta.svgBox.innerHTML = svgCode;
        if (res && typeof res.bindFunctions === 'function') {
          try { res.bindFunctions(meta.svgBox); } catch (err) {}
        }
        meta.svgBox._hasSvg = Boolean(svgCode);
        meta.svgBox.hidden = false;
        meta.srcBox.hidden = true;
        meta.statusEl.hidden = true;
        if (meta.zoomBtn) meta.zoomBtn.hidden = !svgCode;
        if (meta.srcBtn) meta.srcBtn.setAttribute('aria-pressed', 'false');
        meta.state = 'done';
        var svgEl = meta.svgBox.querySelector ? meta.svgBox.querySelector('svg') : null;
        if (svgEl) bindDiagramNodeLinks(meta.host, svgEl);
      };

      var onError = function (err) {
        meta.state = 'error';
        meta.svgBox.hidden = true;
        meta.srcBox.hidden = false;
        if (meta.zoomBtn) meta.zoomBtn.hidden = true;
        meta.statusEl.className = 'wf-diagram-status is-error';
        meta.statusEl.textContent = 'Mermaid 语法解析失败：' + (err && err.message ? err.message : '请检查源码');
        meta.statusEl.hidden = false;
      };

      try {
        var result = lib.render(renderId, meta.rawSrc);
        if (result && typeof result.then === 'function') result.then(onSuccess, onError);
        else onSuccess(result);
      } catch (syncErr) {
        onError(syncErr);
      }
    }, function () {
      meta.state = 'offline';
      meta.svgBox.hidden = true;
      meta.srcBox.hidden = false;
      if (meta.zoomBtn) meta.zoomBtn.hidden = true;
      meta.statusEl.className = 'wf-diagram-status';
      meta.statusEl.textContent = '未能加载 Mermaid 引擎（离线或路径不可达）· 已显示源码';
      meta.statusEl.hidden = false;
    });
  }

  function renderVisibleDiagrams() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var nodes = document.querySelectorAll('.mermaid');
    if (!nodes || !nodes.length) return;
    ensureDiagramStyles();
    nodes.forEach(function (el) {
      var meta = prepareDiagramNode(el);
      if (meta && (meta.state === 'pending' || meta.state === 'error')) renderDiagramMeta(meta);
    });
  }

  function scheduleDiagramRefresh() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    var nodes = document.querySelectorAll('.mermaid');
    if (!nodes || !nodes.length) return;
    if (diagramState.rafPending || typeof global.requestAnimationFrame !== 'function') {
      if (!diagramState.rafPending) renderVisibleDiagrams();
      return;
    }
    diagramState.rafPending = true;
    global.requestAnimationFrame(function () {
      diagramState.rafPending = false;
      renderVisibleDiagrams();
    });
  }

  global.ProtoDevBridge._registerPlugin('mermaid', {
    scheduleRefresh: scheduleDiagramRefresh
  });
})(typeof window !== 'undefined' ? window : globalThis);

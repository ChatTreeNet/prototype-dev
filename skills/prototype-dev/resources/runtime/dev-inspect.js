(function () {
  'use strict';

  var S = window.__PROTO_DEV_SHELL__;
  if (!S) return;

  var inspectModeEnabled = false;
  var inspectPanelVisible = false;
  var INSPECT_AUTOCOPY_KEY = 'proto_dev_inspect_autocopy';
  var inspectAutoCopy = false;
  var inspectCopyReqSeq = 0;
  var pendingInspectCopy = null;
  var inspectToastTimer = null;
  var currentInspectPick = null;
  var inspectQueue = [];
  var nextInspectQueueId = 1;

  function loadInspectAutoCopyPreference() {
    try {
      var stored = localStorage.getItem(INSPECT_AUTOCOPY_KEY);
      if (stored === '0') inspectAutoCopy = false;
      else if (stored === '1') inspectAutoCopy = true;
    } catch (err) { inspectAutoCopy = false; }
  }

  function toggleInspectAutoCopy(forceState) {
    inspectAutoCopy = typeof forceState === 'boolean' ? forceState : !inspectAutoCopy;
    try { localStorage.setItem(INSPECT_AUTOCOPY_KEY, inspectAutoCopy ? '1' : '0'); } catch (err) {}
    if (!inspectAutoCopy) {
      if (pendingInspectCopy && pendingInspectCopy.timer) clearTimeout(pendingInspectCopy.timer);
      pendingInspectCopy = null;
      hideInspectToast();
    }
    updateInspectControlsUI();
  }

  function updateInspectControlsUI() {
    var currentMode = S.getCurrentMode();
    var btn = document.getElementById('btnInspectMode');
    var lbl = document.getElementById('inspectBtnLabel');
    var badge = document.getElementById('inspectBtnBadge');
    var hint = document.getElementById('inspectActiveHint');
    var floatBtn = document.getElementById('btnFloatInspect');
    var floatLbl = document.getElementById('floatInspectLabel');
    var floatPanelBtn = document.getElementById('btnFloatInspectPanel');
    var floatPanelLbl = document.getElementById('floatInspectPanelLabel');
    var floatCnt = document.getElementById('floatInspectCount');
    var hasPanelEntry = inspectQueue.length > 0 || (inspectModeEnabled && Boolean(currentInspectPick));

    if (btn) btn.className = 'dev-inspect-btn' + (inspectModeEnabled ? ' is-on' : '');
    if (lbl) lbl.textContent = inspectModeEnabled ? 'Inspect ON · 点击/框选' : 'Agent Inspect (选区定位)';
    if (badge) badge.textContent = inspectQueue.length ? ('清单 ' + inspectQueue.length) : (inspectModeEnabled ? 'Esc退出' : 'I');
    if (hint) hint.classList.toggle('hidden', !inspectModeEnabled);
    if (floatBtn) floatBtn.classList.toggle('is-active', inspectModeEnabled);
    if (floatLbl) floatLbl.textContent = inspectModeEnabled ? '定位中' : '定位';

    var quickBtn = document.getElementById('btnQuickInspect');
    var quickLbl = document.getElementById('quickInspectLabel');
    if (quickBtn) quickBtn.className = 'dev-quick-btn ' + (inspectModeEnabled ? 'is-active-indigo' : 'is-indigo');
    if (quickLbl) quickLbl.textContent = inspectModeEnabled ? '定位中' : (inspectQueue.length > 0 ? ('定位(' + inspectQueue.length + ')') : '定位');

    if (floatPanelBtn) {
      floatPanelBtn.classList.toggle('hidden', !hasPanelEntry);
      floatPanelBtn.classList.toggle('is-open', inspectPanelVisible);
    }
    if (floatPanelLbl) floatPanelLbl.textContent = inspectQueue.length > 0 ? '清单' : '结果';
    if (floatCnt) {
      floatCnt.textContent = String(inspectQueue.length);
      floatCnt.classList.toggle('hidden', inspectQueue.length === 0);
    }

    var floatBar = document.getElementById('floatToolbar');
    var miniBadge = document.getElementById('floatMiniBadge');
    if (floatBar) floatBar.classList.toggle('has-active-inspect', inspectModeEnabled || inspectQueue.length > 0);
    if (miniBadge) {
      if (inspectQueue.length > 0) { miniBadge.textContent = String(inspectQueue.length); miniBadge.classList.remove('hidden'); }
      else if (inspectModeEnabled) { miniBadge.textContent = 'ON'; miniBadge.classList.remove('hidden'); }
      else miniBadge.classList.add('hidden');
    }

    var autoCopyBtn = document.getElementById('btnInspectAutoCopy');
    if (autoCopyBtn) {
      autoCopyBtn.textContent = inspectAutoCopy ? '自动复制: 开' : '自动复制: 关';
      autoCopyBtn.style.borderColor = inspectAutoCopy ? '#059669' : '#374151';
      autoCopyBtn.style.color = inspectAutoCopy ? '#6ee7b7' : '#d1d5db';
    }
    var toastEl = document.getElementById('inspectToast');
    if (toastEl) toastEl.classList.toggle('is-comparison', currentMode === 'comparison');
  }

  function hideInspectToast() {
    if (inspectToastTimer) { clearTimeout(inspectToastTimer); inspectToastTimer = null; }
    var toast = document.getElementById('inspectToast');
    if (toast) toast.classList.add('hidden');
  }
  function pauseInspectToastTimer() {
    if (inspectToastTimer) { clearTimeout(inspectToastTimer); inspectToastTimer = null; }
  }
  function resumeInspectToastTimer() {
    var toast = document.getElementById('inspectToast');
    if (!toast || toast.classList.contains('hidden')) return;
    pauseInspectToastTimer();
    inspectToastTimer = setTimeout(hideInspectToast, 2600);
  }

  function showInspectToast(summary, copied, canStepParent) {
    var toast = document.getElementById('inspectToast');
    var icon = document.getElementById('inspectToastIcon');
    var msgEl = document.getElementById('inspectToastMsg');
    var copyBtn = document.getElementById('btnInspectToastCopy');
    var parentBtn = document.getElementById('btnInspectToastParent');
    if (!toast || !msgEl) return;

    toast.classList.toggle('is-comparison', S.getCurrentMode() === 'comparison');
    toast.classList.toggle('is-warn', !copied);
    if (icon) { icon.textContent = copied ? '✓' : 'ⓘ'; icon.style.color = copied ? '#34d399' : '#fbbf24'; }
    msgEl.textContent = copied ? ('✓ 已复制 ' + summary + ' · 可直接粘贴给 Agent') : ('已定位 ' + summary + '（请点右侧复制）');
    if (copyBtn) copyBtn.classList.toggle('hidden', Boolean(copied));
    if (parentBtn) {
      parentBtn.disabled = !canStepParent;
      parentBtn.classList.toggle('opacity-40', !canStepParent);
      parentBtn.classList.toggle('pointer-events-none', !canStepParent);
    }
    toast.classList.remove('hidden');
    pauseInspectToastTimer();
    inspectToastTimer = setTimeout(hideInspectToast, copied ? 3200 : 5000);
  }

  function finishInspectAutoCopy(summary, copied, canStepParent) {
    showInspectToast(summary, copied, canStepParent);
    if (copied) {
      var copyBtn = document.getElementById('btnCopyCurrentInspect');
      if (copyBtn) {
        if (!copyBtn.dataset.origHtml) copyBtn.dataset.origHtml = copyBtn.innerHTML;
        clearTimeout(copyBtn._flashTimer);
        copyBtn.innerHTML = '✓ 已自动复制';
        copyBtn._flashTimer = setTimeout(function () { if (copyBtn.dataset.origHtml) copyBtn.innerHTML = copyBtn.dataset.origHtml; }, 1200);
      }
    }
  }

  function buildInspectContextMeta(pick) {
    var slot = pick && pick.slot ? pick.slot : 1;
    var vp = S.viewports[slot === 2 ? 'right' : 'left'] || S.viewports.left;
    var prdPage = S.getPrdPage();
    var blueprintPage = S.getBlueprintPage();
    var usePrd = slot === 1 && prdPage && ((pick && pick.filename === prdPage.file) || S.isPrdActive());
    var useBp = !usePrd && slot === 1 && blueprintPage && ((pick && pick.filename === blueprintPage.file) || S.isBlueprintActive());
    var page = usePrd ? prdPage : (useBp ? blueprintPage : ((pick && pick.filename ? S.getPageByFile(pick.filename) : null) || S.getPageById(vp.pageId)));
    var dev = S.getDeviceById(vp.device);
    var activeScId = S.getActiveScenarioId();
    var scenario = activeScId ? S.scenariosList.find(function (s) { return s.id === activeScId; }) : null;
    var paramPairs = [];
    var pObj = (pick && pick.params) || (usePrd ? S.getPrdParams() : (useBp ? S.getBlueprintParams() : vp.params)) || {};
    Object.keys(pObj).forEach(function (k) {
      if (k !== 'dev_device' && k !== 'dev_ua' && pObj[k] !== undefined && pObj[k] !== '') paramPairs.push(k + '=' + pObj[k]);
    });
    return {
      slot: slot,
      sideLabel: S.getCurrentMode() === 'comparison' ? (slot === 2 ? 'Right' : 'Left') : '',
      protoName: S.config.name || S.config.id || 'Prototype',
      file: (pick && pick.filename) || (page && page.file) || '',
      pageTitle: page ? page.title : '',
      deviceLabel: usePrd ? 'Living PRD' : (useBp ? 'Blueprint' : (dev ? (dev.name + ' (' + dev.width + '×' + dev.height + ')') : '')),
      viewportLabel: pick && pick.viewport ? (pick.viewport.w + '×' + pick.viewport.h) : '',
      scenarioTitle: scenario ? scenario.title : '',
      paramsQuery: paramPairs.join('&')
    };
  }

  function formatInspectEntryMarkdown(entry, headingPrefix) {
    var meta = entry.meta || buildInspectContextMeta(entry);
    var item = entry.item;
    var lines = [];
    var sideTag = meta.sideLabel ? (' [' + meta.sideLabel + ']') : '';
    var targetTitle = item.kind === 'region' ? ('区域框选 (' + item.rect.w + '×' + item.rect.h + ')') : (item.friendlyTitle || ('`' + item.selector + '`'));
    lines.push((headingPrefix || '### ') + '[' + meta.file + '] ' + targetTitle + sideTag);

    var compactParams = meta.paramsQuery ? meta.paramsQuery.split('&').filter(function (p) { return p && p !== 'notes=show'; }).join('&') : '';
    var ctxSem = Array.isArray(item.semanticContext) ? item.semanticContext.filter(function (s) { return s.indexOf('范围') !== 0 && s.indexOf('需求') !== 0 && s.indexOf('条件') !== 0; }).slice(0, 3) : [];
    var ctxParts = [];
    if (meta.scenarioTitle) ctxParts.push(meta.scenarioTitle);
    if (compactParams) ctxParts.push('`' + compactParams + '`');
    if (ctxSem.length) ctxParts.push(ctxSem.join(' · '));
    if (ctxParts.length) lines.push('- **上下文**: ' + ctxParts.join(' | '));

    if (item.scope || (item.req && item.req.raw)) {
      var scopeBits = [];
      if (item.scope) {
        var sText = '`' + item.scope.code + '` (' + item.scope.label + ')';
        if (item.scope.fallback) sText += ' · 兜底: ' + item.scope.fallback;
        scopeBits.push(sText);
      }
      if (item.req && item.req.raw) scopeBits.push('需求: `' + item.req.raw + '`');
      lines.push('- **范围/需求**: ' + scopeBits.join(' | '));
    }

    if (item.kind === 'element') {
      var locLine = '`' + item.selector + '` (`' + item.rect.w + '×' + item.rect.h + '`)';
      if (item.text && (!item.friendlyTitle || item.friendlyTitle.indexOf(item.text.slice(0, 12)) < 0)) locLine += ' — "' + item.text + '"';
      lines.push('- **定位**: ' + locLine);
    } else {
      lines.push('- **共同容器**: `' + item.commonSelector + '` (`x=' + item.rect.x + ', y=' + item.rect.y + ', w=' + item.rect.w + ', h=' + item.rect.h + '`)');
      if (item.items && item.items.length) {
        lines.push('- **框内元素 (' + item.items.length + '/' + item.totalMatched + ')**:');
        item.items.forEach(function (sub) {
          var subTags = [];
          if (sub.scope) subTags.push(sub.scope.code);
          if (sub.req && sub.req.raw) subTags.push(sub.req.raw);
          lines.push('  - ' + (subTags.length ? ('[' + subTags.join(' | ') + '] ') : '') + '`' + sub.selector + '` (`' + sub.rect.w + '×' + sub.rect.h + '`)' + (sub.text ? (' — "' + sub.text + '"') : ''));
        });
      }
    }
    if (item.warnings && item.warnings.length) {
      var diagRect = item.rect ? (' (`x=' + item.rect.x + ', y=' + item.rect.y + ', w=' + item.rect.w + ', h=' + item.rect.h + (item.styles && item.styles.overflow ? ('; overflow: ' + item.styles.overflow) : '') + '`)') : '';
      lines.push('- **布局诊断**: ⚠ ' + item.warnings.join('；') + diagRect);
    }
    if (entry.comment) lines.push('- **修改意图**: ' + entry.comment);
    return lines.join('\n');
  }

  function formatQueueMarkdown() {
    if (!inspectQueue.length) return '';
    return '## 原型元素定位反馈（' + (S.config.name || S.config.id || 'Prototype') + ' · 共 ' + inspectQueue.length + ' 处）\n\n' +
      inspectQueue.map(function (entry, idx) { return formatInspectEntryMarkdown(entry, '### #' + (idx + 1) + ' '); }).join('\n\n');
  }

  function autoCopyCurrentInspectPick() {
    if (!currentInspectPick || !currentInspectPick.item) return;
    var item = currentInspectPick.item;
    var meta = buildInspectContextMeta(currentInspectPick);
    var commentEl = document.getElementById('inspectCommentInput');
    var md = formatInspectEntryMarkdown({
      slot: currentInspectPick.slot, filename: currentInspectPick.filename,
      viewport: currentInspectPick.viewport, params: currentInspectPick.params,
      item: item, meta: meta, comment: commentEl ? commentEl.value.trim() : ''
    });
    var summary = '[' + meta.file + '] ' + (item.kind === 'region' ? ('区域框选 (' + item.rect.w + '×' + item.rect.h + ')') : (item.friendlyTitle || item.selector));
    var canStepParent = Boolean(item.kind === 'element' && typeof item.activeChainIdx === 'number' && item.activeChainIdx > 0);

    if (pendingInspectCopy && pendingInspectCopy.timer) clearTimeout(pendingInspectCopy.timer);
    pendingInspectCopy = null;

    var slot = currentInspectPick.slot || 1;
    if (typeof document.hasFocus === 'function' && document.hasFocus()) {
      S.silentCopyTextInParent(md, function (ok) { finishInspectAutoCopy(summary, ok, canStepParent); });
      return;
    }

    var reqId = ++inspectCopyReqSeq;
    var fallbackTimer = setTimeout(function () {
      if (!pendingInspectCopy || pendingInspectCopy.reqId !== reqId) return;
      var cur = pendingInspectCopy;
      pendingInspectCopy = null;
      S.silentCopyTextInParent(cur.md, function (ok) { finishInspectAutoCopy(cur.summary, ok, cur.canStepParent); });
    }, 250);
    pendingInspectCopy = { reqId: reqId, md: md, summary: summary, canStepParent: canStepParent, timer: fallbackTimer };
    S.postToSlot(slot, { type: 'DEV_INSPECT_COPY', reqId: reqId, text: md });
  }

  function syncInspectPinsToSlot(slot) {
    var vpKey = slot === 2 ? 'right' : 'left';
    var page = (slot === 1 && S.isBlueprintActive()) ? S.getBlueprintPage() : S.getPageById(S.viewports[vpKey].pageId);
    var pins = [];
    if (inspectModeEnabled && page) {
      inspectQueue.forEach(function (entry, idx) {
        if (entry.filename === page.file && entry.slot === slot) {
          pins.push({ no: idx + 1, kind: entry.item.kind, selector: entry.item.selector || '', rect: entry.item.rect });
        }
      });
    }
    S.postToSlot(slot, { type: 'DEV_INSPECT_SYNC_PINS', pins: pins });
  }

  function syncInspectToSlot(slot) {
    S.postToSlot(slot, { type: 'DEV_INSPECT_MODE', enabled: inspectModeEnabled, slot: slot });
    syncInspectPinsToSlot(slot);
  }

  function toggleInspectPanel(forceState) {
    var panel = document.getElementById('inspectPanel');
    if (!panel) return;
    inspectPanelVisible = typeof forceState === 'boolean' ? forceState : !inspectPanelVisible;
    panel.classList.toggle('translate-y-full', !inspectPanelVisible);
    panel.classList.toggle('is-comparison', S.getCurrentMode() === 'comparison');
    if (inspectPanelVisible && S.isNotesVisible()) S.hideNotes();
    updateInspectControlsUI();
  }

  function toggleInspectMode(forceState) {
    inspectModeEnabled = typeof forceState === 'boolean' ? forceState : !inspectModeEnabled;
    if (!inspectModeEnabled) {
      if (pendingInspectCopy && pendingInspectCopy.timer) clearTimeout(pendingInspectCopy.timer);
      pendingInspectCopy = null;
      hideInspectToast();
      toggleInspectPanel(false);
    }
    updateInspectControlsUI();
    syncInspectToSlot(1);
    if (S.getCurrentMode() === 'comparison') syncInspectToSlot(2);
  }

  function selectInspectBreadcrumb(idx) {
    if (currentInspectPick) S.postToSlot(currentInspectPick.slot || 1, { type: 'DEV_INSPECT_SELECT_CHAIN_IDX', idx: idx });
  }
  function stepInspectParent() {
    if (!currentInspectPick || !currentInspectPick.item) return;
    var item = currentInspectPick.item;
    if (item.kind === 'element' && typeof item.activeChainIdx === 'number' && item.activeChainIdx > 0) selectInspectBreadcrumb(item.activeChainIdx - 1);
  }
  function appendInspectQuickIntent(label) {
    var input = document.getElementById('inspectCommentInput');
    if (!input || !label) return;
    var tag = '[' + label + '] ';
    var cur = (input.value || '').trim();
    if (cur.indexOf(tag.trim()) < 0) input.value = cur ? (tag + cur) : tag;
    if (input.focus) input.focus();
    renderInspectCurrentPick();
  }

  function renderInspectCurrentPick() {
    var emptyEl = document.getElementById('inspectEmptyPick');
    var bodyEl = document.getElementById('inspectPickBody');
    var pillEl = document.getElementById('inspectContextPill');
    var bcEl = document.getElementById('inspectBreadcrumb');
    var selEl = document.getElementById('inspectSelectorLbl');
    var scopePillEl = document.getElementById('inspectScopePill');
    var reqPillEl = document.getElementById('inspectReqPill');
    var rectEl = document.getElementById('inspectRectLbl');
    var semEl = document.getElementById('inspectSemanticLbl');
    var warnBox = document.getElementById('inspectWarningsBox');
    var mdPre = document.getElementById('inspectMdPreview');
    var commentInput = document.getElementById('inspectCommentInput');

    if (!currentInspectPick || !currentInspectPick.item) {
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (bodyEl) bodyEl.classList.add('hidden');
      if (pillEl) pillEl.textContent = '等待画布选区…';
      return;
    }
    if (emptyEl) emptyEl.classList.add('hidden');
    if (bodyEl) bodyEl.classList.remove('hidden');

    var item = currentInspectPick.item;
    var meta = buildInspectContextMeta(currentInspectPick);
    if (pillEl) pillEl.textContent = meta.file + (meta.sideLabel ? (' [' + meta.sideLabel + ']') : '') + ' · ' + (item.kind === 'region' ? '区域框选' : '单元素');

    if (bcEl) {
      if (item.kind === 'element' && item.chain && item.chain.length) {
        bcEl.innerHTML = item.chain.map(function (c, i) {
          var active = i === item.activeChainIdx;
          return '<button type="button" onclick="selectInspectBreadcrumb(' + c.idx + ')" class="dev-chip-btn" style="' +
            (active ? 'background:#059669;border-color:#10b981;color:#fff;font-weight:600;' : '') + '">' + S.escapeHtml(c.label) + '</button>' +
            (i < item.chain.length - 1 ? '<span style="color:#4b5563;">›</span>' : '');
        }).join('');
      } else {
        bcEl.innerHTML = '<span style="color:#fcd34d;">框选容器: <code>' + S.escapeHtml(item.commonSelector || 'body') + '</code> (' + (item.totalMatched || 0) + ' 个匹配节点)</span>';
      }
    }
    var parentBtn = document.getElementById('btnInspectParent');
    if (parentBtn) {
      var canStep = item.kind === 'element' && typeof item.activeChainIdx === 'number' && item.activeChainIdx > 0;
      parentBtn.disabled = !canStep;
      parentBtn.classList.toggle('opacity-40', !canStep);
      parentBtn.classList.toggle('pointer-events-none', !canStep);
    }

    if (selEl) selEl.textContent = item.kind === 'region' ? ('[区域] ' + item.commonSelector) : item.selector;
    if (scopePillEl) {
      if (item.scope) {
        var cols = { p0: '#059669', p1: '#7c3aed', reuse: '#0284c7', mock: '#475569' };
        scopePillEl.style.background = cols[item.scope.tier] || '#059669';
        scopePillEl.style.color = '#fff';
        scopePillEl.textContent = item.scope.label;
        scopePillEl.classList.remove('hidden');
      } else scopePillEl.classList.add('hidden');
    }
    if (reqPillEl) {
      if (item.req && item.req.raw) { reqPillEl.textContent = item.req.raw; reqPillEl.classList.remove('hidden'); }
      else reqPillEl.classList.add('hidden');
    }
    if (rectEl) rectEl.textContent = item.rect.w + '×' + item.rect.h + ' @ ' + item.rect.x + ',' + item.rect.y;
    if (semEl) semEl.textContent = (item.semanticContext && item.semanticContext.length) ? item.semanticContext[0] : '';

    if (warnBox) {
      if (item.warnings && item.warnings.length) {
        warnBox.innerHTML = item.warnings.map(function (w) {
          return '<span class="dev-pill-tag" style="background:rgba(120,53,15,.7);border:1px solid #d97706;color:#fcd34d;">⚠ ' + S.escapeHtml(w) + '</span>';
        }).join('');
        warnBox.classList.remove('hidden');
      } else { warnBox.innerHTML = ''; warnBox.classList.add('hidden'); }
    }
    if (mdPre) {
      mdPre.textContent = formatInspectEntryMarkdown({
        slot: currentInspectPick.slot, filename: currentInspectPick.filename,
        viewport: currentInspectPick.viewport, params: currentInspectPick.params,
        item: item, meta: meta, comment: commentInput ? commentInput.value.trim() : ''
      });
    }
  }

  function renderInspectQueue() {
    var cntEl = document.getElementById('inspectQueueCount');
    var listEl = document.getElementById('inspectQueueList');
    var copyBtn = document.getElementById('btnCopyQueueInspect');
    var clearBtn = document.getElementById('btnClearQueueInspect');
    if (cntEl) cntEl.textContent = String(inspectQueue.length);
    if (copyBtn) copyBtn.disabled = inspectQueue.length === 0;
    if (clearBtn) clearBtn.disabled = inspectQueue.length === 0;
    if (!listEl) return;

    if (!inspectQueue.length) {
      listEl.innerHTML = '<div style="color:#6b7280;font-size:11px;padding:16px 8px;text-align:center;border:1px dashed #1f2937;border-radius:6px;">暂无加入清单的定位点<br>选中元素后点「+ 加入清单」可批量讨论</div>';
      updateInspectControlsUI();
      return;
    }

    listEl.innerHTML = inspectQueue.map(function (entry, idx) {
      var isRegion = entry.item.kind === 'region';
      var title = isRegion ? ('区域 ' + entry.item.rect.w + '×' + entry.item.rect.h) : entry.item.selector;
      var hasWarn = entry.item.warnings && entry.item.warnings.length > 0;
      return '<div onclick="focusInspectQueueItem(' + entry.id + ')" class="dev-queue-item">' +
        '<div class="min-w-0 flex-1">' +
          '<div style="display:flex;align-items:center;gap:6px;">' +
            '<span class="dev-pill-tag" style="border-radius:999px;background:' + (isRegion ? '#f59e0b;color:#111' : '#059669;color:#fff') + ';">#' + (idx + 1) + '</span>' +
            '<span class="truncate" style="font-family:monospace;color:#e5e7eb;">' + S.escapeHtml(title) + '</span>' +
            (hasWarn ? '<span style="color:#fbbf24;">⚠</span>' : '') +
          '</div>' +
          '<div class="truncate" style="font-size:10px;color:#9ca3af;margin-top:2px;">' +
            S.escapeHtml(entry.filename) + (entry.comment ? (' · ' + S.escapeHtml(entry.comment)) : (entry.item.text ? (' · "' + S.escapeHtml(entry.item.text) + '"') : '')) +
          '</div>' +
        '</div>' +
        '<button type="button" onclick="event.stopPropagation();removeInspectQueueItem(' + entry.id + ')" style="background:none;border:0;color:#6b7280;padding:0 4px;">×</button>' +
      '</div>';
    }).join('');
    updateInspectControlsUI();
  }

  function copyCurrentInspectMarkdown() {
    if (!currentInspectPick) return;
    var commentEl = document.getElementById('inspectCommentInput');
    var meta = buildInspectContextMeta(currentInspectPick);
    var md = formatInspectEntryMarkdown({
      slot: currentInspectPick.slot, filename: currentInspectPick.filename,
      viewport: currentInspectPick.viewport, params: currentInspectPick.params,
      item: currentInspectPick.item, meta: meta, comment: commentEl ? commentEl.value.trim() : ''
    });
    var toast = document.getElementById('inspectToast');
    var wasToastVisible = toast && !toast.classList.contains('hidden');
    S.copyTextWithFlash(md, document.getElementById('btnCopyCurrentInspect'), '✓ 已复制', function () {
      if (wasToastVisible) {
        var item = currentInspectPick.item;
        var summary = '[' + meta.file + '] ' + (item.kind === 'region' ? ('区域框选 (' + item.rect.w + '×' + item.rect.h + ')') : (item.friendlyTitle || item.selector));
        showInspectToast(summary, true, Boolean(item.kind === 'element' && typeof item.activeChainIdx === 'number' && item.activeChainIdx > 0));
      }
    });
  }

  function addCurrentInspectToQueue() {
    if (!currentInspectPick || !currentInspectPick.item) return;
    var commentEl = document.getElementById('inspectCommentInput');
    inspectQueue.push({
      id: nextInspectQueueId++, slot: currentInspectPick.slot || 1,
      filename: currentInspectPick.filename, viewport: currentInspectPick.viewport, params: currentInspectPick.params,
      meta: buildInspectContextMeta(currentInspectPick), item: currentInspectPick.item,
      comment: commentEl ? commentEl.value.trim() : ''
    });
    if (commentEl) commentEl.value = '';
    renderInspectCurrentPick(); renderInspectQueue(); syncInspectPinsToSlot(currentInspectPick.slot || 1);
  }

  function removeInspectQueueItem(id) {
    inspectQueue = inspectQueue.filter(function (x) { return x.id !== id; });
    renderInspectQueue(); syncInspectPinsToSlot(1);
    if (S.getCurrentMode() === 'comparison') syncInspectPinsToSlot(2);
  }
  function focusInspectQueueItem(id) {
    var entry = inspectQueue.find(function (x) { return x.id === id; });
    if (entry) S.postToSlot(entry.slot || 1, { type: 'DEV_INSPECT_HIGHLIGHT_PIN', selector: entry.item.selector || '', rect: entry.item.rect });
  }
  function copyQueueInspectMarkdown() {
    var md = formatQueueMarkdown();
    if (md) S.copyTextWithFlash(md, document.getElementById('btnCopyQueueInspect'), '✓ 已复制全部');
  }
  function clearInspectQueue() {
    inspectQueue = []; renderInspectQueue(); syncInspectPinsToSlot(1);
    if (S.getCurrentMode() === 'comparison') syncInspectPinsToSlot(2);
  }

  window.__PROTO_DEV_INSPECT__ = {
    init: function () {
      loadInspectAutoCopyPreference();
      var commentInput = document.getElementById('inspectCommentInput');
      if (commentInput) {
        commentInput.addEventListener('input', renderInspectCurrentPick);
        commentInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); addCurrentInspectToQueue(); } });
      }
      renderInspectQueue();
    },
    isModeEnabled: function () { return inspectModeEnabled; },
    isPanelVisible: function () { return inspectPanelVisible; },
    toggleMode: toggleInspectMode,
    togglePanel: toggleInspectPanel,
    syncSlot: syncInspectToSlot,
    handleMessage: function (data, slot) {
      if (data.type === 'DEV_TOGGLE_INSPECT') { toggleInspectMode(); return true; }
      if (data.type === 'DEV_INSPECT_EXIT') { toggleInspectMode(false); return true; }
      if (data.type === 'DEV_INSPECT_COPY_RESULT') {
        if (pendingInspectCopy && pendingInspectCopy.reqId === data.reqId) {
          var cur = pendingInspectCopy;
          if (cur.timer) clearTimeout(cur.timer);
          pendingInspectCopy = null;
          if (data.ok) finishInspectAutoCopy(cur.summary, true, cur.canStepParent);
          else S.silentCopyTextInParent(cur.md, function (ok) { finishInspectAutoCopy(cur.summary, ok, cur.canStepParent); });
        }
        return true;
      }
      if (data.type === 'DEV_INSPECT_PICK') {
        var page = S.getPageByPathname(data.pathname);
        currentInspectPick = { slot: slot, filename: page ? page.file : data.filename, viewport: data.viewport, params: data.params, item: data.item };
        renderInspectCurrentPick();
        if (inspectAutoCopy) autoCopyCurrentInspectPick();
        else if (!inspectPanelVisible) toggleInspectPanel(true);
        updateInspectControlsUI();
        return true;
      }
      return false;
    }
  };

  window.toggleInspectMode = toggleInspectMode; window.toggleInspectPanel = toggleInspectPanel;
  window.toggleInspectAutoCopy = toggleInspectAutoCopy;
  window.hideInspectToast = hideInspectToast; window.pauseInspectToastTimer = pauseInspectToastTimer; window.resumeInspectToastTimer = resumeInspectToastTimer;
  window.selectInspectBreadcrumb = selectInspectBreadcrumb; window.stepInspectParent = stepInspectParent;
  window.appendInspectQuickIntent = appendInspectQuickIntent;
  window.copyCurrentInspectMarkdown = copyCurrentInspectMarkdown;
  window.addCurrentInspectToQueue = addCurrentInspectToQueue;
  window.removeInspectQueueItem = removeInspectQueueItem;
  window.focusInspectQueueItem = focusInspectQueueItem;
  window.copyQueueInspectMarkdown = copyQueueInspectMarkdown;
  window.clearInspectQueue = clearInspectQueue;
})();

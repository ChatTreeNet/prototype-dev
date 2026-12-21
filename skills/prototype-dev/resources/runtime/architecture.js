(function () {
  'use strict';

  // The static checker and the browser read the same iteration index.
  function readIndex(tokens, options) {
    const index = new Map();
    for (const [i, token] of tokens.entries()) {
      if (token.type !== 'heading') continue;
      const id = token.text.match(/\{#iteration-([\w-]+)\}$/)?.[1];
      if (!id) continue;
      const summary = tokens[i + 1];
      if (summary?.type !== 'paragraph' || index.has(id)) throw new Error('Invalid summary for iteration ' + id);
      const link = summary.tokens.find(part => part.type === 'link' && /^\.\/technical-design-[\w-]+\.md$/.test(part.href));
      index.set(id, { summary: summary.tokens.map(part => part.text).join(''), path: link?.href });
    }
    for (const { value } of options) {
      if (value !== 'all' && !index.has(String(value))) throw new Error('Missing summary for iteration ' + value);
    }
    return index;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { readIndex };
    return;
  }

  const config = window.PROTO_DEV_CONFIG;
  const view = config.architecture;
  const filter = view.params?.iteration;
  const options = filter?.options || [];
  const iterations = document.querySelector('#iterations');
  const design = document.querySelector('#design');
  const outline = document.querySelector('#outline');
  const source = document.querySelector('#source');
  const status = document.querySelector('#status');
  let current;
  let request;

  function append(parent, tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function choose(parent, option, label) {
    const button = append(parent, 'button', label);
    button.type = 'button';
    button.dataset.wfSet = 'iteration=' + option.value;
  }

  for (const option of options) choose(iterations, option, option.label);
  iterations.hidden = !options.length;

  async function readMarkdown(url, signal) {
    const response = await fetch(url, { mode: 'same-origin', signal });
    if (!response.ok) throw new Error('Could not load ' + url.pathname);
    return marked.lexer(await response.text());
  }

  function showSummary(index, selected) {
    const all = selected.value === 'all';
    append(design, 'h1', all ? 'Designs by iteration' : selected.label + ' · Summary');
    for (const option of all ? options : [selected]) {
      if (option.value === 'all') continue;
      const entry = index.get(String(option.value));
      if (all) choose(design, option, option.label + (entry.path ? ' · Open design' : ' · Read summary'));
      append(design, 'p', entry.summary);
    }
    if (!all) append(design, 'small', 'This iteration has a summary only.');
  }

  function addLink(parent, token, base) {
    const link = append(parent, 'a', token.text);
    if (token.href.startsWith('#')) {
      link.href = token.href;
      return;
    }
    let url;
    try { url = new URL(token.href, base); } catch { return; }
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const prd = config.prd;
    if (prd?.sourceMarkdown && url.origin === location.origin &&
        url.pathname === new URL(prd.sourceMarkdown, location.href).pathname) {
      link.href = prd.file + url.hash;
    } else {
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }

  // Use Marked only as a lexer. No raw HTML, attributes or embedded resources from Markdown.
  function render(parent, tokens, base) {
    const tags = { paragraph: 'p', strong: 'strong', em: 'em', del: 'del', blockquote: 'blockquote',
      list_item: 'li', codespan: 'code', br: 'br', hr: 'hr' };
    for (const token of tokens) {
      if (token.type === 'space') continue;
      if (token.type === 'heading') {
        const heading = append(parent, 'h' + token.depth);
        render(heading, token.tokens, base);
        if (token.depth !== 2) continue;
        heading.id = 'section-' + (outline.childElementCount + 1);
        append(outline, 'a', heading.textContent).href = '#' + heading.id;
      } else if (token.type === 'code') {
        const pre = append(parent, 'pre', token.text);
        if (token.lang === 'mermaid') pre.className = 'mermaid';
      } else if (token.type === 'link') {
        addLink(parent, token, base);
      } else if (token.type === 'list') {
        render(append(parent, token.ordered ? 'ol' : 'ul'), token.items, base);
      } else if (token.type === 'table') {
        const table = append(parent, 'table');
        for (const [i, cells] of [token.header, ...token.rows].entries()) {
          const row = append(table, 'tr');
          for (const cell of cells) render(append(row, i ? 'td' : 'th'), cell.tokens, base);
        }
      } else {
        const container = tags[token.type] ? append(parent, tags[token.type]) : parent;
        if (token.tokens) render(container, token.tokens, base);
        else container.append(token.text ?? token.raw);
      }
    }
  }

  async function show({ iteration }) {
    const selected = options.find(option => String(option.value) === iteration)
      || options.find(option => option.value === filter.default) || options[0];
    if (request && current === selected) return;
    if (request) {
      request.abort();
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    }
    current = selected;
    request = new AbortController();
    const { signal } = request;
    design.replaceChildren();
    outline.replaceChildren();
    design.hidden = outline.hidden = source.hidden = true;
    status.hidden = false;
    status.textContent = 'Loading design…';
    try {
      if (!view.sourceMarkdown) throw new Error('Set architecture.sourceMarkdown in dev.config.js');
      let url = new URL(view.sourceMarkdown, location.href);
      let tokens = await readMarkdown(url, signal);
      if (signal.aborted) return;
      if (selected) {
        const index = readIndex(tokens, options);
        const path = index.get(String(selected.value))?.path;
        if (selected.value === 'all' || !path) {
          showSummary(index, selected);
          tokens = null;
        } else {
          url = new URL(path, url);
          tokens = await readMarkdown(url, signal);
          if (signal.aborted) return;
        }
      }
      if (tokens) {
        render(design, tokens, url);
        source.href = url.href;
        source.hidden = false;
      }
      design.hidden = false;
      status.hidden = true;
      outline.hidden = !outline.childElementCount;
      window.scrollTo(0, 0);
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
      ProtoDevBridge.refreshDiagrams();
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message;
    }
  }

  ProtoDevBridge.onParamsChange(show, { iteration: String(filter?.default ?? options[0]?.value ?? '') });
})();

# `dev.config.js` & `ProtoDevBridge` API Reference

## 1. Shared Runtime & Page Imports (`prototype/_runtime/`)

Prototypes scaffolded with `--shared` use `_runtime/` beside the prototype directory. Serve their common parent over HTTP on one origin.

- Install the bundled assets as a portable copy with `scripts/sync-runtime.sh <parent>`. The explicit `--upgrade` stages and verifies a complete copy before replacing the installed directory. Keep prototype-specific CSS and scripts inside the prototype.
- `dev.html`: Thin launcher loading `../_runtime/dev-shell.css`, `./dev.config.js`, `dev-shell-ui.js`, `dev-core.js`, `dev-inspect.js`. The workbench UI and bridge need no external assets.
- Business / meta `.html` pages include:
  ```html
  <link rel="stylesheet" href="../_runtime/wireframe.css">
  <script src="../_runtime/bridge-core.js"></script>
  ```
- **Automatic Lazy Plugins**: `bridge-core.js` automatically loads `bridge-marks.js` when `[data-mark]` exists and `notes !== 'hide'`, `bridge-scope.js` when scope markers exist or Scope Lens is activated, `bridge-mermaid.js` when `.mermaid` exists, and `bridge-inspect.js` when Inspect Mode activates.
- **Workbench shortcuts** work in the shell and its preview panes. Press `I` to toggle Inspect, `S` to cycle Scope Lens, `N` for page notes, or `G` for the guide. Editable controls and input method composition suppress these shortcuts. `Shift+I`, `Shift+S`, `Cmd/Ctrl+N`, and `?` also work.

---

## 2. `dev.config.js` Schema (`window.PROTO_DEV_CONFIG`)

```js
window.PROTO_DEV_CONFIG = {
  id: 'my-product',              // Required. Namespace for localStorage notes
  name: 'My Product',            // Required. Sidebar title
  subtitle: 'Feature Prototype',
  domain: 'app.example.com',     // iOS Safari address bar text
  appName: 'My Product',         // macOS / Window titlebar
  icon: 'fas fa-layer-group',
  theme: { primary: '#6366f1', secondary: '#8b5cf6', accent: '#f59e0b' },
  defaultPage: 'home',
  defaultDevice: 'desktop',

  // Optional shorthands: 'desktop' | 'client' | 'tablet' | 'mobile' (or custom objects)
  // Hides Device switcher automatically when length === 1
  devices: ['desktop', { id: 'client', width: 1200 }],

  comparisonDefaults: {
    left: { device: 'desktop', pageId: 'home', params: {} },
    right: { device: 'mobile', pageId: 'home', params: {} }
  },

  globalParams: {
    notes: {
      label: '标注气泡',
      type: 'segmented',         // 'segmented' | 'select' | 'toggle'
      default: 'show',
      options: [{ value: 'show', label: '标号' }, { value: 'all', label: '展开' }, { value: 'hide', label: '隐藏' }]
    }
  },

  scenarios: [
    { id: 's0', title: '0. 活蓝图', mode: 'blueprint', params: { section: 'all' } },
    { id: 's1', title: '1. 默认态', pageId: 'home', device: 'desktop', params: {} },
    {
      id: 's2', title: '2. 双屏对照', mode: 'comparison',
      comparison: {
        left: { pageId: 'home', device: 'desktop', params: { auth: 'guest' } },
        right: { pageId: 'home', device: 'desktop', params: { auth: 'logged_in' } }
      }
    }
  ],

  // Optional full-bleed meta views (never put inside `pages`)
  prd: { id: 'prd', title: '需求规格 (PRD)', file: 'prd.html', params: {} },
  blueprint: { id: 'flow', title: '全景蓝图', file: 'flow.html', params: {} },
  architecture: { id: 'architecture', title: '技术方案', file: 'architecture.html', sourceMarkdown: 'technical-design.md', params: {} },

  pages: [
    {
      id: 'home', title: 'Homepage', shortTitle: 'Home', group: 'Core',
      file: 'index.html', icon: 'fas fa-home', badge: 'P0 本期', badgeColor: 'bg-emerald-600',
      params: {}
    }
  ]
};
```

### Architecture and shared iteration

Run `scripts/init-prototype.sh prototype/demo --with-architecture` after installing the shared runtime. This adds `architecture.html` and `technical-design.md` when missing. The starter config registers the view. For an existing config, add the top-level `architecture` entry above. Without that entry the button stays hidden. A custom HTML view can omit `sourceMarkdown`.

Open `dev.html?mode=architecture` to read a single Markdown design. The bundled page uses the local [Marked lexer](../resources/runtime/marked.LICENSE.md) and builds DOM elements for headings, paragraphs, lists, tables, links and code. It treats inline HTML as text, skips embedded media and passes Mermaid fences to the bridge. Each level-two heading adds a link such as `#section-1`. Keep the source and linked designs inside the served prototype directory.

For a review spanning releases, reuse one definition in the participating views. The following example extends a config that already has all three views.

```js
const iteration = {
  label: 'Iteration', type: 'segmented', shared: true, default: '1',
  options: [
    { value: '1', label: 'First' },
    { value: '2', label: 'Next' },
    { value: 'all', label: 'All' }
  ]
};
const config = window.PROTO_DEV_CONFIG;
for (const view of [config.prd, config.blueprint, config.architecture]) {
  view.params.iteration = iteration;
}
config.scenarios.push({
  id: 'recovery-design', title: 'Review recovery', mode: 'architecture',
  params: { iteration: '1' }, hash: 'section-1'
});
```

The shell shares a value only when both review views opt in and the destination accepts it. This applies to the view switcher and same-origin links handled by the bridge. Explicit destination parameters win. Use `globalParams` for state that also applies to business screens.

With iteration options, `architecture.sourceMarkdown` points to an overview. Give each option except `all` a heading ending in `{#iteration-VALUE}` and a summary paragraph directly below it. Use letters, digits, underscores or hyphens for values. For a dedicated design, include a link of the form `./technical-design-NAME.md` in that paragraph.

```md
## Draft recovery {#iteration-1}

[Keep the draft](./technical-design-1.md) until delivery is confirmed.

## Writing tips {#iteration-2}

Make tips expandable without changing draft storage.
```

`?mode=architecture&iteration=all` shows the index. Selecting the first iteration fetches its document. The second shows only its labeled summary. Link from a detailed design to the configured PRD source with `[AC-01](./requirements.md#AC-01)` to open the corresponding workbench requirement. The checker verifies the overview entries, linked design files, scenario sections and PRD anchors. The PRD ID check accepts a lowercase suffix such as `AC-01a`.

### Supported Device `shell` Types
- `'macos'` (28px top menu) · `'window'` (36px titlebar) · `'ipad'` (24px status bar) · `'ios'` (44px status + 50px Safari bar + 83px bottom bar) · `'none'` (no OS chrome).

---

## 3. `ProtoDevBridge` Runtime API (`../_runtime/bridge-core.js`)

- `ProtoDevBridge.onParamsChange(callback, defaults)` runs on initial ready and on updates from workbench controls, declarative controls and page code. Read current params in this callback to keep business UI aligned with the bridge.
- `ProtoDevBridge.notifyStateChange(partialParams)` updates the URL, session parameters, `data-wf-*` and parent controls. It calls each local parameter listener once per update.
- `ProtoDevBridge.registerSlot(name, rendererOrSpec, afterMount)` / `mountSlots(ctx)` — Mounts shared HTML into `<div data-proto-slot="..." data-proto-reactive="true"></div>`.
- `ProtoDevBridge.getParams(defaults)` / `getDevice()` / `navigateWithDevParams(url, extra)`
- Links between pages in the workbench carry the configured `globalParams` and device context. Explicit values in the destination URL take precedence over carried values.
- `ProtoDevBridge.escHtml(str)` / `readStore(key, fallback)` / `writeStore(key, val)` / `toast(msg)`
- `ProtoDevBridge.createDemoStore(namespace)` returns `read()` and `write(data)` for mutable sample state. Use the same namespace across pages in a journey. Selecting a scenario, resetting the current pane, or syncing the left pane into the right starts fresh data in the affected pane. Cross-page navigation and the preview refresh button keep that pane's data. Direct page URLs use a separate standalone store.
- `ProtoDevBridge.setScopeView(mode, syncParam)` / `getScopeView()` / `refreshScope()` / `refreshMarks()` / `refreshDiagrams()`

The optional `prd.sourceMarkdown` path is relative to the prototype directory.
The static checker compares its decision, requirement and acceptance IDs with
the workbench PRD. Put the accepted rule in Markdown and link the workbench
summary to its ID.

For repeatable browser acceptance, add `prototype.smoke.cjs` exporting an async
function receiving `{ browser, base, t, waitForText }`. Use the Playwright browser, the
served prototype URL and Node test subtests to assert observable outcomes.
Run `scripts/check-prototype.py <dir> --browser` with Python 3, Node, Playwright
and an installed Chromium browser. Use `waitForText(locator, expected, timeout)` to wait for visible content after navigation. The timeout defaults to 5000 ms. The local test server mounts the target directory and its sibling `_runtime`. Keep static test assets within those roots. `PROTOTYPE_CHROME_BIN` can point to local Chrome.

---

## 4. Declarative Attributes & `wireframe.css` Utilities

### State, Scenarios & Diagrams
- `data-wf-when="key=val1,val2;other=!off"`: Declarative visibility (`;` = AND, `,` = OR, `!` = negate).
- `data-wf-reveal="iteration=2;view=all"` lets a hidden section declare which filters to apply when a deep link targets it or a descendant. For example, `dev.html?mode=prd#REQ-02` can reveal a filtered requirement. A visible section keeps its current filters.
- `data-wf-set="key=val"`: Clicking updates param via `notifyStateChange` and sets `.on` / `aria-pressed="true"`.
- `data-wf-scenario="scenarioId"`: Clicking switches `dev.html` directly to the named preset in `dev.config.js` (preferred over hardcoding long query URLs).
- `data-wf-toast="message"`: Non-blocking feedback toast on click.
- `data-mark="..."` + `data-mark-title="..."` (+ `data-mark-pos="top-right|top-left|bottom-right|bottom-left|center"`): Figma-style numbered pins.
- `<figure class="wf-diagram" data-diagram-links='{"NODE":"scenario:s1"}'><pre class="mermaid">...</pre></figure>`: Lazy Mermaid renderer with zoom lightbox, source toggle, copy, and node deep-links.
- Diagrams use existing `window.mermaid` or a local Mermaid UMD build. Set `<meta name="proto-mermaid-src" content="../vendor/mermaid.min.js">` if it is served at a custom path. Otherwise the bridge tries `../../node_modules/mermaid/dist/mermaid.min.js` and `/node_modules/mermaid/dist/mermaid.min.js`. Mermaid is optional and source text remains readable when the library is unavailable.

### Scope Lens (`data-scope` · `S`) & `data-req`
- `data-scope="p0|p1|reuse|mock"` (+ `data-scope-note`, `data-scope-fallback`, `data-scope-p0="keep|hide"`, `data-req="REQ-01"`).
- `data-scope-for="p0"`: Companion Batch 1 fallback revealed only in `p0_only` mode.
- Modes: `badges` (default, shows non-P0 pills) · `xray` (all boxes) · `p0_only` (hides `p1`, reveals `data-scope-for="p0"`, dims `mock`) · `off` (pure UI).

### `wireframe.css` Built-in Layout Utilities
Use classes instead of inline `style="..."` clutter:
- Flex/Size: `.app`, `.ehd`, `.nav`, `.row`, `.col`, `.flex1`, `.flex-none`, `.min-w0`, `.min-h0`, `.w-full`, `.h-screen`, `.min-h-screen`, `.center`, `.between`, `.justify-center`, `.justify-end`, `.wrap`, `.scroll`, `.scroll-y`
- Grids/Gaps/Padding: `.grid-2`, `.grid-3`, `.grid-4`, `.gap2`..`.gap16`, `.p6`/`.p8`/`.p10`/`.p12`/`.p16`, `.px14`, `.mt4`..`.mt16`, `.mb8`
- Typography/Visuals: `.b`, `.mono`, `.muted`, `.fs11`, `.fs12`, `.fs14`, `.ellipsis`, `.nowrap`, `.pointer`, `.text-center`, `.wf-bar`, `.wf-card-pad`, `.wf-divider-t`, `.wf-container`, `.wf-list`, `.wf-list-row`, `.wf-compare`, `.wf-anatomy`, `.wf-zone`, `.wf-matrix`

### Agent Inspect Mode (`I`)
Works zero-config on any prototype page: single-click pick + `↑/↓` parent breadcrumb + marquee drag (`>= 12px`) + automatic horizontal overflow / ancestor clipping diagnostics + review queue + Markdown export to the clipboard (automatic copying is opt-in) carrying `data-scope` and `data-req`.

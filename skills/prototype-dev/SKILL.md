---
name: prototype-dev
description: >-
  Build interactive static HTML prototypes with a reusable developer preview workbench (`dev.html`),
  device frame simulation (MacBook / Desktop Window / iPad / iPhone), side-by-side comparison mode,
  page grouping & search, PRD walkthrough scenarios, shared App Shell slot mounting, and declarative
  URL/postMessage parameter switching (`dev.config.js` + `dev-bridge.js`). Use this skill whenever
  creating or updating static HTML UI prototypes inside a repository so business pages stay clean
  without embedded floating debug bars.
---

# Prototype Dev Workbench Skill

Use this skill when building static HTML prototypes for a product or feature inside any project repository (small multi-page prototypes or large multi-module prototypes). It decouples the **Developer Preview shell** (`dev.html`) from your **prototype pages** (`index.html`, `workspace.html`, etc.) and drives page states declaratively through `dev.config.js`.

## Phased Prototyping (分阶段原型法)

Prototype creation should follow two explicit phases—especially for major redesigns, new concepts, or complex workflows:

### Phase 1: Low-Fidelity Brainstorm Wireframe (第一阶段：线稿头脑风暴 — 默认起点)
Focus strictly on **first-principles concepts, information architecture (IA), and core interaction flow** before spending effort on visual polish. Using **Classless Semantic HTML + Built-in Declarative Directives** reduces Phase 1 tokens by ~70% and speeds up iteration:
- **Zero-CSS Drop-in (`./wireframe.css`)**:
  - `init-prototype.sh` automatically installs `./wireframe.css` alongside `./dev-bridge.js`. Link `<link rel="stylesheet" href="./wireframe.css">` and write **zero custom visual CSS** in Phase 1.
  - **Prohibit** brand colors, gradients, decorative shadows, real photos, or `div`-soup simulations in Phase 1.
- **Native Semantic HTML Elements as Wireframe Components** (instead of styled `<div>` widgets):
  - `<article>` / `<article data-featured>` $\rightarrow$ ink-bordered card / emphasized card
  - `<fieldset><legend>Title</legend>` $\rightarrow$ titled section container (`data-dashed` for dropzones)
  - `<details><summary>Low-frequency options</summary>` $\rightarrow$ zero-JS collapsible drawer
  - `<dialog>` + `<form method="dialog">` $\rightarrow$ zero-JS native modal (`dlg.showModal()`)
  - `<figure><figcaption>[9:16 画面占位]</figcaption></figure>` $\rightarrow$ diagonal-cross `[X]` media placeholder
  - `<mark>` / `<mark data-solid>` $\rightarrow$ wireframe pill / badge
  - `<blockquote data-note="思考点 #1">...</blockquote>` $\rightarrow$ dashed brainstorm callout note (hidden automatically when `notes=hide`)
  - `<table>`, `<select>`, `<input>`, `<button>`, `<progress>` $\rightarrow$ grayscale wireframe controls out of the box
- **Zero-JS Declarative Directives & Figma-Style Mark Bubbles (built into `./dev-bridge.js`)**:
  - `data-wf-when="key=val1,val2"` (supports `;` for AND clauses and `!val` for negation): declaratively shows/hides sections when `dev.config.js` params change—no `innerHTML` templating needed for scheme/state switching.
  - `data-wf-set="key=val"`: clicking updates the param and syncs `dev.html`; automatically sets `.on` and `aria-pressed="true"` when active.
  - `data-wf-toast="message"`: shows an instant wireframe action feedback toast on click.
  - **Figma-Style Mark Bubbles (`data-mark` / `data-mark-title` / `data-mark-pos`)**: attach directly to any element to render numbered waterdrop pins (`1`, `2`, `3`…) + hover/click explanation popovers + a bottom-right walkthrough dock without consuming any layout height.
  - Expose `notes` (`'show'` / `'all'` / `'hide'`) in `globalParams` and `scheme` in `page.params` for instant Brainstorm walkthroughs and A/B comparisons.

### Phase 2: High-Fidelity Interactive Prototype (第二阶段：高保真交互原型)
Once Phase 1 wireframes reach alignment on concepts and layout:
- Replace wireframe CSS with the product's design tokens, brand colors, typography, realistic data, and fine-grained micro-interactions while preserving the validated `dev.config.js` pages and scenarios structure.

## Core Principles

1. **Keep Prototype Pages 100% Pure Product UI**
   - **Never** embed floating prototype switcher bars (e.g., `.proto-bar`) inside product HTML pages.
   - All page switching, device switching, scenario walkthroughs, state toggles (including Phase 1 `notes` and `scheme` switches), and side-by-side comparisons live in `dev.html` via `dev.config.js`.
2. **Split Distinct Routes/Views into Separate HTML Files**
   - Split distinct pages into separate `.html` files. For large prototypes (10+ pages), assign each page a `group` name in `dev.config.js` so the sidebar organizes them into collapsible modules with instant keyword search.
3. **Share Common App Shells Without a Build Step (`registerSlot`)**
   - Avoid copy-pasting sidebars, top navbars, or global modals across 10+ HTML files. Extract shared UI into `./assets/common.js` using `ProtoDevBridge.registerSlot(name, renderer)` and mount them with `<div data-proto-slot="..." data-proto-reactive="true"></div>`.
4. **Expose UI States as Declarative Parameters & Scenarios**
   - Declare shared states (`auth`, `role`, `locale`, `theme_mode`) in `globalParams` and page-specific states (`modal`, `tab`, `error_state`, `empty_state`) in `page.params`, handled via `ProtoDevBridge.onParamsChange(...)`.
   - When user interactions inside a page mutate a parameterized state, call `ProtoDevBridge.notifyStateChange(...)` so `dev.html` stays in sync.
   - For multi-step PRD acceptance reviews, define `scenarios` in `dev.config.js` so reviewers can step through key flows (`Prev` / `Next`) with one click.
5. **Preserve Cross-Page & Multi-Platform Fidelity**
   - Standard relative `<a href="next.html">` links automatically propagate `dev_device`, `dev_ua`, and shared params via `dev-bridge.js`. Use `ProtoDevBridge.navigateWithDevParams(...)` for JS-triggered jumps.
   - For single-platform products (PC-only, desktop app-only, or mobile-only), use built-in device shorthands such as `devices: ['desktop']`, `devices: ['client']`, or `devices: ['mobile']`—`dev.html` automatically hides the Device switcher when only one device is configured. For multi-platform apps, combine shorthands or custom device objects (`devices: ['desktop', 'client', 'tablet', 'mobile']`).

## Workflow

### Step 1: Scaffold the Prototype Directory

Run the bundled initialization script to install `dev.html`, `dev-bridge.js`, and a starter `dev.config.js` into your target prototype folder (for example, `prototype/my-feature` or `designs/my-product`):

```bash
bash "<path-to-skill>/scripts/init-prototype.sh" "<target-prototype-dir>"
```

*(Note: Re-running this script updates `dev.html` and `dev-bridge.js` while preserving your existing `dev.config.js` unless `--force-config` is passed.)*

### Step 2: Configure `dev.config.js`

Edit `<target-prototype-dir>/dev.config.js` to declare:
- Product metadata (`id`, `name`, `subtitle`, `domain`, `appName`, `icon`, `theme`)
- Optional `devices` (if desktop app windows or custom viewport dimensions are needed beyond the default Mac / iPad / iPhone presets)
- `globalParams` shared across all pages
- `pages` array (with `group` for module grouping and per-page `params`)
- Optional `scenarios` array mapping PRD acceptance cases to specific pages, devices, comparison views, and parameter presets

Read [references/config-and-bridge-api.md](./references/config-and-bridge-api.md) for the complete schema and runtime API.

### Step 3: Wire Prototype HTML Pages & Shared Shells to `dev-bridge.js`

In every prototype `.html` file inside `<target-prototype-dir>/`:

1. Load `./dev-bridge.js` (and optional `./assets/common.js`) before your page script:
   ```html
   <script src="./dev-bridge.js"></script>
   ```
2. React to parameter updates (works both on initial load and instant `postMessage` updates from `dev.html`):
   ```js
   if (window.ProtoDevBridge) {
     window.ProtoDevBridge.onParamsChange(function (params, meta) {
       // Apply UI state based on params.*
     }, { /* default param values */ });
   }
   ```
3. Report in-page interactions back to `dev.html`:
   ```js
   if (window.ProtoDevBridge) {
     window.ProtoDevBridge.notifyStateChange({ modal: 'open' });
   }
   ```

### Step 4: Verify

1. Serve `<target-prototype-dir>` over a local static server (e.g., `python3 -m http.server`) and open `dev.html`.
2. Check page grouping/search, toggle every parameter in `Parameters`, and step through `Scenarios` (`Prev` / `Next`).
3. Click internal page links to verify `dev_device` and `globalParams` persist across pages.
4. Switch to `Compare` view and test side-by-side comparison.

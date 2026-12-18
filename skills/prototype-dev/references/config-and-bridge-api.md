# `dev.config.js` & `ProtoDevBridge` API Reference

## 1. `dev.config.js` Schema (`window.PROTO_DEV_CONFIG`)

Each prototype folder contains a single `dev.config.js` file that declares the product metadata, theme, devices, walkthrough scenarios, global parameters, and grouped pages.

```js
window.PROTO_DEV_CONFIG = {
  id: 'my-product',              // Required. Unique key for localStorage notes (`<id>_notes_<file>`)
  name: 'My Product',            // Required. Sidebar brand title and document title
  subtitle: 'Feature Prototype', // Optional. Sidebar subtitle
  domain: 'app.example.com',     // Optional. Displayed inside the iOS Safari address bar
  appName: 'My Product',         // Optional. Displayed in the macOS menu bar & window titlebar
  icon: 'fas fa-layer-group',    // Optional. FontAwesome 6 class for sidebar icon
  theme: {
    primary: '#6366f1',
    secondary: '#8b5cf6',
    accent: '#f59e0b'
  },
  defaultPage: 'home',           // Page `id` opened initially in Single View
  defaultDevice: 'desktop',      // Optional: matches an id in `devices` (default: 'desktop')

  // Optional device presets (if omitted, defaults to ['desktop', 'tablet', 'mobile'])
  // Built-in shorthands: 'desktop' | 'client' | 'tablet' | 'mobile'
  // When only 1 device is configured (e.g. devices: ['desktop'] or ['mobile']), the Device switcher hides automatically
  devices: [
    'desktop',                   // Built-in MacBook Pro 14" (1440x900, shell: 'macos')
    { id: 'client', width: 1200 }, // Built-in 'client' preset with partial width override
    {
      id: 'kiosk',
      name: 'Custom Window',
      shortName: 'App',
      width: 1080,
      height: 720,
      icon: 'fas fa-window-maximize',
      ua: 'Electron',
      shell: 'window'            // 'macos' | 'window' | 'ipad' | 'ios' | 'none'
    }
  ],

  comparisonDefaults: {
    left: { device: 'desktop', pageId: 'home', params: {} },
    right: { device: 'mobile', pageId: 'home', params: {} }
  },

  // Shared across every page in `pages`
  globalParams: {
    auth: {
      label: '账号状态 (Auth)',
      type: 'segmented',         // 'segmented' | 'select' | 'toggle'
      default: 'guest',
      options: [
        { value: 'guest', label: '未登录' },
        { value: 'logged_in', label: '已登录' }
      ]
    }
  },

  // Optional preset scenarios for Prev/Next PRD walkthroughs
  scenarios: [
    {
      id: 's1',
      title: '未登录态浏览首页',
      description: '验证访客首页入口与登录提示',
      pageId: 'home',
      device: 'desktop',
      params: { auth: 'guest', modal: 'closed' }
    },
    {
      id: 's2',
      title: '双屏对比：登录前 vs 登录后',
      mode: 'comparison',
      comparison: {
        left: { pageId: 'home', device: 'desktop', params: { auth: 'guest' } },
        right: { pageId: 'home', device: 'desktop', params: { auth: 'logged_in' } }
      }
    }
  ],

  pages: [
    {
      id: 'home',
      title: 'Homepage',
      shortTitle: 'Home',        // Used in narrow Comparison View columns
      group: '营销官网',          // Optional. Groups pages into collapsible modules + enables search
      file: 'index.html',        // Relative to dev.html
      icon: 'fas fa-home',
      badge: 'WIP',              // Optional status pill
      badgeColor: 'bg-purple-500',
      params: {
        modal: {
          label: '登录弹窗',
          type: 'segmented',
          default: 'closed',
          options: [
            { value: 'closed', label: '关闭' },
            { value: 'open', label: '打开' }
          ]
        }
      }
    }
  ]
};
```

### Supported Parameter Types

| `type` | UI Control in `dev.html` | Notes |
| :--- | :--- | :--- |
| `'segmented'` | Compact inline pill buttons | Best for 2–4 short options (`auth`, `tab`, `modal`, `state`) |
| `'select'` | Dropdown `<select>` | Best for 4+ options or longer labels (`nav`, `platform`, `locale`) |
| `'toggle'` | On/Off switch button | Expects 2 `options`: `[offOption, onOption]`, or defaults to `'false'` / `'true'` |

### Supported Device `shell` Types

| `shell` | Top/Bottom Chrome Rendered by `dev.html` |
| :--- | :--- |
| `'macos'` | 28px macOS menu bar with traffic lights, `appName`, status icons, and clock |
| `'window'` | 36px Electron/desktop window titlebar with traffic lights and centered `appName` |
| `'ipad'` | 24px iPadOS status bar |
| `'ios'` | 44px iOS status bar + 50px Safari address bar (`domain` + working reload button) + 83px bottom toolbar |
| `'none'` | Pure viewport with no simulated OS chrome |

---

## 2. `ProtoDevBridge` Runtime API (`./dev-bridge.js`)

Include `<script src="./dev-bridge.js"></script>` before your page's own `<script>`.

### `ProtoDevBridge.onParamsChange(callback, defaults)`

Registers a handler that runs once when the DOM is ready (merging URL query params, slot-scoped `sessionStorage`, and `defaults`) and again whenever the user flips parameters in `dev.html` (via zero-flicker `postMessage` without reloading the iframe).

```js
ProtoDevBridge.onParamsChange(function (params, meta) {
  // params: { auth: 'guest', modal: 'closed', dev_device: 'desktop', dev_ua: 'MacIntel' }
  // meta:   { initial: true | false, source: 'url' | 'dev' | 'page' }
  renderAuthState(params.auth === 'logged_in');
  toggleModal(params.modal === 'open');
}, {
  auth: 'guest',
  modal: 'closed'
});
```

### `ProtoDevBridge.notifyStateChange(partialParams)`

Call this whenever user interaction *inside* the prototype changes a state that corresponds to a parameter in `dev.config.js`. It updates the iframe's URL query string + `sessionStorage` and notifies `dev.html` so sidebar parameter controls stay synchronized. It also calls each local parameter listener once. Keep the listener focused on rendering to avoid an update loop.

```js
function openLoginModal() {
  document.getElementById('login-modal').classList.add('open');
  ProtoDevBridge.notifyStateChange({ modal: 'login' });
}
```

### `ProtoDevBridge.registerSlot(name, rendererOrHtml)` & `ProtoDevBridge.mountSlots(context)`

Zero-build shared App Shell / component mounting for multi-page prototypes. Put shared headers, sidebars, or modals in `assets/common.js` and mount them declaratively via `data-proto-slot`:

```html
<!-- Inside page HTML -->
<aside data-proto-slot="workspace-sidebar" data-proto-reactive="true"></aside>
```

```js
// Inside assets/common.js
ProtoDevBridge.registerSlot('workspace-sidebar', function (params) {
  return `<nav>Account: ${params.auth === 'logged_in' ? 'Pro' : 'Guest'}</nav>`;
});
```

- Slots marked `data-proto-reactive="true"` automatically re-render whenever parameters change via `DEV_PARAMS_UPDATE` or `notifyStateChange`.

### Automatic `<a href>` Parameter Propagation & `navigateWithDevParams`

- Relative clicks on standard `<a href="other-page.html">` inside the same prototype directory are **automatically intercepted** by `dev-bridge.js` (ignoring external links, `target="_blank"`, `download`, `#hash`, or `data-proto-no-intercept`) to preserve `dev_device`, `dev_ua`, and current shared parameters.
- For programmatic navigation, call:

```js
ProtoDevBridge.navigateWithDevParams('workspace.html', { auth: 'logged_in' });
```

### `ProtoDevBridge.getParams(defaults)` / `ProtoDevBridge.getDevice()`

Synchronous helpers to read current merged parameters or simulated device info (`{ device, ua }`).

```js
const { device, ua } = ProtoDevBridge.getDevice(); // e.g. { device: 'mobile', ua: 'iPhone' }
```

### Phase 1 Wireframe Declarative Directives & Figma-Style Mark Bubbles

When building Phase 1 Brainstorm wireframes with `./wireframe.css` and `./dev-bridge.js`, you can bind UI states and Figma-style explanation pins directly in HTML without writing imperative render JS:

- **`data-wf-when="key=val1,val2"`**: Shows the element only when the parameter matches (supports `;` for multiple AND conditions and `!val` for negation).
- **`data-wf-set="key=val"`**: Clicking updates the parameter via `notifyStateChange` and re-evaluates all `data-wf-when` / `data-wf-set` elements (auto-toggles `.on` and `aria-pressed="true"`).
- **`data-wf-toast="text"`**: Displays a non-blocking wireframe feedback toast on click (`ProtoDevBridge.toast(text)`).
- **`data-mark="..."` + `data-mark-title="..."` (+ optional `data-mark-pos="top-right|top-left|bottom-right|center"`)**: Renders Figma-style numbered waterdrop comment pins anchored to the element, highlighting the target bounding box on hover/click and displaying a popover card with `Prev/Next` stepping plus a bottom-right summary dock.
- **`notes` global param (`'show' | 'all' | 'hide'`)**: `'show'` displays waterdrop pins and opens a popover on hover/click; `'all'` expands all visible mark bubbles simultaneously; `'hide'` hides all pins and `.wf-note` blocks. Call `ProtoDevBridge.refreshMarks()` if custom JS alters layout manually.

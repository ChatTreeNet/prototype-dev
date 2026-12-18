window.PROTO_DEV_CONFIG = {
  // Unique product/feature identifier (used for localStorage notes namespace)
  id: 'my-prototype',

  // Display name & subtitle shown in the dev sidebar & macOS menu bar
  name: 'My Product',
  subtitle: 'Developer Preview',
  domain: 'example.com',
  appName: 'My Product',
  icon: 'fas fa-layer-group',

  // Theme colors applied dynamically to dev.html
  theme: {
    primary: '#6366f1',
    secondary: '#8b5cf6',
    accent: '#f59e0b'
  },

  // Initial page id and device id in Single View
  defaultPage: 'home',
  defaultDevice: 'desktop',

  // Optional device presets (defaults to ['desktop', 'tablet', 'mobile'] if omitted)
  // Built-in shorthands: 'desktop' (Mac 1440x900), 'client' (Desktop Window 1080x720), 'tablet' (iPad), 'mobile' (iPhone)
  // Single-platform examples: devices: ['desktop'] or devices: ['mobile'] (auto-hides Device switcher in sidebar)
  // Supported shells for custom devices: 'macos' | 'window' | 'ipad' | 'ios' | 'none'
  // devices: ['desktop', 'client', 'tablet', 'mobile'],

  // Optional defaults when switching to Comparison View
  comparisonDefaults: {
    left: { device: 'desktop', pageId: 'home', params: {} },
    right: { device: 'mobile', pageId: 'home', params: {} }
  },

  // Global parameters shared across all pages (merged with each page's params)
  // Supported types: 'segmented', 'select', 'toggle'
  globalParams: {
    // auth: {
    //   label: '账号状态 (Auth)',
    //   type: 'segmented',
    //   default: 'guest',
    //   options: [
    //     { value: 'guest', label: '未登录' },
    //     { value: 'logged_in', label: '已登录' }
    //   ]
    // }
  },

  // Optional PRD walkthrough scenarios (one-click switch mode, page, device, and params)
  // scenarios: [
  //   {
  //     id: 's1',
  //     title: '首次访问首页',
  //     description: '未登录访客视角',
  //     pageId: 'home',
  //     device: 'desktop',
  //     params: { auth: 'guest' }
  //   }
  // ],

  // Prototype pages list (use `group` to organize large projects into collapsible modules)
  pages: [
    {
      id: 'home',
      title: 'Homepage',
      shortTitle: 'Home',
      // group: 'Core Flow',
      file: 'index.html',
      icon: 'fas fa-home',
      badge: 'WIP',
      badgeColor: 'bg-indigo-500',
      params: {
        // modal: {
        //   label: '弹窗状态',
        //   type: 'segmented',
        //   default: 'closed',
        //   options: [
        //     { value: 'closed', label: '关闭' },
        //     { value: 'open', label: '打开' }
        //   ]
        // }
      }
    }
  ]
};

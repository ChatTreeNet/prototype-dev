window.PROTO_DEV_CONFIG = {
  id: 'my-prototype',
  name: 'My Product',
  subtitle: 'Developer Preview',
  domain: 'example.com',
  appName: 'My Product',
  icon: 'fas fa-layer-group',

  theme: {
    primary: '#6366f1',
    secondary: '#8b5cf6',
    accent: '#f59e0b'
  },

  defaultPage: 'home',
  defaultDevice: 'desktop',
  // devices: ['desktop', 'client', 'tablet', 'mobile'],

  comparisonDefaults: {
    left: { device: 'desktop', pageId: 'home', params: {} },
    right: { device: 'mobile', pageId: 'home', params: {} }
  },

  globalParams: {
    notes: {
      label: '标注气泡 (Notes)',
      type: 'segmented',
      default: 'show',
      options: [
        { value: 'show', label: '标号气泡' },
        { value: 'all', label: '全部展开' },
        { value: 'hide', label: '隐藏' }
      ]
    }
  },

  scenarios: [
    {
      id: 's1',
      title: '1. 首页默认态',
      description: '验证首屏主操作与关键入口',
      pageId: 'home',
      device: 'desktop',
      params: {}
    }
  ],

  // Optional review views live outside `pages`. Share an iteration control via params.iteration.shared.
  // architecture: { id: 'architecture', title: '技术方案', file: 'architecture.html', sourceMarkdown: 'technical-design.md', params: {} },
  // prd: { id: 'prd', title: '需求规格 (PRD)', file: 'prd.html', params: { view: { label: '视图', type: 'segmented', default: 'all', options: [{ value: 'all', label: '全部' }, { value: 'p0', label: '仅 P0' }, { value: 'p1', label: 'P1 演进' }, { value: 'rules', label: '规则' }, { value: 'ac', label: '验收' }] } } },
  // blueprint: { id: 'flow', title: '旅程与六态全景', file: 'flow.html', params: { section: { label: '模块', type: 'segmented', default: 'all', options: [{ value: 'all', label: '全部' }, { value: 'journey', label: '旅程' }, { value: 'matrix', label: '六态矩阵' }, { value: 'audit', label: '走查' }] } } },

  pages: [
    {
      id: 'home',
      title: '1. 首页入口',
      shortTitle: 'Home',
      // group: 'Core Flow',
      file: 'index.html',
      icon: 'fas fa-home',
      badge: 'P0 本期',
      badgeColor: 'bg-emerald-600',
      params: {}
    }
  ]
};

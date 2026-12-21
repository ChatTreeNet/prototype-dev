const iteration = {
    label: 'Iteration', type: 'segmented', shared: true, default: '1',
    options: [
        { value: '1', label: 'First' },
        { value: '2', label: 'Next' },
        { value: 'all', label: 'All' }
    ]
};

window.PROTO_DEV_CONFIG = {
    id: 'feedback',
    name: 'Feedback',
    subtitle: 'Draft and recovery',
    defaultDevice: 'mobile',
    devices: ['mobile', 'desktop'],
    globalParams: {
        network: {
            label: 'Connection', type: 'segmented', default: 'online',
            options: [
                { value: 'online', label: 'Online' },
                { value: 'offline', label: 'Offline' }
            ]
        }
    },
    pages: [
        { id: 'draft', title: 'Write feedback', file: 'index.html' },
        { id: 'review', title: 'Review and send', file: 'review.html' }
    ],
    prd: {
        id: 'prd', file: 'prd.html', sourceMarkdown: 'requirements.md',
        params: { iteration }
    },
    architecture: {
        title: 'Feedback design', file: 'architecture.html', sourceMarkdown: 'technical-design.md',
        params: { iteration }
    },
    scenarios: [
        { id: 'start', title: 'New message', pageId: 'draft', device: 'mobile' },
        { id: 'retry', title: 'Recover from an outage', pageId: 'draft', device: 'mobile', params: { network: 'offline' } },
        { id: 'design', title: 'Draft recovery design', mode: 'architecture', params: { iteration: '1' }, hash: 'design' },
        {
            id: 'compare', title: 'Compare connections', mode: 'comparison',
            comparison: {
                left: { pageId: 'draft', device: 'mobile', params: { network: 'online' } },
                right: { pageId: 'draft', device: 'mobile', params: { network: 'offline' } }
            }
        }
    ]
};

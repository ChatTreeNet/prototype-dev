window.PROTO_DEV_CONFIG = {
    id: 'reading-list',
    name: 'Reading List',
    subtitle: 'Wireframe demo',
    domain: 'books.example.com',
    defaultDevice: 'mobile',
    globalParams: {
        notes: {
            label: 'Design notes',
            type: 'segmented',
            default: 'show',
            options: [
                { value: 'show', label: 'Pins' },
                { value: 'all', label: 'Expand' },
                { value: 'hide', label: 'Hide' }
            ]
        }
    },
    pages: [{
        id: 'shelf',
        title: 'My shelf',
        file: 'index.html',
        icon: 'fas fa-book',
        params: {
            state: {
                label: 'Shelf',
                type: 'segmented',
                default: 'saved',
                options: [
                    { value: 'saved', label: 'Saved' },
                    { value: 'empty', label: 'Empty' }
                ]
            }
        }
    }],
    scenarios: [
        { id: 'start', title: 'Review a saved book', device: 'mobile', pageId: 'shelf' },
        {
            id: 'compare',
            title: 'Before and after removal',
            mode: 'comparison',
            comparison: {
                left: { device: 'mobile', pageId: 'shelf', params: { state: 'saved' } },
                right: { device: 'mobile', pageId: 'shelf', params: { state: 'empty' } }
            }
        }
    ]
};

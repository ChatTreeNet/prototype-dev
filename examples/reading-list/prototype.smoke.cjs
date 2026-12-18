const assert = require('node:assert/strict');

module.exports = async ({ browser, base, t }) => {
    await t.test(
        'Standalone bridge emits each update once and keeps comparison panes independent',
        async (child) => {
            const page = await browser.newPage();
            child.after(() => page.close());
            page.setDefaultTimeout(5500);
            await page.goto(base + '/dev.html');
            const left = page.frameLocator('#previewIframe1');
            await left.locator('body').evaluate(() => {
                window.changes = [];
                ProtoDevBridge.onParamsChange((params, meta) => {
                    if (!meta.initial) window.changes.push(params.state);
                });
                ProtoDevBridge.notifyStateChange({ state: 'empty' });
            });
            await left.getByText('Undo removal').click();
            assert.deepEqual(await left.locator('body').evaluate(() => window.changes), ['empty', 'saved']);
            await page.locator('#scenarioSelect').selectOption('compare');
            const right = page.frameLocator('#previewIframe2');
            await right.getByText('Undo removal').waitFor();
            await left.getByText('Remove from shelf').click();
            await right.getByText('Undo removal').click();
            await left.getByText('Undo removal').waitFor();
            await right.getByText('Remove from shelf').waitFor();
        }
    );
};

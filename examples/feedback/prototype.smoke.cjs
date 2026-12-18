const assert = require('node:assert/strict');

module.exports = async ({ browser, base, t, waitForText }) => {
    async function open(child, query) {
        const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
        page.setDefaultTimeout(5500);
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        child.after(async () => {
            await page.close();
            assert.deepEqual(errors, []);
        });
        await page.goto(base + '/dev.html?' + query);
        return {
            page,
            left: page.frameLocator('#previewIframe1'),
            right: page.frameLocator('#previewIframe2')
        };
    }

    await t.test('A direct anchor reveals a requirement hidden by the current filter', async (child) => {
        const { page, left } = await open(child, 'mode=prd&iteration=1#REQ-02');
        await waitForText(left.locator('#REQ-02'), 'Offer writing tips');
        await page.waitForURL((url) => url.hash === '#REQ-02' && url.searchParams.get('iteration') === '2');
        await left.getByText('First', { exact: true }).click();
        await page.waitForURL((url) => !url.hash && url.searchParams.get('iteration') === '1');
    });

    await t.test('AC-01: open a scenario from a requirement and recover a draft', async (child) => {
        const { page, left } = await open(child, 'mode=prd');
        await left.getByText('Next', { exact: true }).click();
        await page.waitForURL((url) => url.searchParams.get('iteration') === '2');
        await page.reload();
        await left.locator('#REQ-02').waitFor();
        assert.equal(await left.locator('#REQ-01').isVisible(), false);
        await left.getByText('First', { exact: true }).click();
        await left.getByText('Try offline recovery').click();
        await left.locator('#message').fill('Larger labels');
        await left.getByText('Review', { exact: true }).click();
        await waitForText(left.locator('#preview'), 'Larger labels');
        await left.getByRole('alert').waitFor();
        await left.getByText('Edit draft').click();
        await left.locator('#message').waitFor();
        assert.equal(await left.locator('#message').inputValue(), 'Larger labels');
        await left.getByText('Review', { exact: true }).click();
        await left.getByText('Reconnect').click();
        await left.getByText('Send', { exact: true }).click();
        await waitForText(left.getByRole('status'), 'Feedback sent.');
    });

    await t.test('Draft data survives preview refresh but stays in its own pane and run', async (child) => {
        const { page, left, right } = await open(child, 'scenario=compare');
        await left.locator('#message').fill('Left draft');
        await right.locator('#message').fill('Right draft');
        const before = await left.locator('body').evaluate(() => location.href);
        await page.locator('.dev-tool-tile[onclick="refreshIframe()"]').click();
        await page.waitForFunction(
            (url) => document.querySelector('#previewIframe1').contentWindow.location.href !== url,
            before
        );
        for (const [pane, text] of [
            [left, 'Left draft'],
            [right, 'Right draft']
        ]) {
            await pane.getByText('Review', { exact: true }).click();
            await waitForText(pane.locator('#preview'), text);
        }
        await page.locator('#scenarioSelect').selectOption('start');
        await left.locator('#message').waitFor();
        assert.equal(await left.locator('#message').inputValue(), '');
        await page.locator('#btnScopeP0').click();
        await left.locator('[data-scope-for=p0]').waitFor();
        assert.equal(await left.locator('details').isVisible(), false);
    });
};

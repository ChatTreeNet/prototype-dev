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

    await t.test('Architecture scopes the index, summary and design to the review iteration', async (child) => {
        const { page, left } = await open(child, 'mode=architecture&iteration=all');
        const design = left.locator('#design');
        await waitForText(design, 'Designs by iteration');
        assert.equal(await design.locator('table').count(), 0);
        await design.getByText('Next · Read summary').click();
        await waitForText(design, 'This iteration has a summary only.');
        assert.doesNotMatch(await design.innerText(), /outage/);
        assert.equal(await left.locator('#source').isVisible(), false);
        await page.locator('#btnPrdView').click();
        await left.locator('#REQ-02').waitFor();
        assert.equal(await left.locator('#REQ-01').isVisible(), false);
        await left.getByText('Technical design', { exact: true }).click();
        await waitForText(design, 'Next · Summary');
        await page.waitForURL((url) => url.searchParams.get('mode') === 'architecture' &&
            url.searchParams.get('iteration') === '2');
        await left.getByText('First', { exact: true }).click();
        await waitForText(design.locator('table'), 'Save on each input');
        assert.match(await left.locator('#source').getAttribute('href'), /technical-design-1\.md$/);
        assert.doesNotMatch(await design.innerText(), /inline hint/);
        await design.getByText('AC-01', { exact: true }).click();
        await left.locator('#AC-01').waitFor();
        await page.waitForURL((url) => url.hash === '#AC-01' && url.searchParams.get('mode') === 'prd' &&
            url.searchParams.get('iteration') === '1');
        await page.locator('#btnSingleView').click();
        await left.locator('#message').waitFor();
        assert.equal(new URL(page.url()).searchParams.has('iteration'), false);
        assert.equal(await left.locator('body').evaluate(() => 'iteration' in ProtoDevBridge.getParams()), false);
    });

    await t.test('Architecture scenarios restore the anchor until the reviewer changes iteration', async (child) => {
        const { page, left } = await open(child, 'scenario=design');
        await waitForText(left.locator('#design'), 'State ownership');
        assert.equal(new URL(page.url()).hash, '#design');
        await page.reload();
        await waitForText(left.locator('#design'), 'State ownership');
        assert.equal(await left.locator('body').evaluate(() => location.hash), '#design');
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await waitForText(left.locator('#design'), 'Next · Summary');
        await page.waitForURL((url) => !url.hash && !url.searchParams.has('scenario') &&
            url.searchParams.get('iteration') === '2');
        await page.locator('#btnComparisonView').click();
        await left.locator('#message').waitFor();
        assert.equal(new URL(page.url()).searchParams.has('iteration'), false);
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

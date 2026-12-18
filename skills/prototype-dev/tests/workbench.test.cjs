const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { createServer } = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { test } = require('node:test');
const { chromium } = require(
    require.resolve('playwright', {
        paths: [process.cwd(), __dirname]
    })
);

const scripts = path.resolve(__dirname, '../scripts');
const contentTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml'
};

function shell(script, ...args) {
    execFileSync('bash', [path.join(scripts, script), ...args]);
}

async function serve(roots, t) {
    const server = createServer(async (request, response) => {
        try {
            const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
            const [, mount, ...parts] = pathname.split('/');
            const root = Object.hasOwn(roots, mount) && roots[mount];
            if (!root || parts.some((part) => part.startsWith('.') || part.includes('\\'))) {
                response.writeHead(404).end();
                return;
            }
            const file = await fs.promises.realpath(path.join(root, ...parts));
            if (!file.startsWith(root + path.sep)) {
                response.writeHead(404).end();
                return;
            }
            const body = await fs.promises.readFile(file);
            response
                .writeHead(200, {
                    'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream',
                    'Cache-Control': 'no-store'
                })
                .end(body);
        } catch {
            response.writeHead(404).end();
        }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    t.after(() => {
        server.closeAllConnections();
        return new Promise((resolve) => server.close(resolve));
    });
    return `http://127.0.0.1:${server.address().port}`;
}

test('clickable first preview and shared workbench contract', async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-browser-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    const started = performance.now();
    shell('init-prototype.sh', path.join(root, 'light'), '--plain');
    const generatedIn = performance.now() - started;
    shell('sync-runtime.sh', root);
    shell('init-prototype.sh', path.join(root, 'shared'), '--with-flow');
    const target = process.env.PROTOTYPE_CHECK_TARGET;
    const mounts = { fixtures: fs.realpathSync(root) };
    if (target) {
        mounts.review = fs.realpathSync(target);
        const runtime = path.resolve(target, '../_runtime');
        if (fs.existsSync(runtime)) mounts._runtime = fs.realpathSync(runtime);
    }
    const base = await serve(mounts, t);
    const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const executablePath =
        process.env.PROTOTYPE_CHROME_BIN ||
        (!fs.existsSync(chromium.executablePath()) && fs.existsSync(chrome) ? chrome : undefined);
    const browser = await chromium.launch({ executablePath });
    t.after(() => browser.close());

    await t.test('plain HTML opens and responds without a workbench', async (child) => {
        const page = await browser.newPage();
        child.after(() => page.close());
        const openStarted = performance.now();
        assert.equal((await page.goto(`${base}/fixtures/light/index.html`)).status(), 200);
        await page.getByText('Show details').click();
        assert.equal(await page.locator('details').evaluate((details) => details.open), true);
        child.diagnostic(
            `Generate ${Math.round(generatedIn)} ms, navigate and click ${Math.round(
                performance.now() - openStarted
            )} ms.`
        );
    });

    await t.test('blueprint opens the configured scenario without an extra navigation', async (child) => {
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        child.after(() => page.close());
        await page.goto(`${base}/fixtures/shared/dev.html?mode=blueprint`);
        const frame = page.frameLocator('#previewIframe1');
        await frame.getByText('Try the first step').click();
        await frame.getByRole('heading', { name: 'Interactive prototype' }).waitFor();
        assert.equal(await page.locator('#scenarioSelect').inputValue(), 's1');
    });

    await t.test(
        'shared default scene opens, state changes emit once, and P0 shows its fallback',
        async (child) => {
            const page = await browser.newPage();
            child.after(() => page.close());
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            const url = `${base}/fixtures/shared/dev.html?scenario=s1`;
            assert.equal((await page.goto(url)).status(), 200);
            const frame = page.frameLocator('#previewIframe1');
            await frame.getByRole('heading', { name: 'Interactive prototype' }).waitFor();
            assert.equal(await page.locator('#scenarioSelect').inputValue(), 's1');

            fs.appendFileSync(
                path.join(root, 'shared/index.html'),
                `
      <div id="deferred" data-scope="p1">Deferred</div>
      <div id="fallback" data-scope-for="p0">P0 fallback</div>
      <button id="directive" data-wf-set="step=done">Advance</button>
      <script>
        window.changes = [];
        ProtoDevBridge.onParamsChange((params, meta) => {
          if (!meta.initial) window.changes.push(params.step);
        }, { step: 'start' });
      </script>
    `
            );
            await page.reload();
            await frame.locator('#directive').waitFor();
            await frame
                .locator('body')
                .evaluate(() => window.ProtoDevBridge.notifyStateChange({ step: 'api' }));
            await frame.locator('#directive').click();
            assert.deepEqual(await frame.locator('body').evaluate(() => window.changes), ['api', 'done']);

            await page.evaluate(() => window.setScopeViewMode('p0_only'));
            await frame.locator('#deferred').waitFor({ state: 'hidden' });
            await frame.locator('#fallback').waitFor({ state: 'visible' });
            assert.deepEqual(errors, []);
        }
    );

    await t.test(
        'single-key shortcuts work in the shell and preview without interrupting edits',
        async (child) => {
            const page = await browser.newPage();
            child.after(() => page.close());
            await page.route(
                (url) => !url.search && /\/_runtime\/dev-(shell-ui|core|inspect)\.js$/.test(url.pathname),
                (route) => route.abort()
            );
            await page.goto(`${base}/fixtures/shared/dev.html`);
            const frame = page.frameLocator('#previewIframe1');
            const preview = frame.locator('summary');
            const inspectOn = page.locator('#btnInspectMode.is-on');
            const inspectBadge = page.locator('#inspectBtnBadge');
            assert.equal(await page.locator('#scopeLensWrap .dev-kbd-pill').textContent(), 'S');
            assert.equal(await inspectBadge.textContent(), 'I');

            await page.locator('#btnQuickInspect').press('i');
            await inspectOn.waitFor();
            await preview.press('i');
            await inspectOn.waitFor({ state: 'detached' });
            assert.equal(await inspectBadge.textContent(), 'I');
            await preview.press('Shift+I');
            await frame.locator('body[style*="crosshair"]').waitFor();
            await preview.press('Escape');
            await inspectOn.waitFor({ state: 'detached' });

            await preview.press('s');
            await page.locator('#btnScopeXray.active').waitFor();
            await page.locator('#btnQuickScope').press('Shift+S');
            await page.locator('#btnScopeP0.active').waitFor();
            await preview.press('n');
            await page.locator('#notesPanel:not(.translate-y-full)').waitFor();
            const notes = page.locator('#pageNotes');
            await notes.pressSequentially('isng');
            assert.equal(await notes.inputValue(), 'isng');
            await preview.press('n');
            await page.locator('#notesPanel.translate-y-full').waitFor({ state: 'attached' });
            await preview.press('g');
            await page.locator('#guideModal').waitFor();
            assert.deepEqual(await page.locator('#guideModal .dev-guide-grid kbd').allTextContents(), [
                'G',
                'S',
                'I',
                '↑ / ↓',
                'N',
                'Esc'
            ]);
            await page.keyboard.press('Escape');
            await page.locator('#guideModal').waitFor({ state: 'hidden' });

            await frame.locator('body').evaluate((body) => {
                const editor = body.ownerDocument.createElement('div');
                editor.contentEditable = 'true';
                body.append(editor);
            });
            const editor = frame.locator('[contenteditable]');
            await editor.pressSequentially('isng');
            assert.equal(await editor.textContent(), 'isng');
            await preview.dispatchEvent('keydown', { key: 'i', isComposing: true });
            await preview.dispatchEvent('keydown', { key: 'i', repeat: true });
            assert.equal(await inspectOn.count(), 0);
            assert.equal(await page.locator('#btnScopeP0.active').count(), 1);
            assert.equal(await page.locator('#notesPanel.translate-y-full').count(), 1);
            assert.equal(await page.locator('#guideModal').isVisible(), false);
        }
    );

    if (target) {
        const smoke = path.join(target, 'prototype.smoke.cjs');
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (err) => errors.push(err.message));
        const launcher = fs.existsSync(path.join(target, 'dev.html'));
        const entry = launcher ? 'dev.html' : 'index.html';
        const response = await page.goto(`${base}/review/${entry}`);
        assert.equal(response.status(), 200, `Could not load ${entry}`);
        if (launcher) {
            await page.frameLocator('#previewIframe1').locator('body').waitFor({ state: 'attached' });
            await page.waitForFunction(
                () => {
                    const frame = document.querySelector('#previewIframe1');
                    return (
                        frame?.contentDocument?.URL !== 'about:blank' &&
                        frame?.contentDocument?.readyState === 'complete'
                    );
                },
                null,
                { timeout: 5000 }
            );
        }
        await page.close();
        assert.deepEqual(errors, [], 'Errors opening the target prototype');
        if (fs.existsSync(smoke)) {
            await require(smoke)({
                browser,
                async waitForText(locator, expected, timeout = 5000) {
                    await locator.filter({ hasText: expected }).waitFor({ state: 'visible', timeout });
                },
                base: `${base}/review`,
                t
            });
        }
    }
});

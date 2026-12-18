const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const scripts = path.resolve(__dirname, '../scripts');
const source = path.resolve(__dirname, '../resources/runtime');

function run(script, ...args) {
    const result = spawnSync('bash', [path.join(scripts, script), ...args], {
        encoding: 'utf8'
    });
    if (result.error) {
        throw result.error;
    }
    return result;
}

function ok(result) {
    assert.equal(result.status, 0, result.stderr);
}

function snapshot(root) {
    return Object.fromEntries(
        fs.readdirSync(root, { recursive: true }).flatMap((relative) => {
            const file = path.join(root, relative);
            const stat = fs.lstatSync(file);
            if (stat.isSymbolicLink()) {
                return [[relative, fs.readlinkSync(file)]];
            }
            return stat.isFile() ? [[relative, fs.readFileSync(file, 'utf8')]] : [];
        })
    );
}

test('lightweight and standalone initialization preserve authored files', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-init-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    const light = path.join(root, 'light');
    ok(run('init-prototype.sh', light, '--plain'));
    assert.deepEqual(fs.readdirSync(light), ['index.html']);
    fs.appendFileSync(path.join(light, 'index.html'), '<!-- authored -->');
    const before = snapshot(light);
    ok(run('init-prototype.sh', light, '--plain'));
    assert.deepEqual(snapshot(light), before);

    const legacy = path.join(root, 'legacy');
    ok(run('init-prototype.sh', legacy));
    for (const file of ['dev.html', 'dev-bridge.js', 'dev.config.js', 'wireframe.css']) {
        fs.appendFileSync(path.join(legacy, file), '\n');
    }
    const legacyBefore = snapshot(legacy);
    ok(run('init-prototype.sh', legacy));
    assert.notEqual(run('init-prototype.sh', legacy, '--shared').status, 0);
    assert.deepEqual(snapshot(legacy), legacyBefore);
    ok(run('init-prototype.sh', legacy, '--refresh'));
    const updated = snapshot(legacy);
    assert.equal(updated['dev.config.js'], legacyBefore['dev.config.js']);
    assert.notEqual(updated['dev.html'], legacyBefore['dev.html']);
    assert.equal(updated['index.html'], legacyBefore['index.html']);
    assert.notEqual(run('init-prototype.sh', legacy, '--plain').status, 0);
    assert.notEqual(run('init-prototype.sh', light, '--plain', '--shared').status, 0);
    assert.equal(fs.existsSync(path.join(root, '_runtime')), false);
});

test('shared initialization never writes the sibling runtime', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-shared-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    const first = path.join(root, 'first');
    const second = path.join(root, 'second');
    const runtime = path.join(root, '_runtime');
    assert.notEqual(run('init-prototype.sh', first, '--shared').status, 0);
    assert.deepEqual(fs.readdirSync(root), []);

    ok(run('sync-runtime.sh', root));
    ok(run('init-prototype.sh', first, '--with-flow'));
    assert.ok(fs.existsSync(path.join(first, 'index.html')));
    assert.ok(fs.readFileSync(path.join(first, 'dev.config.js'), 'utf8').includes('\n  blueprint:'));
    fs.appendFileSync(path.join(first, 'dev.html'), '<!-- authored -->');
    const firstBefore = snapshot(first);
    ok(run('init-prototype.sh', first));
    assert.deepEqual(snapshot(first), firstBefore);
    ok(run('init-prototype.sh', second, '--shared'));
    assert.deepEqual(snapshot(first), firstBefore);
    assert.deepEqual(snapshot(runtime), snapshot(source));

    const stale = path.join(runtime, 'bridge-core.js');
    fs.appendFileSync(stale, '\n/* stale version */\n');
    const conflict = path.join(runtime, 'wireframe.css');
    fs.rmSync(conflict);
    fs.mkdirSync(conflict);
    const broken = snapshot(root);
    assert.notEqual(run('init-prototype.sh', second, '--shared').status, 0);
    assert.notEqual(run('sync-runtime.sh', root).status, 0);
    assert.notEqual(run('sync-runtime.sh', root, '--upgrade').status, 0);
    assert.deepEqual(snapshot(root), broken);
    assert.ok(fs.statSync(conflict).isDirectory());
    fs.rmdirSync(conflict);
    fs.writeFileSync(path.join(runtime, 'custom.txt'), 'preserve me');
    ok(run('sync-runtime.sh', root, '--upgrade'));
    ok(run('sync-runtime.sh', root, '--check'));
    assert.equal(fs.readFileSync(path.join(runtime, 'custom.txt'), 'utf8'), 'preserve me');
    assert.deepEqual(snapshot(first), firstBefore);
});

test('static checks identify invalid parameters, scenarios, and anchors', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-check-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    ok(run('init-prototype.sh', root));
    fs.appendFileSync(
        path.join(root, 'index.html'),
        '<a href="#missing" data-wf-scenario="unknown" data-wf-when="step=lost">Broken</a>'
    );
    fs.writeFileSync(
        path.join(root, 'dev.config.js'),
        `
    window.PROTO_DEV_CONFIG = {
      pages: [{ id: 'home', file: 'index.html', params: { step: { options: [{ value: 'start' }] } } }],
      scenarios: [{ id: 's1', pageId: 'home', params: { step: 'finish' } }, { id: 's2', pageId: 'missing' }]
    };
  `
    );
    const result = spawnSync('python3', [path.join(scripts, 'check-prototype.py'), root], {
        encoding: 'utf8'
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /invalid step='finish'/);
    assert.match(result.stderr, /unknown pageId 'missing'/);
    assert.match(result.stderr, /unknown data-wf-scenario 'unknown'/);
    assert.match(result.stderr, /unknown anchor in '#missing'/);
    assert.match(result.stderr, /data-wf-when: invalid step='lost'/);
});

test('scope, requirement IDs and filtered anchors are checked together', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prototype-requirements-'));
    t.after(() => fs.rmSync(root, { force: true, recursive: true }));
    ok(run('init-prototype.sh', root));
    fs.writeFileSync(
        path.join(root, 'dev.config.js'),
        `
        window.PROTO_DEV_CONFIG = {
            pages: [{ id: 'home', file: 'index.html' }],
            prd: {
                id: 'prd', file: 'prd.html', sourceMarkdown: 'requirements.md',
                params: { iteration: { options: [{ value: '1' }] } }
            },
            scenarios: [{ id: 'check', mode: 'prd', hash: 'REQ-01' }]
        };
    `
    );
    fs.writeFileSync(path.join(root, 'requirements.md'), '## REQ-01 One rule\n## AC-01 Verify\n');
    fs.writeFileSync(
        path.join(root, 'prd.html'),
        '<section id="REQ-01" data-wf-reveal="iteration=2"></section>'
    );
    fs.appendFileSync(path.join(root, 'index.html'), '<p data-scope="later" data-req="REQ-02"></p>');
    const check = () =>
        spawnSync('python3', [path.join(scripts, 'check-prototype.py'), root], {
            encoding: 'utf8'
        });
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /unknown data-scope 'later'/);
    assert.match(result.stderr, /unknown requirement 'REQ-02'/);
    assert.match(result.stderr, /data-wf-reveal: invalid iteration='2'/);
    assert.match(result.stderr, /PRD IDs differ.*AC-01/);
    fs.writeFileSync(
        path.join(root, 'prd.html'),
        '<section id="REQ-01" data-wf-reveal="iteration=1"><p id="AC-01"></p></section>'
    );
    fs.writeFileSync(path.join(root, 'index.html'), '<p data-scope="p0" data-req="REQ-01"></p>');
    ok(check());
});

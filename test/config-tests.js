/* global it, describe */

'use strict';
const assert = require('assert'),
    execFileSync = require('child_process').execFileSync,
    fs = require('fs'),
    os = require('os'),
    path = require('path');

const CONFIG_MODULE = path.resolve(__dirname, '../lib/config.js');

// config.js resolves configuration.yml against process.cwd() when it loads, so each case runs in a fresh process
function mergedOptions(files, cliArgs) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'veeva-config-'));
    try {
        Object.keys(files).forEach(function(name) {
            const file = path.join(dir, name);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, files[name]);
        });
        const script = 'process.stdout.write(JSON.stringify(require(' + JSON.stringify(CONFIG_MODULE) +
            ').mergeOptions(' + JSON.stringify(cliArgs || {}) + ')))';
        return JSON.parse(execFileSync(process.execPath, ['-e', script], { cwd: dir }));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
}

describe('configuration merging', function() {

    it('keeps default paths that configuration.yml does not set', function() {
        const options = mergedOptions({
            'configuration.yml': [
                'paths:',
                '  src: "app"',
                '  dist: "build"',
                '  deploy: "deploy"',
                '  tmp: "build/.tmp"',
                '  pages: "templates/pages"',
                '  layouts: "templates/layouts"',
                '  public:',
                '    dir: "public"',
                '    keep:',
                '      - "CNAME"'
            ].join('\n')
        });
        assert.strictEqual(options.paths.sharedAssets, 'shared');
        assert.strictEqual(options.paths.src, 'app');
        assert.deepStrictEqual(options.paths.public, { dir: 'public', keep: ['CNAME'] });
    });

    it('fills in sibling defaults when only a nested key is set', function() {
        const options = mergedOptions({
            'configuration.yml': 'paths:\n  public:\n    keep:\n      - "CNAME"\n'
        });
        assert.strictEqual(options.paths.src, 'app');
        assert.strictEqual(options.paths.dist, 'build');
        assert.strictEqual(options.paths.pages, 'templates/pages');
        assert.strictEqual(options.paths.layouts, 'templates/layouts');
        assert.strictEqual(options.paths.sharedAssets, 'shared');
        assert.deepStrictEqual(options.paths.public, { dir: 'public', keep: ['CNAME'] });
    });

    it('lets configuration.yml override a default value', function() {
        const options = mergedOptions({
            'configuration.yml': 'paths:\n  dist: "out"\n  sharedAssets: "assets"\n'
        });
        assert.strictEqual(options.paths.dist, 'out');
        assert.strictEqual(options.paths.sharedAssets, 'assets');
        assert.strictEqual(options.paths.deploy, 'deploy');
    });

    it('replaces default arrays instead of merging them index by index', function() {
        const options = mergedOptions({
            'configuration.yml': 'module:\n  dependencies:\n    custom:\n      - "app.js"\n'
        });
        assert.deepStrictEqual(options.module.dependencies.custom, ['app.js']);
        assert.ok(options.module.dependencies.vendor.indexOf('clm-library-2.0.js') !== -1);
        assert.strictEqual(options.module.workflow.assemble.defaultLayout, 'default');
    });

    it('still lets clm.yml replace clm keys from configuration.yml', function() {
        const options = mergedOptions({
            'configuration.yml': 'clm:\n  product:\n    name: "Old"\n    suffix: "-"\n',
            'app/templates/data/clm.yml': 'product:\n  name: "Brand"\n  suffix: "_"\nkey_messages:\n  - key_message: "home"\n'
        });
        assert.deepStrictEqual(options.clm.product, { name: 'Brand', suffix: '_' });
        assert.deepStrictEqual(options.clm.key_messages, [{ key_message: 'home' }]);
    });

    it('keeps CLI arguments and the package name', function() {
        const options = mergedOptions({ 'configuration.yml': 'paths:\n  dist: "out"\n' }, { verbose: true });
        assert.strictEqual(options.verbose, true);
        assert.strictEqual(options.name, 'veeva');
    });

    it('falls back to the defaults when configuration.yml is missing', function() {
        const options = mergedOptions({});
        assert.ok(options.Error);
        assert.strictEqual(options.paths.sharedAssets, 'shared');
        assert.strictEqual(options.paths.dist, 'build');
    });

});

// The store package must contain every file the extension can load, and none of
// the raw sources that are already inside a bundle.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { findMissingFiles, isLeftOut } from '../scripts/package-files.js';

/** Writes { path: content } into a new temp folder and returns the folder. */
function folder(files) {
  const dir = mkdtempSync(join(tmpdir(), 'ss-package-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

const COMPLETE = {
  'manifest.json': JSON.stringify({
    background: { service_worker: 'build/bg.js' },
    content_scripts: [{ js: ['page.js'], css: ['ui/panel.css'] }],
    web_accessible_resources: [{ resources: ['ui/panel.html', 'assets/stickers/*'] }],
  }),
  'build/bg.js': '',
  'page.js': "chrome.runtime.getURL('assets/logo.png'); console.log('not-a-file.png');",
  'ui/panel.css': "a { background: url('../assets/bg.png'); }",
  'ui/panel.html': '<script src="panel.js"></script><a href="https://example.com/x.js"></a>',
  'ui/panel.js': '',
  'assets/logo.png': '',
  'assets/bg.png': '',
  'assets/stickers/one.png': '',
};

describe('store package files', () => {
  test('a complete package has nothing missing', (t) => {
    const source = folder(COMPLETE);
    t.after(() => rmSync(source, { recursive: true, force: true }));
    assert.deepEqual(findMissingFiles(source, source), []);
  });

  for (const lost of Object.keys(COMPLETE).filter((path) => path !== 'manifest.json')) {
    test(`reports ${lost} when it was left out`, (t) => {
      const source = folder(COMPLETE);
      const { [lost]: _removed, ...rest } = COMPLETE;
      const packaged = folder(rest);
      t.after(() => [source, packaged].forEach((dir) => rmSync(dir, { recursive: true, force: true })));
      assert.deepEqual(
        findMissingFiles(packaged, source).map((entry) => entry.file),
        [lost]
      );
    });
  }

  test('notes for developers next to packaged files are not missed', (t) => {
    const source = folder({ ...COMPLETE, 'assets/stickers/README.md': '' });
    const packaged = folder(COMPLETE);
    t.after(() => [source, packaged].forEach((dir) => rmSync(dir, { recursive: true, force: true })));
    assert.deepEqual(findMissingFiles(packaged, source), []);
  });

  test('leaves out bundled sources but keeps files the browser loads directly', () => {
    for (const path of ['background/index.js', 'background/page-reader.js', 'background/must-sell-checker.js', 'suppliers/amazon/adapter.js', 'ui/popup_fix.css']) {
      assert.equal(isLeftOut(path), true, path);
    }
    for (const path of ['manifest.json', 'ui/editor-popup.html', 'src/image-uploader.js', 'common/config.js', 'content_scripts/ebay_prelist.js']) {
      assert.equal(isLeftOut(path), false, path);
    }
  });
});

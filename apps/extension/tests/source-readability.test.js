// Raw control or invisible characters make a file look binary to grep, git and
// store reviewers. Patterns that need them must spell them as \u escapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIRS = ['background', 'common', 'content_scripts', 'sidepanel', 'src', 'suppliers', 'ui'];
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/;

test('no source file contains raw control or invisible characters', () => {
  const offenders = [];
  for (const dir of SOURCE_DIRS) {
    for (const name of readdirSync(join(ROOT, dir), { recursive: true })) {
      if (!/\.(js|css|html)$/.test(name)) continue;
      readFileSync(join(ROOT, dir, name), 'utf8').split('\n').forEach((line, index) => {
        if (HIDDEN.test(line)) offenders.push(`${dir}/${name.replaceAll('\\', '/')}:${index + 1}`);
      });
    }
  }
  assert.deepEqual(offenders, []);
});

test('links that hide a script scheme behind control characters are still unsafe', async () => {
  await import('../common/html-sanitizer.js');
  const { isUnsafeUrl } = globalThis.SSSanitizer;
  for (const url of ['java\u0000script:x', 'java\u0001script:x', 'java\u001fscript:x', 'java script:x', '\tJavaScript:x']) {
    assert.equal(isUnsafeUrl(url), true, JSON.stringify(url));
  }
  assert.equal(isUnsafeUrl('https://example.com/a b'), false);
});

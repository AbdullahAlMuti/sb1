// Decides which source files stay out of the store package, and checks that the
// finished package still holds every file the extension can load.
import fs from 'fs';
import path from 'path';

// Not loaded by the browser: either already inside a file in build/, or unused.
// If one of these becomes needed, verify:prod fails and names it.
const LEFT_OUT = new Set([
  // Inside build/background.bundle.js
  'background/alarm-handler.js',
  'background/bulk-core.js',
  'background/ebay-report.js',
  'background/index.js',
  'background/listing-runner.js',
  'background/message-router.js',
  'background/must-sell-checker.js',
  'background/order-sync-core.js',
  'background/order-sync.js',
  'background/page-reader.js',
  'background/setup.js',
  'background/sync-queue.js',
  'common/api-client.js',
  'common/constants.js',
  'common/message-handler.js',
  'common/pricing-rule-sync.js',
  'common/sync-utils.js',

  // Inside the Amazon, Walmart and AliExpress bundles
  'common/amazon_image_extractor.js',
  'common/analytics.js',
  'common/images/adapters/amazon.image-adapter.js',
  'common/images/adapters/walmart.image-adapter.js',
  'common/images/core/extraction-engine.js',
  'common/images/core/image-deduper.js',
  'common/images/core/image-normalizer.js',
  'common/images/core/image-validator.js',
  'common/images/fallback/modal-click-extractor.js',
  'common/title-quality.js',
  'content_scripts/aliexpress_injector.js',
  'content_scripts/aliexpress_scraper.js',
  'content_scripts/amazon-scraper-v2.js',
  'content_scripts/amazon-variant-scraper.js',
  'content_scripts/amazon_fulfiller.js',
  'content_scripts/amazon_injector.js',
  'content_scripts/image_editor.js',
  'content_scripts/walmart-variant-scraper.js',
  'content_scripts/walmart_injector.js',
  'src/content_scripts/aliexpress.js',
  'src/content_scripts/amazon.js',
  'src/content_scripts/walmart.js',

  // Inside build/suppliers.bundle.js
  'suppliers/aliexpress/adapter.js',
  'suppliers/aliexpress/domains.generated.js',
  'suppliers/amazon/adapter.js',
  'suppliers/core/pricing-core.js',
  'suppliers/core/registry.js',
  'suppliers/core/supplier-adapter.js',
  'suppliers/core/supplier-detector.js',
  'suppliers/index.js',
  'suppliers/walmart/adapter.js',

  // Used only by editors, build scripts or developers
  'common/images/adapters/_template.image-adapter.js',
  'suppliers/aliexpress/domains.generated.json',
  'suppliers/core/types.js',
  'suppliers/global.d.ts',
  'ui/tokens.css',

  // Not used anywhere
  'assets/free shipping.png',
  'ui/img/aliexpress.png',
  'ui/img/copy-icon.svg',
  'ui/img/icon-error.svg',
  'ui/img/icon-ok.svg',
  'ui/img/spinner.gif',
  'ui/new_title_styles.css',
  'ui/popup_fix.css',
]);

/** True when a source file (path from the extension root, with "/") stays out of the package. */
export function isLeftOut(relativePath) {
  return LEFT_OUT.has(relativePath);
}

function listFiles(root, folder = '') {
  return fs.readdirSync(path.join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const relative = folder ? `${folder}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : listFiles(root, relative);
    return [relative];
  });
}

const FILE_NAME = /^[\w./ *-]+\.(?:js|css|html|json|png|jpg|gif|svg|webp)$|\/\*$/;
const LOCAL_URL = /^(?![a-z][a-z0-9+.-]*:|\/\/|#|\$\{)/i;

/** Every file name written in the manifest, wherever it appears. */
function manifestReferences(value) {
  if (typeof value === 'string') return FILE_NAME.test(value) && !value.includes('://') ? [value] : [];
  if (value && typeof value === 'object') return Object.values(value).flatMap(manifestReferences);
  return [];
}

/** Files that `file` loads: tags and url() in HTML and CSS, quoted paths in JavaScript. */
function references(file, content, sourceFiles) {
  if (file === 'manifest.json') return manifestReferences(JSON.parse(content));
  const nextTo = (url) => path.posix.join(url.startsWith('/') ? '' : path.posix.dirname(file), url);
  const found = [];
  if (/\.(html|css)$/.test(file)) {
    for (const match of content.matchAll(/(?:\bsrc|\bhref)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^"')]+)|@import\s+["']([^"']+)/g)) {
      const url = (match[1] || match[2] || match[3]).split(/[?#]/)[0];
      if (LOCAL_URL.test(url) && /\.\w+$/.test(url)) found.push(nextTo(url));
    }
  }
  if (/\.(html|js)$/.test(file)) {
    // A quoted path counts only when the source has that file, so ordinary text is ignored.
    for (const match of content.matchAll(/["'`]\/?([\w./ -]+\.\w+)(?=["'`?#])/g)) {
      if (sourceFiles.has(match[1])) found.push(match[1]);
    }
  }
  return found;
}

/**
 * Follows references from manifest.json and returns the files that are used but
 * absent from the package, as { file, usedBy }.
 */
export function findMissingFiles(packageDir, sourceDir) {
  const packaged = new Set(listFiles(packageDir));
  const sourceFiles = new Set([...listFiles(sourceDir), ...packaged]);
  const missing = [];
  const seen = new Set(['manifest.json']);
  const queue = ['manifest.json'];

  while (queue.length) {
    const file = queue.shift();
    if (!/\.(js|css|html|json)$/.test(file)) continue;
    const content = fs.readFileSync(path.join(packageDir, file), 'utf8');
    for (const reference of references(file, content, sourceFiles)) {
      const targets = reference.endsWith('*')
        ? [...sourceFiles].filter((name) => name.startsWith(reference.slice(0, -1)) && !name.endsWith('.md'))
        : [reference];
      for (const target of targets) {
        if (seen.has(target)) continue;
        seen.add(target);
        if (packaged.has(target)) queue.push(target);
        else missing.push({ file: target, usedBy: file });
      }
    }
  }
  return missing;
}

import fs from 'fs';
import path from 'path';
import { findMissingFiles } from './package-files.js';

const DIST_DIR = path.resolve('./dist/extension-prod');

const FORBIDDEN_STRINGS = [
  'localhost',
  '127.0.0.1',
  'DEBUG_MODE: true',
  'DEBUG = true',
  'console.log(productData)',
  'console.log(exportData)',
  "console.log('🎉 ORDER COMPLETED:', request.payload)",
  "console.log('📦 DESCRIPTION: FULL SCRAPED PRODUCT DATA')",
  "console.log('📋 SCRAPE PREVIEW: Full scraped data')"
];

const FORBIDDEN_FILES = [
  '.env',
  'manifest.dev.json',
  'manifest.prod.json',
  'tests',
  '.git',
  'node_modules'
];

let failed = false;

function scanDir(dir) {
  if (!fs.existsSync(dir)) {
    console.error(`❌ Production build directory not found: ${dir}`);
    process.exit(1);
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (FORBIDDEN_FILES.includes(entry.name)) {
      console.error(`❌ Forbidden file/folder found in production build: ${fullPath}`);
      failed = true;
      continue;
    }
    
    // Ignore images
    if (entry.name.match(/\.(png|jpg|jpeg|gif|ico|svg|webp)$/i)) continue;

    if (entry.isDirectory()) {
      scanDir(fullPath);
    } else {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const str of FORBIDDEN_STRINGS) {
        if (content.includes(str)) {
          console.error(`❌ Forbidden string "${str}" found in production file: ${fullPath}`);
          failed = true;
        }
      }
    }
  }
}

console.log('Scanning Production Extension...');
scanDir(DIST_DIR);

for (const { file, usedBy } of findMissingFiles(DIST_DIR, path.resolve('.'))) {
  console.error(`❌ ${usedBy} needs ${file}, but it is not in the production build`);
  failed = true;
}

// The dashboard's own address. Without it the page says the extension is missing.
const bridge = fs.readFileSync(path.join(DIST_DIR, 'content_scripts', 'bridge.js'), 'utf8');
if (!bridge.includes("'https://app.sellersuit.com'")) {
  console.error('❌ The bridge does not accept https://app.sellersuit.com');
  failed = true;
}

// The store refuses a longer summary.
const { description } = JSON.parse(fs.readFileSync(path.join(DIST_DIR, 'manifest.json'), 'utf8'));
if (description.length > 132) {
  console.error(`❌ The manifest description has ${description.length} characters. The store allows 132.`);
  failed = true;
}

// An old package passes every check above, so also compare it with the code's age.
const builtAt = fs.statSync(path.join(DIST_DIR, 'build', 'background.bundle.js')).mtimeMs;
const SOURCES = ['background', 'common', 'content_scripts', 'sidepanel', 'src', 'suppliers', 'ui', 'manifest.prod.json'];
const newer = SOURCES.flatMap((name) => (fs.statSync(name).isDirectory()
  ? fs.readdirSync(name, { recursive: true }).map((file) => path.join(name, file))
  : [name])).filter((file) => fs.statSync(file).isFile() && fs.statSync(file).mtimeMs > builtAt);
if (newer.length) {
  console.error(`❌ The package is older than the code (${newer[0]}). Run "npm run prepare:prod" again.`);
  failed = true;
}

if (failed) {
  console.error('❌ Production Verification FAILED. Do not publish.');
  process.exit(1);
} else {
  console.log('✅ Production Verification PASSED. Safe to publish.');
}

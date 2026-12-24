# SellerSuit Chrome extension: developer guide

Start here before changing the extension. It is written for people and for AI coding tools.
If this guide and the code disagree, the code is right: fix the guide in the same change.

## 1. What it does

The extension reads a product from a supplier page (Amazon, Walmart, AliExpress), works out the eBay
price from the seller's own rules, and saves the product as an eBay draft. It can do this for one
product or for a whole list (the Bulk Lister). It also copies the seller's eBay orders to the
SellerSuit dashboard.

It is a Chrome Manifest V3 extension in plain JavaScript.

## 2. Rules that must never be broken

1. **No eBay API.** All eBay listing runs in the seller's own signed-in browser. Do not use, propose
   or add eBay's official API for listing. This is the owner's final decision.
2. **Never take an eBay sign-in.** Do not read, store or send a seller's eBay password, token or
   cookies. Listing requests are made from an eBay tab, where the browser is already signed in. The
   uploader also uses short-lived form and photo-upload codes found in that eBay page. They stay in
   the seller's browser: never send them to our server.
3. **Never invent a price.** If the supplier price cannot be read, the product stays without a price
   and is not listed.
4. **Never create a draft twice.** If it is unclear whether eBay saved a draft, ask the seller to
   check. Do not try again automatically.
5. **Never hide a CAPTCHA.** Stop and let the seller solve it. Do not switch to another scraper.
6. **Edit only `apps/extension/`.** `apps/web/public/chrome_extension/`, `dist/` and `build/` are made
   by scripts.

## 3. The parts

Chrome runs the code in separate places. They cannot call each other's functions; they send messages
or use Chrome's storage.

| Part | Runs in | Main files |
|---|---|---|
| Background worker | Chrome itself, no page | `background/index.js` loads the rest |
| Supplier scripts | Amazon, Walmart and AliExpress pages | `content_scripts/*_injector.js`, `suppliers/` |
| eBay scripts | eBay pages | `content_scripts/ebay_*.js`, `order_sync_*.js` |
| Dashboard bridge | sellersuit.com | `content_scripts/bridge.js` |
| Side panel | Chrome's side panel | `sidepanel/` |
| Large panel and image editor | Inside the supplier page | `ui/panel.*`, `ui/editor-popup.*`, `common/editor_core.js` |

`manifest.json` says which script runs on which page.

**Chrome stops the background worker when it is idle.** Anything that must survive goes into
`chrome.storage`, and timed work uses `chrome.alarms`.

## 4. How one product is listed

1. The seller scans a product in the side panel (`sidepanel/panel-main.js`).
2. The panel sends `SCRAPE_SINGLE` or `SCRAPE_VARIANTS` to the supplier page.
3. The page's script finds the supplier's adapter (`suppliers/core/registry.js`). The adapter reads
   the page and returns the common product shape described in `suppliers/core/types.js`.
4. `common/pricing-apply.js` adds the eBay price from the seller's dashboard rules.
5. The product is saved as the shared draft (`common/listing-draft.js`). The seller can edit it.
6. On upload, the panel sends `import_ebay`. `background/message-router.js` stores the product under
   an `uploadSessionId` and opens an eBay tab with that id in the address.
7. `content_scripts/ebay_prelist.js` picks the product up in that tab and calls
   `SellerSuitUploader.run()` in `common/ebay-listing-api.js`. That function:
   1. checks the price, protected brands (VeRO) and duplicates,
   2. finds the eBay category,
   3. creates the draft,
   4. uploads the photos and saves the details.
8. **One item:** the tab opens the eBay draft for the seller to review.
   **Variations:** the tab goes to `bulkedit.ebay.com`, where `ebay_bulkedit.js` adds them.
9. The listing is saved to the dashboard through the `create-listing` function. If that fails,
   `background/sync-queue.js` keeps it and tries again later.
10. When the seller publishes the draft, `ebay_success.js` reports it and the dashboard shows it as
    active.

There is **one uploader**. The Bulk Lister uses it too. Do not write a second one.

## 5. How the Bulk Lister works

It saves **drafts only**. The list lives in our database; the extension only does the work.

1. The dashboard page saves the links and starts the list.
2. `bridge.js` sends `BULK_WAKE` to the background worker. An alarm also wakes it every minute.
3. `background/listing-runner.js` asks the `bulk-lister` function for one item.
4. It opens the supplier page in its own window, has it read (`background/page-reader.js`) and checks
   the product.
5. It gives the product to the normal uploader (step 7 above).
6. **Before the draft is created**, the uploader asks the server (`BULK_BEFORE_DRAFT`). Without a
   clear yes, nothing is sent to eBay.
7. After that it reports the draft number (`BULK_DRAFT_CREATED`) and the result (`BULK_ITEM_RESULT`),
   then asks for the next item.

How an item can end:

| Status in the database | Meaning |
|---|---|
| `listed` | The draft is on eBay |
| `failed`, `skipped` | Nothing was listed; the reason is shown |
| `needs_check` | Contact was lost while eBay was saving. The seller looks and decides |

A problem that would stop every product, such as a CAPTCHA, being signed out of eBay or five failures
in a row, pauses the whole list.

- Decisions and texts for the seller: `background/bulk-core.js` (no browser calls, easy to test)
- Reading a supplier page: `background/page-reader.js`. It is the only page reader; do not write a second one
- The window, the queue, crash recovery: `background/listing-runner.js`
- Database rules: `supabase/migrations/20261228090000_bulk_lister_queue.sql` and the newer
  `20261229090000_must_sell.sql`, which holds the working `bulk_claim` and `bulk_start`
- Design and reasons: `docs/superpowers/specs/2026-12-23-bulk-lister-design.md`

A click on "List it" on the Must Sell page goes into this same queue, through `must_sell_list`. The
worker sees no difference.

## 6. Other features

- **Order sync:** `background/order-sync.js` is the only code that starts one. Its rules are in
  `order-sync-core.js`. `ebay-report.js` downloads the seller's orders report from inside an eBay tab.
- **Sign-in:** the seller signs in to the dashboard. `bridge.js` passes the SellerSuit session to the
  background worker, which checks it with the `auth-status` function before trusting it. See
  `common/auth-helper.js`. This is the SellerSuit sign-in, never the eBay one.
- **Must Sell checker:** `background/must-sell-checker.js`. For admins only. The admin site switches it
  on: with its switch, or by itself when products are added and no computer checks yet. Once a minute it asks `must-sell-check` for one product, has the page
  read by `page-reader.js` and sends what it says. It waits while the Bulk Lister works, and stops at a
  CAPTCHA. Only `admin.sellersuit.com` can switch it (`answerAdmin` in `bridge.js`).
- **Prices:** the formula is only in `suppliers/core/pricing-core.js`. The build copies it to
  `supabase/functions/_shared/pricing-core.js`, so the server gets the same result. Never edit the
  copy. `ui/calculator.js` is a what-if tool and does not price listings.
- **Amazon automatic ordering:** `amazon_fulfiller.js` exists but is switched off in the message
  router.

## 7. Where to change what

| I want to change... | Go to |
|---|---|
| How Amazon is read | `content_scripts/amazon-scraper-v2.js`; the older `amazon-variant-scraper.js` is the backup |
| How Walmart is read | `content_scripts/walmart-variant-scraper.js`, `walmart_injector.js` |
| How AliExpress is read | `content_scripts/aliexpress_scraper.js` |
| Used and refurbished goods on Walmart and AliExpress | `conditionOf` in `suppliers/core/supplier-adapter.js` |
| Product photos | `common/images/`, `common/amazon_image_extractor.js` |
| What is sent to eBay | `common/ebay-listing-api.js` |
| Photo upload to eBay | `common/ebay-photo-uploader.js` |
| SKUs | `common/sku-engine.js` |
| Title rules (80 characters) | `common/title-quality.js`, `_enforceEbayTitle` in `ebay-listing-api.js` |
| A message between parts | `background/message-router.js` |
| Server addresses and settings | `common/config.js`, `config.dev.js`, `config.prod.js` (keep all three in step) |
| Bulk Lister reasons and texts | `background/bulk-core.js` |
| What the Must Sell list gets from a product page | `readingOf` in `background/bulk-core.js` |
| The product card on search pages | `content_scripts/listing_card_injector.js` |
| A new supplier | `docs/HOW_TO_ADD_SUPPLIER.md` |

## 8. How files share code

Most files put one object on `window`, for example `window.SSPricingCore`, and other files use it by
that name. So **load order matters**:

- Background: the import list in `background/index.js`
- Supplier pages: the import lists in `src/content_scripts/`
- eBay pages and the dashboard: the `js` lists in the manifest

The manifest has three versions: `manifest.json`, `manifest.dev.json` and `manifest.prod.json`. A
change usually belongs in all three; a test compares them.

## 9. Run, test and build

Run these in `apps/extension/`:

```bash
npm test                  # all tests
node --test tests/bulk-runner.test.js   # one test file
npm run typecheck         # types in suppliers/
npm run dev               # rebuild while you work
npm run prepare:dev       # makes dist/extension-dev
npm run prepare:prod      # makes dist/extension-prod and the copy the web app serves
npm run verify:prod       # checks the store package (after prepare:prod)
```

To try it: open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick
`dist/extension-dev`. After a new build, press the reload icon there and refresh open pages.

**The build does not minify.** It only joins files together. Keep it that way: Chrome Web Store
reviewers, developers and AI tools must be able to read the code.

Tests use Node's own test runner. `tests/helpers/load-global.js` loads an extension file into a
pretend `window`. Put decisions in files without `chrome.*` calls, like `bulk-core.js`, so they can be
tested without a browser.

Passing tests do not prove that Amazon, Walmart or eBay still work the same way. After changing a
scraper or the uploader, also try one real product and save it as a draft.

## 10. Before you finish a change

- `npm test` and `npm run typecheck` pass.
- A bug fix has a test that failed before the fix.
- A new message is handled in the router, or in the page that receives it.
- New saved data that belongs to the seller is removed on sign-out (`LOGOUT_STORAGE_KEYS` in
  `background/message-router.js`).
- Error texts say what happened and what to do next, in plain English.
- No personal data or tokens in `console` messages.

## 11. Known weak points

- `content_scripts/amazon_injector.js` (about 5,450 lines) and `walmart_injector.js` (about 3,730) are
  very long, and most of the Walmart file repeats the Amazon one. **When you fix one, check the other.**
- `routeMessage` in `background/message-router.js` is one function of about 900 lines.
- `common/panel-extended.js` calls functions in the injector files by name. Search for a name before
  you rename it.
- The scrapers and the uploader depend on pages we do not control. If many products fail at once, a
  changed supplier or eBay page is the first thing to check.
- `append_css.cjs`, `clean_css.cjs`, `fix_ui.*` and `rewrite_html.cjs` are old one-time tools. They
  are not part of the extension.
- `CONNECTION_GUIDE.md` is out of date: it describes files that no longer exist. `AUTHENTICATION.md`
  still calls the bridge `auth_sync.js`; it is now `content_scripts/bridge.js`.

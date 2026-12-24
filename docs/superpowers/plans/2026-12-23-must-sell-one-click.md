# Must Sell one-click listing: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner pastes supplier links in admin; sellers see each product with its price, stock and profit, and save it to eBay as a draft with one click.

**Architecture:** A new admin-only table holds the products. A checker in the owner's extension reads the supplier pages and the server decides what to save. A seller's click puts the product at the front of the existing Bulk Lister queue, and the existing worker does the listing.

**Tech Stack:** Postgres (Supabase), Deno edge functions, Manifest V3 extension in plain JavaScript, React + TypeScript + React Query.

**Spec:** `docs/superpowers/specs/2026-12-23-must-sell-one-click-design.md` (approved). Read both.

## Global Constraints

- All eBay listing runs through the extension in the seller's own browser. Never eBay's official API. Never receive or store an eBay password, token or cookie.
- Never invent a price, stock number or profit. Unknown stays empty.
- Never create a draft twice. Never avoid or solve a CAPTCHA: stop and let the person do it.
- Drafts only. Never write "Listed" for a draft.
- Suppliers: `amazon`, `walmart`, `aliexpress`. Currency: USD only.
- Checks every 12 hours (choices 6, 12, 24), at least 20 seconds between pages, hidden after 7 days without a check.
- Edit the extension only in `apps/extension/`. Never by hand in `apps/web/public/chrome_extension/`, `dist/` or `build/`. Manifest changes go in all three manifests.
- On-screen text is plain English. Money uses the existing `money()` helpers.
- **The checkout holds the owner's own unfinished changes** (about 57 files, including `message-router.js`, `bridge.js` and the injectors). Add to them; never revert, reformat or stage them.
- **No commit, push, live migration or deploy until the owner says so.** Each task ends with a checkpoint that lists its files, in place of a commit.

## Review Focus

1. An out-of-stock page often shows no price. Expect "Out of stock" with the old price kept, not a failed reading. (Tasks 1, 2)
2. A seller paused a full Bulk Lister run with 50 links waiting, then clicks List it. Expect only the clicked product to run. (Task 1)
3. The owner hides or removes a product that sellers have waiting. Expect it to be skipped with a reason, not listed. (Task 1)
4. The product already waits in the seller's Bulk Lister with their own price. Expect it to move to the front and keep that price. (Task 1)
5. Chrome closes in the middle of a check, or a page makes the reader hang. Expect the next product to be checked; the list must not stick on one page. (Tasks 1, 5)

## Files

| File | Job |
|---|---|
| `supabase/migrations/20261229090000_must_sell.sql` | Table, settings, all rules |
| `supabase/tests/must_sell_test.sql` | pgTAP tests |
| `supabase/functions/_shared/must-sell.ts` (+ `.test.ts`) | Judge a reading; card prices |
| `supabase/functions/must-sell-check/index.ts` | The checker's server side |
| `supabase/functions/must-sell/index.ts` | The seller page's data |
| `apps/extension/background/page-reader.js` | Opens and reads one supplier page |
| `apps/extension/background/must-sell-checker.js` | The checking run |
| `apps/admin/src/modules/ebay/must-sell/` | Admin page |
| `apps/web/src/components/dashboard/must-sell/` | Seller cards and button states |

---

### Task 1: Database

**Files:** Create the migration and its test. Modify `packages/types/src/supabase.ts` (new columns and `must_sell_list`).

**Interfaces, produces:**

Table `must_sell_products`: `id uuid`, `supplier`, `supplier_item_id` (unique together), `url`, `title`, `images text[]`, `supplier_ids text[]`, `currency`, `price_min`, `price_max`, `shipping_cost` (null = not stated), `stock_state` (`in_stock`|`out_of_stock`), `stock_count` (null = unknown), `rating`, `review_count`, `variation_count`, `previous_price`, `price_changed_at`, `suspect_min`, `suspect_max`, `status` (`reading`|`showing`|`out_of_stock`|`needs_you`), `reason_code`, `reason`, `hidden bool`, `position numeric`, `claim_id`, `last_checked_at`, `next_check_at`, `failed_checks`, `created_at`, `updated_at`.

Table `must_sell_settings` (one row): `check_hours` in (6, 12, 24), default 12; `worker_id` (the one computer that checks; null = off); `next_page_at`, `last_worked_at`, `pause_code`, `pause_message`.

RLS: admins select both (`public.is_admin((select auth.uid()))`); no direct writes for anyone.

| Function | Who | Returns |
|---|---|---|
| `must_sell_visible(p must_sell_products) → boolean` | internal | not hidden, status `showing`/`out_of_stock`, `price_min` known, checked within 7 days |
| `must_sell_add(p_urls text[]) → jsonb` | admin | `{added, existing: [url], refused: [url]}` |
| `must_sell_edit(p_id uuid, p_action text) → void` | admin | actions `hide`, `show`, `check`, `top`, `remove` |
| `must_sell_admin() → jsonb` | admin | `{settings, products: [row + sellers]}` |
| `must_sell_set_hours(p_hours int)`, `must_sell_continue()` | admin | void |
| `must_sell_list(p_ids uuid[], p_accept_rules bool default false) → jsonb` | seller | `{added, unavailable: [id]}` |
| `must_sell_switch(p_worker uuid, p_on bool) → void` | service | on: this computer takes over; off: only if it is the holder |
| `must_sell_claim(p_worker uuid) → jsonb` | service | `{status}`: `item` (+ `claimId`, `item {url, supplier, supplierItemId}`), `wait` (+ `seconds`), `idle`, `off`, `paused` (+ `code`) |
| `must_sell_save(p_worker uuid, p_claim uuid, p_reading jsonb) → text` | service | `saved`, `again`, `needs_you`, `stale` |
| `must_sell_problem(p_worker uuid, p_claim uuid, p_code text, p_message text) → text` | service | `retry`, `needs_you`, `paused`, `stale` |

**Rules to build in**
- `must_sell_claim`: products not hidden and not `needs_you`, with `next_check_at <= now()`; never-read ones first, then oldest. It sets a new `claim_id`, `next_check_at = now() + 10 minutes` (so a page that crashes the reader cannot block the list) and `next_page_at = now() + 20 seconds`.
- `must_sell_save`: a move of more than half of the old `price_min` or `price_max` stores the new pair as suspect, sets `next_check_at = now()` and returns `again`. The next reading is saved if it equals the suspect pair, else `needs_you` with code `price_jump`. A reading with no price is accepted only when out of stock, and keeps the old price. Success resets `failed_checks` and sets `next_check_at` by `check_hours`.
- `must_sell_problem`: `captcha` sets the pause. `brand`, `not_usd`, `not_new`, `wrong_page` go to `needs_you` at once. Anything else adds one to `failed_checks`, tries again in 1 hour, and becomes `needs_you` at 3. Price, stock and `last_checked_at` never change here.
- Hide, Remove and `needs_you` turn sellers' **waiting** items for that product into `skipped`, code `removed`, "This product is no longer on Must Sell." Items already being worked on are left alone.
- `check` clears the suspect pair and `failed_checks`, sets status back to `reading` if it was `needs_you`, and makes it due now.
- `bulk_job_items`: add `must_sell_product_id` (foreign key, `on delete set null`, indexed) and allow source `must_sell`. `bulk_queues`: add `scope text not null default 'all' check (scope in ('all','must_sell'))`.
- `must_sell_list`: needs both features, else `not_allowed`; needs accepted rules, else `rules_not_accepted`. Takes `lock_bulk_queue`. For each product, in the given order: reuse the seller's waiting or failed/skipped item for it (typed values kept, attempts reset), else insert one with the link from the product table. Skip items that are `scraping`, `uploading` or `needs_check`. Position is after the last item. The 200 limit applies (`queue_full`). Then start the run: scope stays as it is if already running, else becomes `must_sell`. An empty list means "Continue".
- Replace `bulk_claim`: order by `(source = 'must_sell') desc, position, created_at, id`; in a `must_sell` run every look at queued items, including "nothing left" and `supplier_paused`, sees only those. Replace `bulk_start`: also sets `scope = 'all'`. Copy the rest of both functions unchanged from `20261228090000_bulk_lister_queue.sql`.
- Service functions are granted to `service_role` only; the others to `authenticated`. All are `security definer set search_path = ''`.

- [ ] **Step 1: Set up a local test database.** In the scratchpad (not the repo), install `@electric-sql/pglite` and write a runner that creates the roles, `auth.uid()` and the tables the queue migration needs, then loads `20261228090000`, the new migration and a test file. First prove the runner: `bulk_lister_queue_test.sql` must pass 57 of 57. If PGlite cannot run it, stop and tell the owner; do not test on the live database.

- [ ] **Step 2: Write `must_sell_test.sql`**, in the style of `bulk_lister_queue_test.sql`, with these assertions:

```sql
-- access
throws_ok('select * from must_sell_products' as seller, or returns 0 rows); no insert/update/delete for sellers
throws_ok(must_sell_add / must_sell_edit / must_sell_admin as seller, '42501')
ok(NOT has_function_privilege('authenticated', must_sell_switch|claim|save|problem, 'EXECUTE'))
-- adding
is(must_sell_add(ARRAY[az(1), az(1), 'https://www.amazon.de/dp/B000000001']) ->> 'added', '1')
-- one computer
is(claim(B) ->> 'status', 'off')      -- A is the holder
is(claim(A) ->> 'status', 'item'); is(claim(A) ->> 'status', 'wait')   -- 20 seconds
is(save(A, old_claim, good), 'stale')
-- reading
is(save(18.40), 'saved'); is(status, 'showing')
is(save(out_of_stock, no price), 'saved'); is(price_min, 18.40); is(status, 'out_of_stock')
is(save(40), 'again'); is(price_min, 18.40); is(save(40), 'saved'); is(price_min, 40)
is(save(100), 'again'); is(save(70), 'needs_you'); is(price_min, 40)
is(problem('page_failed') x3, 'retry','retry','needs_you'); price_min and last_checked_at unchanged
is(problem('captcha'), 'paused'); is(claim(A) ->> 'status', 'paused')
after an unfinished claim, the next claim returns a DIFFERENT product
-- listing
throws_ok(must_sell_list(ids), 'rules_not_accepted')
is(must_sell_list(ids, true) ->> 'added', '1'); again: still one item for that product
hidden, out of stock, 8 days old: in 'unavailable', no item made
bulk run paused with 3 waiting links, must_sell_list(ids): bulk_claim gives the Must Sell item, then 'idle'; the 3 are still 'queued'
full run going: bulk_claim gives the Must Sell item first, then the others
a link already waiting with price 99: after must_sell_list it is first and draft_overrides ->> 'price' is '99'
must_sell_edit(id, 'hide') with a waiting item: status 'skipped', error_code 'removed'
needs_check item: must_sell_list leaves it alone
```

- [ ] **Step 3: Run it.** Expected: fails, `must_sell_products` does not exist.
- [ ] **Step 4: Write the migration.** Reuse the link pattern from `bulk_add`.
- [ ] **Step 5: Run both SQL test files.** Expected: all pass, including the 57 old ones.
- [ ] **Step 6: Checkpoint.** `npm run typecheck` passes; list the changed files.

---

### Task 2: Server side of the checker

**Files:** Create `_shared/must-sell.ts`, `_shared/must-sell.test.ts`, `must-sell-check/index.ts`. Modify `supabase/config.toml` (`verify_jwt = false`, as for `bulk-lister`).

**Interfaces**
- Consumes: Task 1 service functions; `matchVeroBrands(title, brands)`; `isAdmin(supabase, userId)`.
- Produces: `judgeReading(raw: unknown, brands: unknown): { reading: Reading } | { problem: { code: string; message: string } }`, where `Reading = { title, images, supplierIds, priceMin, priceMax, shippingCost, stockState, stockCount, rating, reviewCount, variationCount }`.
- HTTP `POST must-sell-check`: `{action:'switch', workerId, on}`, `{action:'claim', workerId}`, `{action:'save', workerId, claimId, reading}`, `{action:'problem', workerId, claimId, code, message}`. Not an admin: 403 on every action.

- [ ] **Step 1: Write the failing tests** (`node --experimental-strip-types --test`):

```ts
const good = { title: "Chair", images: ["https://x/1.jpg"], currency: "USD", condition: "New", priceMin: 18.4, priceMax: 18.4, stockState: "in_stock", stockCount: null };
assert.equal(judgeReading(good, []).reading.priceMin, 18.4);
assert.equal(judgeReading({ ...good, currency: "CAD" }, []).problem.code, "not_usd");
assert.equal(judgeReading({ ...good, condition: "Renewed" }, []).problem.code, "not_new");
assert.equal(judgeReading({ ...good, title: "Apple charger" }, ["Apple"]).problem.code, "brand");
assert.equal(judgeReading({ ...good, priceMin: null, priceMax: null }, []).problem.code, "no_price");
assert.equal(judgeReading({ ...good, priceMin: null, priceMax: null, stockState: "out_of_stock" }, []).reading.priceMin, null);
assert.equal(judgeReading({ ...good, images: ["javascript:x"] }, []).problem.code, "photos");
assert.equal(judgeReading({ ...good, stockCount: "many" }, []).reading.stockCount, null);
assert.equal(judgeReading({ ...good, shippingCost: undefined }, []).reading.shippingCost, null);
```

- [ ] **Step 2: Run.** Expected: fails, module not found.
- [ ] **Step 3: Implement `judgeReading` and the function**, following `bulk-lister/index.ts` for CORS, sign-in, rate limit and error answers. If the brand list cannot be read, answer 503 and save nothing.
- [ ] **Step 4: Run.** Expected: pass. **Checkpoint.**

---

### Task 3: Data for the seller's page

**Files:** Create `must-sell/index.ts`. Modify `_shared/must-sell.ts` and its test.

**Interfaces**
- Consumes: `computeFromRule`, `defaultRuleForSupplier`, `readStartingPrices`; `must_sell_visible`.
- Produces: `cardPrices(rule, { supplier, priceMin, priceMax, shippingCost }): { pricing: 'ok'; ebayMin; ebayMax; profitMin; profitMax } | { pricing: 'off' | 'error' }`.
- HTTP `POST must-sell` (signed-in web user with `top_selling_products`, else 403) → `{ products: MustSellProduct[] }`:

```ts
interface MustSellProduct {
  id: string; url: string; supplier: SupplierKey; title: string; image: string;
  costMin: number; costMax: number; shippingKnown: boolean;
  pricing: "ok" | "off" | "error"; ebayMin?: number; ebayMax?: number; profitMin?: number; profitMax?: number;
  stock: "in_stock" | "out_of_stock"; stockCount: number | null;
  rating: number | null; reviewCount: number | null; variationCount: number | null;
  change: "up" | "down" | null;      // price change in the last 7 days
  checkedAt: string; sellers: number | null;   // null below 5
  listing: "draft" | "live" | null;  // the seller's own, matched on supplier_ids
}
```

- [ ] **Step 1: Write the failing tests.** For cost 18.40 and 40.00, shipping `null` and 5, and rules of formula version 1 and 2: `cardPrices` equals `calculatePrice` from `apps/extension/suppliers/core/pricing-core.js` with the same rule, to the cent. A rule with `is_enabled: false` gives `{ pricing: "off" }`.
- [ ] **Step 2: Run.** Expected: fails.
- [ ] **Step 3: Implement.** Read the seller's rules in one query and fill missing suppliers with `defaultRuleForSupplier`; do not write to the database from this page. Sort: in stock first, then `position`.
- [ ] **Step 4: Run.** Expected: pass. **Checkpoint.**

---

### Task 4: One page reader, and honest stock numbers

**Files:** Create `apps/extension/background/page-reader.js`, `tests/page-reader.test.js`. Modify `background/listing-runner.js`, `background/bulk-core.js`, `background/index.js`, `content_scripts/amazon-scraper-v2.js`, `content_scripts/aliexpress_scraper.js`, and their tests.

**Interfaces, produces**
- `SSPageReader.read({ item, openTab, closeTab, onTab, stillMine }) → Promise<product>`: today's `askPage` and `readProduct`, moved, with the same errors and limits.
- `SSBulkRunner.browser = { openTab, closeTab, closeWindow }` and `SSBulkRunner.busy(): boolean` (a run is on).
- `product.stockCount: number | null` from the Amazon and AliExpress readers. Walmart never sets it.
- `SSBulkCore.isWrongPage(product, item): boolean`, taken out of `checkProduct`.
- `SSBulkCore.readingOf(product): object`, the `reading` of Task 2 plus `currency` and `condition`.

- [ ] **Step 1: Write the failing tests:**

```js
// Amazon
stockLeft('Only 3 left in stock - order soon.') === 3;  stockLeft('In Stock') === null
// AliExpress
one SKU with availQuantity 57 -> stockCount 57;  no quantity on the page -> stockCount null, quantity still 1
// readingOf
single product with quantity 30 and no stockCount -> stockCount null
Amazon with several variations and "Only 3 left" -> stockCount null   // the number is for one variation
AliExpress variations 5 and 7, both known -> 12;  one unknown -> null
variants [{price:10},{price:20},{price:5,priceVerified:false},{price:3,inStock:false}] -> priceMin 10, priceMax 20
every variant out of stock -> stockState 'out_of_stock', priceMin null
shippingCost null -> null;  0 -> 0
```

- [ ] **Step 2: Run** `node --test tests/page-reader.test.js tests/bulk-core.test.js`. Expected: fails.
- [ ] **Step 3: Implement.** `readingOf` leaves out the same variants as the uploader (`inStock === false`, `priceVerified === false`, no price).
- [ ] **Step 4: Run `npm test` in `apps/extension`.** Expected: all pass. `bulk-runner.test.js` needs no change except loading the new file. **Checkpoint.**

---

### Task 5: The product checker

**Files:** Create `background/must-sell-checker.js`, `tests/must-sell-checker.test.js`. Modify `background/index.js`, `background/message-router.js`, `content_scripts/bridge.js`, `tests/bridge-origin.test.js`, and the manifests (`http://localhost:3002/*` for the bridge in the two development ones only; the store manifest already covers `admin.sellersuit.com`).

**Interfaces**
- Consumes: Task 2 HTTP actions, Task 4 exports.
- Produces: `SSMustSellChecker = { turnOn(), turnOff(), status(), tick(), signOut() }`.
- Page messages, admin site only: `GET_MUST_SELL_CHECKER`, `SET_MUST_SELL_CHECKER { on }` → `MUST_SELL_CHECKER_STATE { success, on, note, version }`. Notes: `not_admin`, `signed_out`, `other_computer`, `offline`.

**How it runs:** alarm `ss-must-sell-check`, every minute, only while on. Each alarm checks at most one product, so the pace is slower than the 20-second minimum and about 700 products fit in 12 hours. Nothing runs while `SSBulkRunner.busy()`; a check in progress is dropped when listing starts. The window is closed after each check.

- [ ] **Step 1: Write the failing tests,** using the pretend browser of `bulk-runner.test.js`:

```js
'off by default: no alarm, no request'
'on: one alarm reads one page and sends one save'
'listing is running: no claim is sent'
'listing starts during a check: the tab closes, nothing is saved or reported'
'CAPTCHA page: sends problem "captcha", closes the tab, opens no other page'
'a page for another product: sends problem "wrong_page"'
'server says off: switches itself off with note other_computer'
'403: switches itself off with note not_admin'
'worker stopped during a read: the next alarm closes the old tab and claims again'
'sign-out: switches off'
// bridge
'admin.sellersuit.com: PING and the two checker messages are answered'
'admin.sellersuit.com: BULK_WAKE and the other dashboard messages are ignored'
'app.sellersuit.com: SET_MUST_SELL_CHECKER is ignored'
```

- [ ] **Step 2: Run.** Expected: fails.
- [ ] **Step 3: Implement.** Router action `MUST_SELL_CHECKER` accepts only senders on the admin site. Keep each localhost address on its own line in `bridge.js`; the store build removes such lines.
- [ ] **Step 4: Run** `npm run check:extension` from the root. Expected: tests, types and lint pass. **Checkpoint.**

---

### Task 6: Admin page

**Files:** Create in `apps/admin/src/modules/ebay/must-sell/`: `MustSellPage.tsx`, `useMustSell.ts`, `useChecker.ts`, `must-sell.ts`, `must-sell.test.ts`. Modify `app/routes.tsx` (page `must-sell`, label "Must Sell", group eBay; remove `must-sell` from the Products redirects), `core/data/keys.ts`, `modules/catalog/ProductFormDialog.tsx` (label "Our pick").

**Interfaces**
- Consumes: `must_sell_admin`, `must_sell_add`, `must_sell_edit`, `must_sell_set_hours`, `must_sell_continue`; `readPaste`, `checkLink`; Task 5 messages.
- Produces: `statusOf(p): { label, tone }`, `stockText(p): string`, `checkerWarning(settings, now): string | null`.

- [ ] **Step 1: Write the failing tests:**

```ts
statusOf: hidden wins over every status; labels "Reading", "Showing", "Out of stock", "Needs you", "Hidden"
stockText: count 3 -> "3 left"; in stock, no count -> "In stock"; out -> "Out of stock"; never read -> ""
checkerWarning: off -> "Prices are not being checked. Turn checking on, on one computer."
                paused captcha -> the pause text; last worked 25 hours ago with products -> warning; 2 hours ago -> null
```

- [ ] **Step 2: Run** `npm --workspace @sellersuit/admin test`. Expected: fails.
- [ ] **Step 3: Build the page** with `PageHeader`, `cardClass`, `DataTable`, `StatusBadge`, `ConfirmDialog` (Remove only). From top to bottom: checker switch, last worked, hours and Continue; the paste box with one result line per refused link; the product table with photo, name, supplier, price, stock, last check, sellers, status with its reason, and actions. Refresh every 10 seconds while a product is Reading, else every minute. No extension found: the switch is off and says "Install the SellerSuit extension on this computer first."
- [ ] **Step 4: Run tests, typecheck, and open the page** in the preview, wide and narrow. Before the migration is live, use a made-up answer in the browser only; keep no fake data in the code. **Checkpoint.**

---

### Task 7: Seller's Must Sell page

**Files:** Create in `apps/web/src/components/dashboard/must-sell/`: `must-sell-data.ts`, `must-sell-data.test.ts`, `useMustSell.ts`, `MustSellCard.tsx`. Rewrite `pages/dashboard/MustSellItems.tsx`. Modify `components/dashboard/bulk-lister/BulkParts.tsx` (a "Must Sell" mark when `source === "must_sell"`).

**Interfaces**
- Consumes: Task 3 answer, `must_sell_list`, `useBulkQueue`, `useBulkExtension`, `pauseOf`, `noteText`, `reasonOf`, `draftLink`, `RulesDialog`, `CheckOnEbayDialog`, `bulk_resolve`.
- Produces: `buttonOf(p, items: BulkItem[], device: "ready" | "missing" | "old" | "phone" | "checking"): { kind, label, note }`.

- [ ] **Step 1: Write the failing tests:**

```ts
queued, 2 before it        -> waiting, "Waiting", "2 products before this one"
queued, next               -> note "Next"
scraping / uploading       -> busy, "Listing...", the text from statusOf
listed item                -> draft, "Open draft", "Saved on eBay. Publish it there."
listing "live"             -> listed, "In your listings", "Live"    // wins over a listed item
listing "draft", no item   -> listed, "In your listings", "Draft"
failed / skipped           -> retry, "Try again", reasonOf(item)
needs_check                -> check, "Check on eBay"                // never "Try again"
out of stock               -> off, "Out of stock"
ready + missing/old/phone  -> "Get the extension" / "Update the extension" / "Open on your computer"
draft + phone              -> still "Open draft"
two items for one product  -> the newest decides
range(24.99, 39.99) -> "$24.99 to $39.99";  range(5, 5) -> "$5.00"
filter and sort: search, supplier, highest profit; out of stock always last
```

- [ ] **Step 2: Run** `npx vitest run apps/web/src/components/dashboard/must-sell` from the root. Expected: fails.
- [ ] **Step 3: Build it.** A click calls `must_sell_list([id])`, then `wake()`; on `rules_not_accepted` it shows `RulesDialog` and repeats with `p_accept_rules: true`. Several quick clicks are sent one after another, in click order. One message at the top for a pause or note; its Continue button calls `must_sell_list([])`, then `wake()`. Remove `pending_ebay_listing`, the rank medals, HOT and estimated revenue. Empty page: "New products are on the way."
- [ ] **Step 4: Run tests, typecheck and lint, and open the page** in the preview: wide, phone width, and dark. **Checkpoint.**

---

### Task 8: Check everything, then release with the owner

- [ ] **Step 1:** Run both SQL test files, the function tests, `npm run check:extension`, `npm run typecheck`, `npm run lint`, the admin and web tests, and `npm run build`. Compare any failure with the state before this work and report it.
- [ ] **Step 2:** One fresh reviewer reads the whole change against the spec. Fix what is real.
- [ ] **Step 3: Ask the owner before each of these:** commit; apply the migration; deploy `must-sell-check` and `must-sell`; publish the admin and web apps; build the extension with `npm run prepare:extension:dev` for the owner's computer.
- [ ] **Step 4:** Live test from section 11 of the spec, by the owner. **Sellers get the new page only after the Bulk Lister draft test passes.** Until then, no products are added, or the page stays unpublished.
- [ ] **Step 5:** Add the checker and the page reader to `apps/extension/README.md`.

Publishing live (spec section 9, step 4) is not part of this plan.

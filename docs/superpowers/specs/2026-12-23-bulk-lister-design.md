# Bulk Lister: workflow and design

**Status: approved by the owner on 23 December 2026. Build it.**

**Owner's final rule: this is a non-API lister.** Everything runs through the Chrome extension in the
seller's own signed-in browser. SellerSuit never asks for, stores or sends an eBay password, token or
cookie. Make it as fast and reliable as possible.

Screens: [2026-12-23-bulk-lister-mockup.html](2026-12-23-bulk-lister-mockup.html)

## 1. What we are building

A seller pastes many supplier links or uploads a CSV, chooses Draft or Active, and presses Start.
SellerSuit lists the products on eBay one by one.

**The promise:** one bad link never stops or damages the others. Every link ends in exactly one
clear result. SellerSuit never knowingly lists the same product twice.

**Why now:** public launch on 1 January 2027, open to sellers worldwide.

### Decided by the owner
- Paste links or upload a CSV, with mixed suppliers in one batch.
- The seller chooses Draft or Active.
- Items are listed one by one, and a failure stays with its own item.
- eBay.com is the only eBay site at launch.

### Proposed here (approving this document approves these)
- Launch suppliers: Amazon.com, Walmart.com and AliExpress, priced in US dollars. Temu comes later.
- Draft is the default. Active ships only if it passes the test in section 6.
- Up to 200 waiting links per seller. This is a server setting, so it can change without a release.
- One computer works on a seller's queue at a time.

### Not in this release
Temu, other eBay sites, currency conversion, scheduled listing, running two items at once,
listing with the browser closed, and price or stock monitoring after listing.

### What would make this a failure
- The same product listed twice.
- A listing at a wrong price.
- "Done" shown for something that did not happen.
- A seller surprised that something went live.

## 2. What we found in today's version

Checked in the code and the live database on 23 December 2026.

| # | Finding | Effect |
|---|---|---|
| 1 | The CSV reader splits on every comma. `"1,299.00"` becomes a price of **1**. CSV prices also count as manual, so the below-cost check is skipped. | A $1,299 item can be drafted at $1. |
| 2 | Files separated by semicolons, normal in much of Europe, lose their title and price. | The seller's title and price are ignored without saying so. |
| 3 | The queue runs from a copy inside one browser. The server does not know who is working. | Two computers can list the same links. |
| 4 | Nothing keeps the extension awake during an upload. Chrome can stop an idle extension after 30 seconds. | Items end as "Interrupted". |
| 5 | Stop clears the job while an item may still be uploading. | The item can stay on "Uploading" forever. One row has since 11 June. |
| 6 | Plan and credit limits are checked when the dashboard row is saved, after the eBay draft exists. Bulk does not pass on a failed save. | A draft exists on eBay, bulk shows success, the dashboard has no listing. |
| 7 | AliExpress has a working adapter, but the bulk page rejects its links. Amazon short links and mobile links are rejected too. | Good links refused. |
| 8 | Only US dollar prices are supported, but amazon.de, .co.uk, .ca, .com.au and walmart.ca links are accepted. | They fail later, after a full page scan. |
| 9 | Rejected links are only counted. | The seller cannot tell which ones to fix. |
| 10 | "+ Bulk" on the supplier product card saves to a list nothing reads. | The product never reaches the queue. |
| 11 | The website says bulk "publishes in the background" and shows a Temu logo. | Neither is true today. |

## 3. Approaches considered

| | A. Patch today's version | B. Server keeps the queue, extension does the work |
|---|---|---|
| How | Fix the bugs, keep the queue in the browser | The server hands out one item at a time and records every step |
| Good | Smallest change | Survives crashes and a second computer; reuses the upload code that works |
| Bad | Cannot stop two computers listing the same item | Chrome must stay open |

**Chosen: B.** Order sync already works this way, so the pattern is known in this project. The server
only holds links, prices and results. It never holds anything that can sign in to eBay.

## 4. The seller's workflow

### Step 1: Add links
- One box for pasting. Links may be separated by lines, spaces or commas, or sit inside other text.
- CSV by drop or browse, with a sample file. Columns: `url` (required), `title`, `price`, `sku`.
- Links added from the extension arrive here too, including "+ Bulk" on product cards.

### Step 2: Check
Takes seconds and opens no supplier pages. Every link gets one result:

| Result | Example reasons | What the seller can do |
|---|---|---|
| Ready | | Nothing |
| Needs a fix | Price unclear, title over 80 characters | Edit it here |
| Can't be listed | Not a product page; supplier not supported; non-US store; repeated in this batch; already in your listings | See why, copy the link, remove it |

Also shown: how many listings and credits the plan has left, compared with the number of links.
**Nothing is dropped silently.** The number added always equals the number shown.

### Step 3: Choose and start
- **Save as drafts** (default) or **Publish live**.
- Time between items: 30 seconds to 1 hour, default 60 seconds.
- AI titles, with the credit cost shown.
- Publish live needs a confirmation naming the number of items.
- Before a seller's first run, a one-time notice explains eBay's dropshipping rule (section 9).

### Step 4: Run
- Shows the current product and step, waiting items, and finished items.
- The seller may close the SellerSuit page. Chrome must stay open and the computer awake.
- **Pause** finishes the current item, then waits. There is no button that cuts an item in half.
- Links can be added while it runs; they join the end.
- Supplier and eBay pages open in one separate SellerSuit window, so they do not cover the
  seller's work. If scanning proves unreliable there, we keep tabs in the current window.

### Step 5: Report
Counts and one row per link, with: **Try again** (asking for a new price or title when that
was the problem), **Try failed again** for all of them, **Copy links that need me**, **Download report (CSV)** and **Open on eBay**.

## 5. How an item moves

```
Waiting -> Reading supplier page -> Checking -> Creating eBay draft -> Draft saved -> (Publishing) -> Live
                 |                     |                 |                                 |
              Failed          Skipped / Failed     Check on eBay               stays a draft + reason
```

### Every item ends in one of these
| Result | Meaning | Retry |
|---|---|---|
| Draft saved | The draft is on eBay | Not needed |
| Live | Published, with an eBay item number | Not needed |
| Failed | Stopped before anything reached eBay | Safe |
| Skipped | Left out on purpose: duplicate, protected brand, not new, out of stock | After a change |
| **Check on eBay** | We lost contact while eBay was creating it, so it may exist | Only after the seller answers "It's there" or "It's not there" |

### Why nothing is listed twice
1. **Same product, one place in the queue.** The database refuses a second waiting copy of the
   same supplier product for the same seller.
2. **One worker.** The extension asks the server for the next item. The server gives a
   three-minute pass to one computer and refuses any other. The pass renews every 20 seconds,
   which also keeps the extension awake.
3. **A lost pass means stop.** A computer whose pass expired cannot save results or start a draft.
4. **Write it down first.** Just before eBay is asked to create the draft, the server must record
   "creating draft". If that record fails, eBay is not contacted.
5. **Never guess.** If contact is lost before that point, the item goes back to Waiting (at most
   three tries). If it is lost after, it becomes "Check on eBay" and is never retried automatically.

No system can promise a mathematical "never", because eBay and our server cannot save in one
single step. Rule 5 covers that small gap by asking the seller instead of risking a duplicate.

### Checks on each product, before eBay is contacted
Supplier page matches the link, new condition, in stock, price found and in US dollars, final price
above cost, at least one photo, not already listed, no protected brand, plan and credits available,
supplier not paused by admin. **If a check cannot run, the item is not listed.**

A CSV or edited price below cost is no longer accepted silently. The item fails with "Price is below
cost", and **Try again** asks the seller to change the price or confirm it for that item.

### When one item fails, and when everything pauses
| Only this item | Pause everything, item goes back to Waiting |
|---|---|
| Page missing or slow | Supplier asks for a CAPTCHA |
| Out of stock, not new | Signed out of eBay or SellerSuit |
| No price, or price below cost | Plan limit or credits used up |
| Protected brand, duplicate | eBay selling limit reached |
| Photo or category problem | Supplier paused by admin, or extension too old |
| | The same unexpected error five items in a row |

A pause says what happened and what to do, with one button to continue. SellerSuit never tries to
solve or avoid a CAPTCHA.

## 6. Active mode ("Publish live")

There is no publishing code today, only code that notices when a seller publishes by hand. So:

1. Every item is saved as a draft first, exactly as in Draft mode.
2. It is published only if required eBay details are complete, photos uploaded and price is safe.
3. If anything is missing, or eBay refuses, it stays a draft with the reason shown.
4. "Live" is shown only after eBay gives an item number.
5. Contact lost while publishing gives "Check on eBay", never an automatic second try.

**Test before release:** 20 real listings on the owner's eBay account, with single and
multi-variation items from all three suppliers. Required: no wrong price, no duplicate, no false
"Live". This creates real listings and possible eBay fees, so it needs the owner's separate OK.

**If it does not pass, launch has Draft only and the Active option is hidden.** It has its own
on/off switch in admin, so it can be turned on later without a new release.

## 7. Sellers worldwide

"Worldwide" here means sellers anywhere, selling on eBay.com.

- **Prices:** suppliers may show local currency to a seller outside the US. We cannot convert yet,
  so the item fails with "Set the supplier site to US dollars and deliver to a US ZIP code first", with a
  short guide per supplier. This guide is also shown before the first run.
- **CSV files:** comma, semicolon and tab separators; quoted text; Excel's UTF-8 files; accents.
- **Numbers:** `1,299.00`, `1.299,00` and `12,99` are read correctly. A truly unclear value such as
  `1,299` is marked "Needs a fix" and never guessed.
- **Times** use the seller's own clock.
- **Language:** English at launch. Messages are kept in one place so they can be translated later.

## 8. Screens

One page, three states: **Add and check -> Running -> Report**. The mockup covers all of them,
plus the pause, "Check on eBay" and confirmation dialogs. It uses the app's existing colours and
fonts, with darker coral and grey where today's shades are too pale to read easily.
It works on phones for viewing progress; running needs desktop Chrome.

Wording rules: say "Draft saved", never "Listed", for a draft. Every error says what happened and
what to do next. No supplier error codes on screen.

## 9. eBay rules

[eBay's policy](https://www.ebay.com/help/policies/listing-policies/drop-shipping-policy?id=4176)
allows dropshipping from wholesale suppliers. It prohibits listing an item and then buying it from
another retailer or marketplace that ships directly to your customer. Accounts can be restricted or
suspended.

- Show this plainly, once, before the first bulk run, and record that the seller agreed.
- Draft stays the default.
- Website wording must not suggest that eBay approves this.
- The upload uses eBay's own web pages in the seller's browser. eBay can change them without notice.
  **Owner action:** have a lawyer check the supplier and eBay terms before launch.

## 10. For the builder

This section describes what was built on 23 December 2026. Drafts only: "Active" is not built.

**Database** (`20261228090000_bulk_lister_queue.sql`, additions only)
- `bulk_queues`, one row per seller: `state` (idle, running, paused), `pause_code`, `pause_message`,
  `interval_seconds` (10 to 600, normally 15), `use_ai_title`, `worker_id`, `lease_until`,
  `next_item_at`, `started_at`, `errors_in_a_row` and the date the seller accepted the rules.
- `bulk_job_items` gains `claim_id`, `attempts`, `error_code`, `ebay_draft_id`, `price_confirmed`,
  `finished_at` and what the page shows about a product. Statuses gain `needs_check`. `listed`
  keeps meaning "draft on eBay".
- A unique index on seller, supplier and supplier product for waiting, working and `needs_check` rows.
- Every failed or doubtful product counts. Five in a row pause the queue, so a change on a supplier's
  or eBay's page cannot use up a long list.
- Sellers read their own rows and change them only through `bulk_add`, `bulk_start`, `bulk_pause`,
  `bulk_edit`, `bulk_retry`, `bulk_resolve` and `bulk_remove`, which the page calls directly.

**Edge function `bulk-lister`**, for the extension only: claim, renew, before a draft, draft created,
finish and hold. Each one locks the seller's queue row, so two computers can never hold the same
product. Feature, plan and credits are checked again at each claim.

**Shared code:** one link and CSV reader in `packages/marketplace-core`, used by the page and the
function. The server's answer is final.

**Extension**
- `listing-runner.js` becomes a worker that asks the server for items. Keep the existing scrape and
  upload code; do not write a second uploader.
- The uploader reports `creating_draft` and waits for the server's OK before contacting eBay, then
  reports the draft ID as soon as eBay returns it.
- Results are kept locally until the server confirms them. Resend is safe, using `claim_id`.
- A failed dashboard save is reported as a draft with a save problem, not as plain success.
- Point "+ Bulk" on product cards to the inbox the dashboard reads.
- The page asks for an update if the extension is too old, instead of running the old way.

**Admin:** the retry button must not requeue `needs_check` rows.

**Website:** correct the bulk FAQ and feature text, name the three launch suppliers, and remove Temu
until it works.

**Left to the builder:** file layout, component structure, exact animation, and retry timing within
the limits above.

## 11. How we will know it works

Automated: link and CSV reader cases from sections 2 and 7; every status change; two workers asking
at the same moment (one wins); an expired worker trying to save (refused); lost contact at each
step; one seller unable to see or change another's rows.

Known limit: if a connection drops before eBay answers at all, Chrome itself may send the same
request again, which can leave more than one copy of that draft. The product then shows "Check on
eBay", or "Draft saved" if a repeat got through.

Still to do, live, on the owner's own accounts, in Draft mode:
1. 50 mixed links including at least 10 bad ones. Every link gets the right result.
2. Close Chrome at each step of an item, then reopen.
3. Two computers press Start together.
4. Sign out of eBay halfway through, then continue.
5. A CSV made in Excel with European settings.

**Pass means:** no duplicates, no lost links, no wrong prices, no false results. The live run also
gives the real time per item, so the page can show an honest estimate.

## 12. Getting to 1 January

1. Owner approves this design.
2. Database, function and the link and CSV reader, with tests.
3. Extension worker, then the page.
4. Live tests in Draft mode. Active test only with the owner's OK.
5. Release: database, function, extension, page, then website text.

The Chrome Web Store reviews every extension update, and we do not control how long that takes.
Reviews can take days, sometimes weeks. **Submit as soon as the live Draft test passes.**

**If the store or the tests are late:** launch SellerSuit on time with Bulk Lister set to
"paused" in admin. That switch already exists. Do not launch the current version of bulk to the
public: findings 1 and 3 can cost sellers money.

**First to cut if time is short:** Active mode, then the separate window, then the downloadable
report. **Never cut:** the server queue, "Check on eBay", the CSV price fix, or the live tests.

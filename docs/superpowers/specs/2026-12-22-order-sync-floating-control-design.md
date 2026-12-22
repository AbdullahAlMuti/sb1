# eBay order sync: safe engine + floating control on eBay

Status: approved 2026-12-22. Steps 1 and 2 are built and tested locally; nothing is live yet. Builds on `2026-12-23-order-sync-scheduler.md`.

## Prompt

> Make eBay order sync safe to run at any time, from any place, on any number of tabs and
> computers. Two syncs for one account must never write at the same time, and a sync that
> was cut off must never block the next one or save old data over new.
>
> On eBay Seller Hub, show one small floating button that the seller can drag anywhere.
> A click opens a small panel with: Sync now, automatic sync (off, every N hours, at set
> times), last sync, next sync, and what to do if something is wrong. It uses the same
> engine and the same saved schedule as the dashboard; it never has its own copy of either.
>
> It must not slow or break eBay's page, must not cover eBay's own buttons for good, must
> work with the keyboard, and must never show "synced" unless the orders were saved.

## What exists

The engine in `apps/extension/background/order-sync*.js` and `ebay-report.js` is written and
tested but not released. Its database part and the `order-sync` function are live. Customers
still have the old extension, which syncs on its own when pages open.

Already right in the new engine: one run per browser, a five-minute lease per account in the
database, repeated saves of the same order are harmless, results tell the truth, one alarm
for the exact next run, retries after 15 and 60 minutes.

## Race conditions still open

| # | What can happen | Fix |
|---|---|---|
| 1 | The lease lasts 5 min, but a slow last batch plus its retry can end after it. A second computer may then start while the first still writes. | Every batch carries `run_id`. The server checks the lease in the database and extends it with each batch. A run that lost its lease gets 409 and stops. |
| 2 | Chrome stops the worker mid-run. The lease stays for up to 5 min, and Sync now says "running on another device". | Keep `run_id` in `chrome.storage.session`. On restart, end that run first, then start again. Give the lease a device id so the same browser can take over its own dead run. |
| 3 | A computer sleeps mid-run and wakes with an old report. | Same as 1: the save is refused, and a new run downloads a new report. |
| 4 | The old extension saves without a lease next to the new one. | Raise the minimum version in admin after the new release is out; until then saves without `run_id` stay allowed. |
| 5 | The schedule is changed in the dashboard and on eBay at once. | Both save through one server action. It returns the stored row, and every open tab shows that row. |
| 6 | Several eBay tabs show different states. | Tabs hold no state. They all draw `orderSync` from extension storage and its change event. |
| 7 | Double click, or click during an automatic run. | The engine already joins the running sync; the button shows the same progress. |
| 8 | The seller changes account mid-run. | Already refused by `expected_user_id`; kept, with a test through the new button. |

The check and the write must happen together: batch save moves into one database function that
locks the lease row, so a lease cannot be lost between the check and the write.

## Floating control

- **Where:** Seller Hub pages on `www.ebay.com` (`/sh/*`, `/mesh/ord*`). Not on shopping pages,
  not on listing forms.
- **Closed:** a 44 px round button. Its look tells the state: idle, syncing, needs attention.
- **Open:** Sync now, Automatic sync, Last sync, Next sync, one line of help on a problem, and a
  link to the orders in the dashboard.
- **Move:** pointer drag with a 5 px threshold, so a click is never read as a drag. On release it
  goes to the nearest side edge. Position is saved as side + height in percent, so it stays on
  screen when the window changes. "Move to other side" and the arrow keys do the same without
  dragging (WCAG 2.2, 2.5.7).
- **Hide:** "Hide on eBay" in the panel; turned back on from the side panel.
- **First automatic sync:** shows the same consent text as the dashboard, and "Agree and turn on".
- **Isolation:** closed shadow root, own styles, no work until the page is idle, no polling.

### States

References: Trendtrack (panel on the right edge, dark header, close button), AutoDS (small card with
one main button), Sider (pill that says what is running, steps with check marks), Loom (small bar
only while recording), Dropbox (separate icons for syncing, synced, paused, offline, failed),
Atlassian (a synced indicator goes away; it does not stay and shout).

| State | Closed | Open panel |
|---|---|---|
| Ready (automatic on) | White round button, sync icon | Last sync, next sync, Sync now |
| Syncing | Grows to a pill: turning icon + "Syncing" and the real count while saving | Three steps: getting the report, reading orders, saving 200 of 640 |
| Synced | Pill for 4 seconds: check + "3 new orders" or "Up to date", then back to Ready | Result of this run |
| Automatic off | Gray, half tucked into the edge; comes out on hover or focus | "Automatic sync is off", turn on, Sync now |
| Needs the seller | Amber pill: warning icon + "Sign in to eBay"; stays until solved | What happened and one button that fixes it |
| Another computer | Turning icon, no pill | "Syncing on another computer", no Sync now |

Every state differs by icon and text, not only by color. The icon does not turn when the seller's
system asks for reduced motion. No sound, no pulsing, no badge that counts up. A failure that will
be tried again by itself is shown only in the panel, not as an amber pill.

### Quiet by default (changes the table above)

- At rest the button is half tucked into the edge in every state except "Synced" and "Needs the
  seller". Hover or keyboard focus brings it out. Automatic off uses the crossed icon in gray.
- A scheduled sync only turns the icon. The wide pill appears only when the seller pressed Sync now.
- "Synced" is shown only after Sync now, or when a scheduled sync found new orders.
- The panel opens on a click only. It never opens by itself, on hover, or after an update.
- Escape or a click outside closes it. It hides while printing and in full screen.
- It never covers a focused field or button: if one is under it, it tucks in.
- Menu: move to other side, hide until tomorrow, hide on eBay. Hiding never stops automatic sync.
- The blue message box that `ebay_order_detail_scraper.js` puts on order pages goes away; the button
  shows that state instead, so there is one SellerSuit element on the page.

### Features

First release: Sync now; automatic sync switch; every N hours or set times; last and next sync;
result of the last run; new orders since the seller last looked; one fix button per problem; open
orders in the dashboard; move and hide.

Second release: orders to ship today and late ones; save this order again (order page); open the
supplier page from the SKU. "To ship" waits because the released extension never stored shipping
dates, so shipped orders still look unshipped. Turn it on per account only after the new engine has
completed a full 90-day sync.

Left out: profit (no cost data is stored yet), automatic buying on Amazon (eBay and supplier account
risk), sounds, sales messages, buyer names or addresses.

### As built

- The browser names the run and stores the name before it asks for the lease, so a dead run can always be
  ended. This replaced the device id.
- Saves go through `save_ebay_orders`, which checks the run and writes in one transaction. A run that was
  replaced gets 423.
- "Another computer" is a short message after Sync now and a line in the panel. The icon does not turn for
  it: this browser cannot know when the other one ends.
- The dashboard still saves the schedule itself, to the same row. The extension reads that row one request
  at a time and again at the start of each run, so an older schedule cannot replace a newer one.
- Release order: migration `20261227090000`, then `order-sync` and `sync-ebay-orders`, then web and extension.

### Security
- The page talks to the worker with its own three messages: status, sync now, save schedule.
  They are accepted only from our content script, top frame, `https://www.ebay.com/`.
- Only real clicks count (`event.isTrusted`), so eBay page code cannot press the button.
- Answers hold times, counts and a status code. No tokens, no buyer data.

## Approaches

1. **Extension only.** Fast to ship, no approval needed. Works only while Chrome is open and the
   seller is signed in to eBay. eBay's user agreement forbids "automated means" without its
   permission, so automatic sync carries a risk to the seller's account.
2. **Official eBay API only.** The seller connects once. Our server receives new orders by
   webhook (`ORDER_CONFIRMATION`) and collects the rest with `getOrders`. Runs day and night.
   Needs an eBay developer account, production keys, and handling of account deletion notices.
3. **Both, in order (recommended).** Ship 1 now with the control. Then add 2 behind the same
   control and the same lease; sellers who connect stop needing the report download.

## Steps

1. Close races 1–6 (server first, then extension), each with a failing test first.
2. Floating control, with drag, keyboard, all states, and tests.
3. Real-browser test with the seller's own eBay account: two tabs, two Chrome profiles, worker
   stopped mid-run, network cut, eBay signed out, sleep and wake.
4. Release: database, functions, web, extension; then raise the minimum version.
5. Official eBay API as a separate project.

## Done means

- 100 begin calls at the same moment give exactly one run.
- A run whose lease was taken saves nothing after that.
- A worker stopped mid-run can sync again at once in the same browser.
- Every failure ends in a message that says what to do.
- The control adds no requests to eBay while closed and no visible layout shift.

## Not in this work

Changing orders on eBay, sending tracking numbers, other eBay countries (the report is read in
English from `www.ebay.com` only).

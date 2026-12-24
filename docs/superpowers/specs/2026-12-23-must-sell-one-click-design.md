# Must Sell: one-click listing

**Status: approved by the owner on 23 December 2026. Build it.**

The owner approved the direction on 23 December 2026: reuse the Bulk Lister queue, keep prices fresh
from the owner's own computer, save drafts first and publish live later. This document fills in the
details.

## 1. What we are building

The owner pastes supplier links in admin. SellerSuit reads each product and shows it on every
seller's Must Sell page, with a photo, the seller's own eBay price and the possible profit. The
seller clicks **List it** once. The product is read again, priced and saved to their eBay account.

**Why:** sellers should get a "click and it's done" service, with no product research, copying or
price calculation.

### Decided by the owner
- In admin, the owner supplies only links.
- The photo comes first, and one click lists a product.
- Cards show supplier price, stock and possible profit, and follow supplier changes.
- Listing goes through the Bulk Lister queue (approach B below).
- Price updates start with the owner's own computer, not a paid service.
- Drafts first. Live publishing follows after its own test.
- Listing never uses eBay's official API (`CLAUDE.md`).

### Not in this release
- Publishing live (section 9).
- Changing prices or stock on eBay **after** a product is listed. Must Sell stays up to date, but a
  listing the seller already made does not change by itself.
- Suppliers other than Amazon.com, Walmart.com and AliExpress. Prices are in US dollars.
- A limit on how many sellers can list the same product.

### What would make this a failure
- A listing made from an old price, or for a product that is out of stock.
- An invented price, stock number or profit.
- The same product listed twice for one seller.
- One click starting products the seller did not ask for.
- "Listed" shown for something that is only a draft.

## 2. What exists today

Checked in the code and the live database on 23 December 2026.

| Finding | What it means here |
|---|---|
| "Add to eBay" on Must Sell saves the product under `pending_ebay_listing`. Nothing reads it. | The button has to be replaced. |
| No product is marked Must Sell. | Nothing to move; the page can change freely. |
| Admin has no field for a supplier link. | A new admin page is needed. |
| `amazon-inventory-sync` returns random prices and stock. | Never use it here. |
| The Bulk Lister already reads, checks, prices and saves a product from its link, one at a time, and guards against duplicates. | Reuse all of it. |
| Its new worker has not finished a single product on a live eBay account. | It must pass its live test first. |
| The Starter and Pro plans include both Must Sell and the Bulk Lister. Trial has only the Bulk Lister. | No plan change is needed. |

## 3. Approaches

### Listing a product
| | Good | Bad |
|---|---|---|
| A. Open a new tab for each click | Easy to picture | Many tabs after many clicks; no protection if one closes halfway |
| **B. Send the click to the Bulk Lister queue (chosen)** | The seller stays on the page and keeps clicking; duplicate protection and crash recovery exist already | Chrome must stay open |
| C. List from saved product data | Fastest | Can list at an old price or out of stock |

### Keeping prices fresh
| | Good | Bad |
|---|---|---|
| **1. The owner's computer reads the pages (chosen)** | No extra cost; uses the readers we have; works for all three suppliers | That computer and Chrome must be on |
| 2. Paid data service | Works day and night | Monthly cost; the one we looked at, Keepa, covers Amazon only |
| 3. Our server reads the pages | No computer needed | Suppliers block servers; we never work around a CAPTCHA |

With every approach, the product is read again when a seller clicks. The price on the card is a
guide; the fresh price is the one used.

## 4. The seller's page

```
Must Sell                                     Extension connected
[ Search ]  [ All suppliers v ]  [ Highest profit v ]

+---------------------------+
|        (photo)            |
|  Amazon        In stock   |
|  Product name, two lines  |
|                           |
|  Cost        eBay price   |
|  $18.40      $29.99       |
|  Your profit  $7.21       |
|  Checked 2 hours ago      |
|  [        List it       ] |
+---------------------------+
```
The numbers are only an example.

**On every card:** photo, name, supplier, stock, supplier price, the seller's eBay price, the
seller's profit, when it was checked, and one button. Nothing important needs a hover or a second
click. The photo opens the supplier page.

**Shown when we have it:** rating and number of reviews, number of variations, "Price dropped" or
"Price went up" for 7 days after a change, and "12 SellerSuit sellers listed this" from five
sellers up. That last line is an honest warning about competition. Today's rank medals, "HOT"
labels and estimated revenue are removed, because no real sales data stands behind them.

**eBay price and profit** use the seller's own Supplier Pricing rules and the existing formula in
`pricing-core.js`. A seller without rules gets the same defaults the extension uses. Products with
variations show a range, such as "$24.99 to $39.99". If the supplier price is unknown, the product
is not shown.

The formula counts unknown supplier shipping as zero. When the page does not state the shipping cost,
the card says "Supplier shipping not included", so the profit does not look higher than it is. If the
seller switched off pricing for a supplier, the card says so and links to Supplier Pricing.

**Stock** says only what the supplier's page says:

| Supplier | What we can show |
|---|---|
| AliExpress | The number, when the page gives one |
| Amazon | "In stock", or "Only 3 left" when Amazon writes that |
| Walmart | "In stock" or "Out of stock" |

Out-of-stock products go last, in grey, with the button off. They come back by themselves.

### The button
| State | Button | Small text below it |
|---|---|---|
| Ready | **List it** | |
| Waiting its turn | Waiting | "2 products before this one" |
| Being read or saved | Listing... | The current step |
| Draft saved | **Open draft** | "Saved on eBay. Publish it there." |
| Already in the seller's listings | In your listings | "Draft" or "Live" |
| Failed or skipped | **Try again** | The reason, in plain words |
| Unclear result | **Check on eBay** | Asks "It's there" or "It's not there" |

The seller can click several products in a row, or tick several and press **List selected**.

If everything stops, for example because the seller is signed out of eBay or the supplier shows a
CAPTCHA, one message at the top says what to do, with one button to continue. These texts already
exist in the Bulk Lister.

**The first click only:** eBay's dropshipping rule is shown once and the seller agrees. This is the
same notice and record as in the Bulk Lister, so nobody sees it twice.

**No extension, an old one, or a phone:** products are visible, and the button says "Get the
extension", "Update the extension" or "Open on your computer". Nothing is added to the queue.

## 5. What happens after "List it"

```
Click -> waiting -> supplier page read again -> checks -> priced -> draft saved on eBay
```

1. The page sends only the product's ID. The server looks up the link, so a page cannot send
   another one.
2. The product goes to the front of the seller's queue, in the order of the clicks.
3. The Bulk Lister does the rest, unchanged: its own window, all its checks (in stock, US dollars,
   price above cost, protected brand, duplicate, plan limit), and the "before draft" rule that
   prevents a second draft.

**One click never starts other products.** A seller may have old links waiting in the Bulk Lister.
A run started from Must Sell hands out Must Sell products only; the others stay waiting. If a full
run is already going, the product simply joins at the front.

**If the price changed since the card was shown,** the seller's rules are applied to the new price
and the card shows the price that was used. If the product is out of stock by then, nothing is listed.

## 6. The admin page

New page **Must Sell** in the eBay group.

1. **Paste links**, any number at once. Each link is checked at once: added, already there, or
   refused with the reason. The Bulk Lister's link reader is used.
2. The owner's extension reads each product. When it is good, **it appears for sellers by itself**.
3. The list shows photo, name, supplier, price, stock, last check, how many sellers listed it, and
   one status:

| Status | Meaning | Sellers see it |
|---|---|---|
| Reading | Not read yet | No |
| Showing | Everything is fine | Yes |
| Out of stock | Comes back by itself | Yes, in grey |
| Needs you | Protected brand, not US dollars, not new, page gone, or not readable three times in a row | No |
| Hidden | Hidden by the owner | No |

Actions: Hide or Show, Check now, Move to top, Remove, and Open link. Removing a product does not
touch listings that sellers already made.

At the top: **"This computer checks prices: On / Off"**, when it last worked, and a clear warning
if nothing has been checked for a day.

## 7. Keeping price and stock fresh

- Each product is checked every 12 hours. The owner can choose 6, 12 or 24.
- One page at a time, with a pause of at least 20 seconds between pages, in the SellerSuit window.
- Listing always goes first. If the owner is listing products, checking waits.
- One computer at a time. The server decides which, as it does for the Bulk Lister.
- **CAPTCHA:** checking stops and admin says so. The owner solves it and presses Continue. We never
  avoid or solve one automatically.
- **Suspicious change:** if a price moves by more than half, the page is read a second time. The new
  price is saved only if both readings agree. Otherwise the product goes to "Needs you".
- **A failed reading never changes the saved price or stock.** The card keeps its real "Checked"
  time.
- Not checked for 7 days: hidden from sellers until it is read again.

A seller's extension never updates the shared price. A changed or faulty one could then show a wrong
price to everybody.

## 8. For the builder

**Database** (additions only)
- New table `must_sell_products`: supplier, supplier item ID (unique together), URL, title, photos,
  currency, price and price range, shipping cost, stock state, stock number (empty when unknown),
  rating, reviews, variation count, previous price and change time, status, reason, hidden,
  position, last and next check, failed checks in a row.
- A new table, not `profitable_products`: that one holds goods SellerSuit sells itself, with
  hand-typed prices. Its "Must-sell" switch in admin is renamed "Our pick", which is what sellers
  already see there.
- One settings row: hours between checks, on or off, pause reason, and which computer holds the
  lease.
- Both are closed to sellers and can be read and changed by admins only.
- `bulk_job_items`: `must_sell` is added as a `source`, with a link to the Must Sell product.
- `bulk_queues`: a `scope`, `all` or `must_sell`. `bulk_claim` puts Must Sell items first and, in a
  `must_sell` run, hands out only those, including its test for "nothing left". `bulk_start` sets
  `all`.
- New `must_sell_list(ids, accept_rules)`: checks both features (`top_selling_products` and
  `bulk_lister`), that each product is visible and in stock, and that the rules were accepted. It adds
  the items and starts the run in one step. A full run that is already going stays `all`.

**Edge functions**
- `must-sell`, for the seller's page: visible products with this seller's price, profit and listing
  state, and the seller count. Prices are worked out on the server with `_shared/pricing-core.js`
  and `defaultRuleForSupplier`, in one request for the whole page.
- `must-sell-check`, for the extension: claim a product, save a reading, report a problem. Every call
  checks that the user is an admin. The server applies the rules in section 7, not the extension.
  It also runs the protected-brand check.

**Extension**
- Move page reading out of `listing-runner.js` into a shared file, used by listing and checking. Do
  not write a second reader.
- Return "Only N left" from Amazon as a number. Today only the text is recognised. The quantity
  picker is a guess and must not be shown as stock.
- Return whether an AliExpress number came from the page; today a missing number becomes 1. Walmart
  uses 1 for "in stock". Neither may be shown as a count.
- The checker runs from a Chrome alarm, only when it is switched on and an admin is signed in.
- `bridge.js` must accept the admin site for the on/off and status messages only.
- **Sellers need no new extension version** beyond the one with the Bulk Lister, because Must Sell
  items look the same to its worker. Only the owner's computer needs the new checker, and it can be
  loaded there without waiting for the Chrome Web Store.

**Web app**
- Rebuild `MustSellItems.tsx`. Reuse `useBulkLister`, the pause texts and the rules dialog.
- Remove `pending_ebay_listing`. In the Bulk Lister, mark these items "Must Sell".

**Left to the builder:** file layout, components, polling, and how items are locked.

## 9. Order of work

| Step | Result | Depends on |
|---|---|---|
| 1. Bulk Lister live test in Draft mode | We know the engine works and how long one product takes | The owner's eBay account |
| 2. Admin page and product checker | Paste a link, and the product fills itself in | |
| 3. New Must Sell page with one-click drafts | Sellers can use it | 1 and 2 |
| 4. Publish live | One click goes fully live | 3, and the 20-listing test in the Bulk Lister design, section 6 |

Step 2 can be built while step 1 is being tested. For step 4, a product whose eBay price moved more
than 10% from the card stays a draft with the reason, so nobody is surprised by a live price.

## 10. Risks the owner should know

- **eBay's rule.** eBay prohibits listing an item and then buying it from another retailer or
  marketplace that ships directly to the customer. Accounts can be restricted or suspended. With
  Must Sell, SellerSuit itself picks the products, so this matters more than in the Bulk Lister. The
  notice in section 4 informs sellers; it does not remove the risk. Ask the lawyer about this
  together with the Bulk Lister question.
- **Everyone sells the same thing.** Fresh links every week keep sellers from undercutting each other.
- **Supplier terms.** Suppliers may not allow automatic page reading. The slow pace limits the load
  on their pages; it does not give permission.
- **Photos and text** come from the supplier's page and may be protected. This is the same as in the
  Bulk Lister today.

## 11. How we will know it works

**Automated tests**
- A seller cannot read or change the product table, or list a hidden or out-of-stock product.
- A non-admin cannot save a reading.
- A Must Sell run leaves other waiting links alone; a full run takes Must Sell items first.
- Two fast clicks on one product give one item.
- The price on the card equals the extension's price for the same supplier price and rules.
- A failed reading keeps the old price; a price that moves by more than half needs two equal readings.
- An unknown stock number is never shown as a number.

**Live test, on the owner's accounts**
1. Paste 20 links from three suppliers, including five bad ones. Each gets the right status.
2. Compare every price and stock text with the supplier's page.
3. List 10 products with one click each. Expect ten correct drafts and no duplicates.
4. Sign out of eBay halfway, sign in, and continue.
5. Leave checking on for two days and compare the prices again.

**Pass means:** no wrong price, no duplicate, no invented number, no false "Listed".

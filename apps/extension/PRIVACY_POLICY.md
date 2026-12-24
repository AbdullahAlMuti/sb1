# SellerSuit — Privacy Policy

_Last updated: 2026-12-23_

SellerSuit ("the extension", "we", "us") is a productivity tool that helps eBay
sellers create listings from supported supplier pages (Amazon, Walmart,
AliExpress) and manage their eBay orders. This policy explains exactly what data
the extension handles, why, where it goes, and how you control it.

**Single purpose:** streamline eBay listing creation and order management for the
signed-in user's own accounts. We do **not** sell user data, we do **not** serve
ads, and we do **not** use user data for any purpose unrelated to the features
you invoke.

---

## 1. Data we handle

### a) Account / authentication data
- **What:** your SellerSuit account email, user ID, plan, credit balance, and a
  Supabase session token (JWT).
- **Source:** copied from the SellerSuit web dashboard (`sellersuit.com`) after
  you log in there.
- **Where it goes:** stored locally in `chrome.storage.local` and sent only to
  the SellerSuit backend (`https://ojxzssooylmydystjvdo.supabase.co`) to verify
  your session and gate paid features.
- **Why:** to authenticate you and enforce your subscription/credits.

### b) Product data you choose to import
- **What:** product title, description, images, price, and attributes from a
  supplier product page, in these cases:
  - **You import or list the product page you are viewing.**
  - **You use Bulk Lister.** You add product links and press the save button.
    The extension then opens those product pages one by one in its own Chrome
    window, reads them, and saves each product as a draft in your eBay account.
    It opens only links you added, and you can pause it at any time.
- **Where it goes:** the SellerSuit backend (to build the eBay listing) and,
  when you complete a listing, to **eBay** via your own eBay session.
  The links you add to Bulk Lister, and the result of each one, are saved in
  your SellerSuit account.
- **Why:** to create the eBay listing you requested. We do not collect your
  general browsing history.

### c) eBay order data
- **What:** your eBay orders, including **buyer name, shipping address, item,
  and order/transaction details** shown in your eBay Seller Hub.
- **Source:** read from eBay using **your own** logged-in eBay session, in these
  cases:
  - **You press sync.** Your recent orders are read, including buyer names,
    usernames and shipping addresses.
  - **Automatic sync runs.** This is off until you save a schedule. After that,
    the same order data is read on the schedule you saved, while Chrome is open.
    You can turn it off at any time.
  - **You open an eBay order page, after you agreed to this.** The SellerSuit
    button on that page asks you first. If you agree, the number, dates, item
    image, SKU, quantity, amounts, earnings and transaction ID of each order you
    open are saved. The buyer's name and address are not read from that page.
    Until you agree, nothing is read or saved. You can stop it in the same place.
- **Where it goes:** the SellerSuit backend, so your dashboard can display and
  manage your orders.
- **Why:** to give you an order dashboard. This is **buyer personal information**
  and is processed solely to fulfill and track your sales. It is never sold or
  shared for advertising.

### d) Local diagnostics
- **What:** local usage counters and debug logs.
- **Where it goes:** they stay in `chrome.storage.local` on your device and are
  **not transmitted** anywhere. You can clear them at any time.

---

## 2. Where data is sent (complete list of external endpoints)

| Endpoint | Purpose |
|---|---|
| `https://ojxzssooylmydystjvdo.supabase.co` | SellerSuit backend: auth, listing creation, order sync, AI generation |
| `https://sellersuit.com` | SellerSuit web app / auth bridge |
| `https://www.ebay.com` (and locale variants) | Creating listings and reading your orders via your own eBay session |
| Amazon / Walmart / AliExpress domains | Reading the product pages you choose to import or add to Bulk Lister |
| `https://fonts.googleapis.com` and `https://fonts.gstatic.com` (Google Fonts) | Loading the font for the upload progress window on eBay. No account, product or order data is sent |

No other network destinations are contacted. There are no third-party analytics,
advertising, or tracking SDKs.

---

## 3. Data sharing

We do **not** sell your data and do **not** share it with third parties for their
own purposes. Data is transmitted only to (a) SellerSuit's own backend and
(b) eBay and supplier sites you are acting on.

---

## 4. Retention

- **Local data** (tokens, caches, logs) persists in `chrome.storage.local` until
  you log out, clear it, or uninstall the extension. Logging out and uninstalling
  removes local tokens and caches.
- **Server data** (your account, listings, synced orders) is retained by the
  SellerSuit backend for as long as your account is active. You may request
  deletion by contacting support (see below).

---

## 5. Your controls

- Log out from the dashboard to clear the extension's stored token.
- Stop saving orders you open: open an eBay order, click the SellerSuit button,
  then **Stop saving**.
- Uninstall the extension to remove all local data.
- Request account/data deletion via support.

---

## 6. Security

- Session tokens are stored in `chrome.storage.local` and are verified
  server-side before any privileged action.
- The extension executes **no remote code** and contains no `eval()` /
  `new Function()` dynamic execution.
- URLs opened by the extension are restricted to `https:` and an allowlist of
  first-party and supported marketplace domains.
- Rich HTML previews built from scraped data are sanitized before rendering.

---

## 7. Contact

Questions or data-deletion requests: **support@sellersuit.com**
(Homepage: https://sellersuit.com)

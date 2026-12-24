# Chrome Web Store: text to copy

Everything for the store form, in the order of the form's tabs. Copy each grey box.
Checked against the code of version 1.6.0 on 23 December 2026. If the extension changes what it
reads, sends or asks permission for, change this file, `PRIVACY_POLICY.md` and the website's
privacy page together. Google compares them.

Google's rules used here: [listing](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements),
[disclosure](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements),
[limited use](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

---

## 1. Store listing tab

**Title and summary** come from the manifest. You cannot type them in the form. The summary may
have at most 132 characters, and `npm run verify:prod` checks that. It says:

> Create eBay listings from Amazon, Walmart and AliExpress product pages, and see your eBay orders in one dashboard.

**Description**

```text
SellerSuit helps online sellers turn supplier product pages into eBay listings and keep track of their orders.

IMPORT A PRODUCT
Open a product page on Amazon, Walmart or AliExpress and click the SellerSuit icon. The side panel reads the title, photos, price and options. Import one item, or all of its variations.

EDIT BEFORE YOU LIST
Change the title, price and quantity. Crop, brighten or add text to photos in the built-in image editor. You can also let AI write a title or description, which uses credits from your plan.

KNOW YOUR PRICE
Your own pricing rules add fees, shipping and profit, so you see the selling price before you list.

SAVE DRAFTS IN BULK
Paste product links or upload a CSV file in your dashboard. Bulk Lister opens the links one by one in a separate Chrome window and saves each product as a draft. Drafts stay private until you check and publish them. Works with Amazon.com, Walmart.com and AliExpress.

SEE YOUR ORDERS
Press sync to bring your recent orders into your dashboard, including buyer names, usernames and shipping addresses. You can also save a schedule. Automatic sync is off until you do. You can also let SellerSuit save the amounts and earnings of orders you open on eBay. It asks you first.

YOUR ACCOUNT STAYS YOURS
SellerSuit works in your own browser, where you are already signed in. We never ask for or store your marketplace password. We do not sell your data or use it for ads.

WHAT YOU NEED
- A SellerSuit account with a plan. A 7-day trial costs $1, paid once.
- A seller account on eBay.com (United States).
- Chrome open while SellerSuit is working.

You are responsible for following the rules of each marketplace. SellerSuit is an independent tool. It is not made, approved or sponsored by eBay, Amazon, Walmart or AliExpress.

Help: support@sellersuit.com
```

| Field | Answer |
|---|---|
| Category | Workflow & Planning |
| Language | English |
| Homepage URL | `https://sellersuit.com` |
| Support URL | `https://sellersuit.com/contact` |
| Mature content | No |

**Pictures**

| Picture | Size | Needed |
|---|---|---|
| Icon | 128 x 128 PNG | Yes. Use `icons/icon128.png` |
| Screenshots | 1280 x 800 | Yes, 1 to 5 |
| Small tile | 440 x 280 | Optional, but good to have |
| Large tile | 1400 x 560 | Optional |

Take these five screenshots, in this order: side panel on a product page, editing the title and
price, image editor, Bulk Lister with drafts saved, orders in the dashboard. Hide buyer names and
addresses. Do not show features that are switched off, such as automatic ordering.

---

## 2. Privacy tab

**Single purpose**

```text
SellerSuit helps eBay sellers create listings from supplier product pages they choose, and manage the orders from those listings.
```

**Permission reasons**

`storage`

```text
Keeps the seller signed in to SellerSuit and saves the product being edited, their settings, their pricing rules and unfinished work on their own computer.
```

`unlimitedStorage`

```text
Product photos and edited images are saved on the seller's computer while a listing is prepared. A product with many variations can have dozens of photos, which is more than the normal storage limit.
```

`scripting`

```text
Used for one task: order sync. When the seller presses sync, or a schedule they saved is due, the extension runs a function from its own package on the eBay Seller Hub page to download the seller's own orders report. No code is loaded from the internet.
```

`tabs`

```text
Opens the eBay listing page for a product the seller chose, opens the product links the seller added to Bulk Lister one by one, and checks when each page has loaded so the next step can start. It also finds the open SellerSuit dashboard tab. It is not used to record browsing history.
```

`alarms`

```text
Starts order sync at the times the seller saved, refreshes their pricing rules and settings, and continues a Bulk Lister run the seller started.
```

`sidePanel`

```text
Shows the SellerSuit panel next to a product page, where the seller imports and edits the product.
```

Host permissions

```text
Each site is needed for a feature the seller uses. Amazon, Walmart and AliExpress, with their image servers: read the title, photos, price and options of products the seller chooses. eBay: create the listing, upload its photos and sync the seller's own orders, using the seller's own sign-in. sellersuit.com: connect the extension to the seller's dashboard. Our Supabase address: our own server, which checks the account and saves listings and orders. The extension does not ask for access to all websites.
```

**Do you use remote code?** No.

**What user data do you collect?**

| Box | Tick it? | Why |
|---|---|---|
| Personally identifiable information | **Yes** | Account email. Buyer names, usernames and shipping addresses in order sync |
| Health information | No | |
| Financial and payment information | **Yes** | Order totals, fees and earnings. No card numbers |
| Authentication information | **Yes** | The SellerSuit sign-in token. Never the eBay password |
| Personal communications | No | |
| Location | See note | The extension never asks where the user is |
| Web history | No | It reads only products the seller chooses and their own eBay pages |
| User activity | **Yes** | Simple usage counts and logs, kept on the user's computer |
| Website content | **Yes** | Product text, prices and photos |

Note on **Location**: read the example next to the box. If it lists "IP address", tick it. Our
server uses the IP address to stop abuse, and the privacy page says so.

**Promises:** tick all three. They are true: we do not sell the data, we do not use it for anything
outside the single purpose, and we do not use it for credit or lending decisions.

**Privacy policy URL**

```text
https://sellersuit.com/privacy
```

---

## 3. Test instructions tab

Make a normal customer account for the reviewer, with an active plan. Do not give an admin account.
Type its email and password only in Google's form, never in this file.

```text
SellerSuit needs an account. Please use the login above. It has an active plan, so no payment is needed.

1. Install the extension and open https://app.sellersuit.com/auth. Sign in with the login above. The extension connects by itself.
2. Open any product page on https://www.amazon.com and click the SellerSuit icon. The side panel opens and loads the product.
3. Change the title, open the image editor, and look at the calculated price.
4. In the dashboard, open Bulk Lister. Paste an Amazon.com product link and press "Check links".

Saving a draft and syncing orders happen in the user's own eBay seller account, so those two steps need an eBay.com seller login. Without one, the extension shows a message asking the user to sign in to eBay. We never ask for the eBay password.

Questions: support@sellersuit.com
```

---

## 4. Before you press Submit

- [ ] The one-product test on real eBay worked.
- [ ] The new website is live, and `https://sellersuit.com/privacy` shows December 23, 2026.
- [ ] Bulk Lister is **not paused**. The pause also stops the reviewer, and the description promises it.
- [ ] You signed in with the reviewer account and did steps 1 to 4 yourself.
- [ ] `npm run prepare:prod` and `npm run verify:prod` pass, and the zip is from that build.
- [ ] You chose to publish by hand after approval, so you pick the moment.

Google says most reviews take a few days, but some take a few weeks. New developers, new extensions
and the `tabs` permission can make it slower
([review process](https://developer.chrome.com/docs/webstore/review-process)).

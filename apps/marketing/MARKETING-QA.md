# SellerSuit marketing checklist

## What visitors should be able to do

- [ ] On /, identify the selling platform, the import sources, the price and the trial length without opening a menu.
- [ ] On /ebay, switch between Overview, Listings and Orders. The numbers are examples.
- [ ] On /shopify and /bundle, see the preview status before the call to action. Inspect the recipient, subject and body of the email draft without sending it.
- [ ] Follow Pricing from each landing page. Confirm the same platform is selected and that only eBay offers a purchase path.
- [ ] Compare eBay monthly and yearly totals. The trial stays a one-time payment. For annual purchases, select Yearly in the app after signup.
- [ ] Reach login, pricing, calculator, documentation, support and policy pages on mobile and desktop.
- [ ] Check keyboard focus, menu dismissal, reduced motion, text wrapping, fallback fonts and color contrast.
- [ ] Confirm the deployed offer, limits and billing intervals match the plan catalog before a production release.

## Local checks

Start the marketing server with `npm run dev:marketing`. In another terminal at the repository root run

```sh
node apps/marketing/scripts/landing.selftest.mjs
node apps/marketing/scripts/prerender-blog.selftest.mjs
npm run typecheck
npm run qa:local
```

The landing test needs Playwright Chromium. It blocks off-site traffic, checks the platform and pricing paths at six widths, inspects email links, and checks the three accent colors against white. It never submits payment or email.

## Measuring clarity

Use the existing marketing analytics provider when configured. Compare `landing_viewed`, `platform_selected`, `preview_selected`, `pricing_viewed` and the existing plan CTA events by platform. Count `interest_email_opened` as a click only. Confirm launch interest from messages actually received. Do not log addresses or email bodies.

Before claiming conversion improvements, ask new sellers to describe the offer after five seconds, find the right plan and explain what they would pay. Record incorrect selections and task completion separately for each platform and device. Use confirmed billing events for paid conversion.

## Public marketing comparison

Reference pages: [ZIK home](https://www.zikanalytics.com/), [eBay](https://www.zikanalytics.com/ebay), [Shopify](https://www.zikanalytics.com/shopify) and [pricing](https://www.zikanalytics.com/pricing). This comparison covers public visitor journeys only.

| ZIK visitor task | SellerSuit before | SellerSuit now and how to verify |
| --- | --- | --- |
| Find a solution by experience and platform | Platform pages and feature menu | Choose a seller type in /#seller-guide and follow its suggested next step. Only eBay has checkout. |
| Watch a guided walkthrough | Manually selected feature previews | Play, pause and replay the product tour. Manual selection should remain available. |
| Inspect market data and advertising | Searchable example catalog | Switch units to gross sales in /#reports, open a category and switch to Ad examples. Figures are illustrative. |
| Compare plans against usage | Billing interval and plan cards | On /pricing, try 501 listings, expand the limits table and switch billing intervals. |
| Try tools before buying | Single-product tools | On /tools, compare multiple margins, check ad returns and export a planning date. |
| Learn, then take action | Guides and FAQs | Navigate four lessons at /#academy and open the linked exercises. The closing action follows platform availability. |
| Choose a language and follow updates | Standard footer links | Change the quick guide language at /#updates. Check the RSS link and review an email draft without sending. |

The quick guide is translated, not the entire site. Email requests require a mail client and manual follow-up. Live market feeds, customer endorsements, promotional deadlines and automatic newsletter enrollment require independently verified data or services.

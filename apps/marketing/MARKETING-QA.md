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

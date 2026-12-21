# eBay Orders page redesign

## Prompt / brief
Redesign `/dashboard/ebay/orders` so it reads as a mature commerce back office
(Shopify Orders, eBay Seller Hub, Stripe Payments), good enough to film for
marketing. Every number must come from the seller's own `ebay_orders` rows.

## Rules
- No invented data: no sample rows, no estimated figures, no fake trends.
  A figure that is only partly known says so.
- Colour is a signal, not decoration: ink + hairlines, one chart colour, status dots.
- Numbers are tabular and right-aligned. The item (photo + title) leads each row.
- One metrics strip that drives one chart. No pie chart, no icon tiles, no gradients.
- Status tabs show only statuses that exist in the data (eBay sends `paid`).
- Works at 375 / 768 / 1280+; phones get a list, not a sideways table.

## Approaches considered
1. Restyle the existing cards: cheapest, but keeps the all-red pie and zero counts.
2. **Rebuild the view, keep the data/realtime/delete/export logic (chosen).**
3. New backend summary endpoint: cleaner long term, needs a production deploy.

## Behaviour fixes included
- Opens on the latest month that has orders instead of an empty current month.
- Search is debounced; late responses can't overwrite newer ones.
- Load failure shows an inline error with Retry; transient failures retry once.
- Custom date range has a calendar.
- "Hide buyer details" masks names, contacts and addresses for recordings.

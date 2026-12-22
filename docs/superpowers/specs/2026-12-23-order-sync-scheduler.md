# eBay order sync: one engine, on the seller's schedule

## Prompt / brief
Orders move from eBay to the dashboard on a schedule the seller sets in the dashboard
(every N hours, or at chosen times). Opening the dashboard or eBay never starts a sync.
No two syncs overlap, on one computer or several. Every run ends in a clear result.
It must be fit for a public Chrome Web Store release.

## What was wrong
- Opening the dashboard, signing in, starting Chrome, installing and opening eBay Orders all
  started a sync. The five-minute guard never applied (no caller used that source name).
- The dashboard's frequency never reached the extension; it always ran every 15 minutes.
- The "running" flag was checked and set in two steps, and stayed set if the worker died.
- The report token was read from any open eBay tab, so eBay often answered 403.
- Failed batches, "already running" and "turned off" were all shown as success.
- The worker could be stopped while waiting on eBay, because nothing kept it active.

## Design
- `background/order-sync-core.js`: pure rules (due, next run, retries, messages).
- `background/order-sync.js`: the only code that starts a sync. One in-memory run per worker;
  a second request joins it. The lock dies with the worker, so it cannot stick.
- `order-sync` edge function: `settings`, `begin`, `finish`. `begin` takes a five-minute lease
  in one SQL statement, so two computers cannot sync the same account together, and a second
  computer skips a slot the first already covered.
- One alarm, set for the next exact run and recreated only if missing.
- Automatic sync is off until the seller saves a schedule. That is the consent step.
- Report token is fetched fresh from Seller Hub. If the open tab fails, one retry in a
  temporary background tab, which is always closed (kept open only when a seller who
  pressed Sync Now has to sign in to eBay).
- Temporary failures retry after 15 and 60 minutes, then wait for the next run.
- Orders go up in batches of 200; the server writes only rows that changed.

## Rules
- Times are the computer's own time, so clock changes are handled by the calendar.
- Orders are only ever saved to the account that started the run.
- Buyer data never goes into logs.

## Release order
1. Migrations `20261222090000`, then `20261223090000`.
2. Functions `order-sync`, `sync-ebay-orders`, `ebay-orders`.
3. Web app, then the extension.

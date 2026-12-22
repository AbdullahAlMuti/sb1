# Shopify-style period picker

**Why:** the picker listed twelve month names beside the presets and hid the calendar behind "Custom range…", so it was unclear what a period covered.

**Design:** presets on the left; start/end date fields and a two-month calendar on the right; Cancel / Apply below. Choosing a preset shows its dates; nothing changes on the page until Apply. Future dates are off. On phones: a preset dropdown and one month.

**Rules:** "Last N days" includes today (as in Shopify Analytics), so 90 days is 90, not 91. First click starts a range, second ends it. Typed dates accept `Dec 1, 2026`, `2026-12-01`, `12/1/2026`.

**Approaches:** restyling the old list (keeps the confusion); a separate Orders-only picker (three pages would drift apart); replacing the shared `PeriodPicker` (chosen: Orders, Overview and Listings all get it).

**Not changing:** the period each page opens on, comparisons, the server.

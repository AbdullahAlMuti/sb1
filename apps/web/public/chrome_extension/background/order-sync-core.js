// order-sync-core.js — pure rules for the eBay order sync: when it is due, when to
// retry, and what a failure means. No chrome.* calls, so it is fully testable.
(function (root) {
  'use strict';

  const HOUR = 3_600_000;
  const MINUTE = 60_000;
  const EVERY_HOURS = [1, 2, 3, 4, 6, 8, 12, 24];
  const DEFAULT_HOURS = 6;
  const RETRY_DELAYS = [15 * MINUTE, 60 * MINUTE];

  const MESSAGES = {
    ebay_signed_out: 'Sign in to eBay in this browser, then sync again.',
    ebay_refused: 'eBay refused the report. Open Seller Hub Orders once, then try again.',
    ebay_failed: 'eBay could not prepare the orders report. SellerSuit will try again.',
    ebay_timeout: 'eBay took too long to prepare the report. SellerSuit will try again.',
    tab_closed: 'The eBay tab was closed during the sync. SellerSuit will try again.',
    network: 'The connection dropped during the sync. SellerSuit will try again.',
    server: 'SellerSuit could not save some orders. It will try again.',
    signed_out: 'Sign in to SellerSuit again to sync orders.',
    not_allowed: 'Your plan does not include order sync.',
    account_changed: 'The SellerSuit account changed during the sync, so it was stopped.',
    busy: 'A sync is already running on another device.',
    stopped: 'The last sync was cut off before it finished. Press Sync now to run it again.',
    unknown: 'The sync did not finish. SellerSuit will try again.',
  };
  // Trying again soon cannot fix these; the seller has to act first.
  const NEEDS_SELLER = new Set(['ebay_signed_out', 'signed_out', 'not_allowed']);

  function fail(code, detail) {
    const err = new Error(detail || code);
    err.syncCode = code;
    return err;
  }

  function failureCode(err) {
    if (err?.syncCode) return err.syncCode;
    const m = String(err?.message || err || '');
    if (/frame .*removed|no tab with id|tab was closed|no result/i.test(m)) return 'tab_closed';
    if (/failed to fetch|networkerror|load failed|showing error page/i.test(m)) return 'network';
    return 'unknown';
  }

  function normalizeSchedule(row) {
    const times = [...new Set((Array.isArray(row?.sync_times) ? row.sync_times : [])
      .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)))].sort();
    const hours = Number(row?.sync_every_hours);
    return {
      // Off until the seller saves a schedule in the dashboard: that is their consent.
      enabled: row?.is_sync_enabled !== false && ['interval', 'times'].includes(row?.schedule_mode),
      mode: row?.schedule_mode === 'times' && times.length ? 'times' : 'interval',
      everyHours: EVERY_HOURS.includes(hours) ? hours : DEFAULT_HOURS,
      times,
      savedAt: Date.parse(row?.schedule_saved_at || '') || 0,
    };
  }

  // Slots around `now` in the computer's own time. Date handles clock changes.
  function slots(times, now) {
    const d = new Date(now);
    return [-1, 0, 1].flatMap((day) => times.map((t) => {
      const [h, m] = t.split(':').map(Number);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, h, m).getTime();
    }));
  }

  /** The moment the current run became due (0 = never synced), or null if it is not due. */
  function dueSince(schedule, lastSuccessAt, now) {
    if (!schedule.enabled) return null;
    if (schedule.mode === 'times') {
      // A time that had already passed when the seller saved it waits for tomorrow.
      const since = Math.max(lastSuccessAt || 0, schedule.savedAt);
      const latest = Math.max(...slots(schedule.times, now).filter((s) => s <= now));
      return latest > since ? latest : null;
    }
    if (!lastSuccessAt) return 0;
    const due = lastSuccessAt + schedule.everyHours * HOUR;
    return due <= now ? due : null;
  }

  function nextSlotAfter(schedule, now) {
    return schedule.mode === 'times'
      ? Math.min(...slots(schedule.times, now).filter((s) => s > now))
      : now + schedule.everyHours * HOUR;
  }

  function nextRunAt(schedule, lastSuccessAt, now) {
    if (!schedule.enabled) return null;
    if (dueSince(schedule, lastSuccessAt, now) !== null) return now;
    return schedule.mode === 'times'
      ? nextSlotAfter(schedule, now)
      : lastSuccessAt + schedule.everyHours * HOUR;
  }

  /** After a failed run: a couple of spaced retries, then the next normal slot. */
  function nextAttemptAt(schedule, { failures, code }, now) {
    if (!schedule.enabled) return null;
    const slot = nextSlotAfter(schedule, now);
    const delay = NEEDS_SELLER.has(code) ? undefined : RETRY_DELAYS[failures - 1];
    return delay === undefined ? slot : Math.min(slot, now + delay);
  }

  function batches(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  }

  root.SSOrderSyncCore = {
    EVERY_HOURS, CODES: Object.keys(MESSAGES), NEEDS_SELLER,
    fail, failureCode, messageFor: (code) => MESSAGES[code] || MESSAGES.unknown,
    normalizeSchedule, dueSince, nextRunAt, nextAttemptAt, batches,
  };
})(typeof window !== 'undefined' ? window : self);

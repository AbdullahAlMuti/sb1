// order-sync-core.test.js — when an order sync is due, and what each failure means.
// Run: node --test apps/extension/tests/order-sync-core.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const win = makeWindow();
loadInto(win, 'background/order-sync-core.js');
const C = win.SSOrderSyncCore;

const at = (h, m = 0, day = 10) => new Date(2026, 5, day, h, m).getTime();
const HOUR = 3_600_000;
const every = (hours) => C.normalizeSchedule({ is_sync_enabled: true, schedule_mode: 'interval', sync_every_hours: hours });
const times = (...t) => C.normalizeSchedule({ is_sync_enabled: true, schedule_mode: 'times', sync_times: t });

describe('schedule settings', () => {
  test('automatic sync is off until a schedule has been saved', () => {
    assert.equal(C.normalizeSchedule(null).enabled, false);
    assert.equal(C.normalizeSchedule({ is_sync_enabled: true }).enabled, false);
    assert.equal(every(6).enabled, true);
  });
  test('missing or bad values fall back to every 6 hours', () => {
    assert.equal(C.normalizeSchedule({ sync_every_hours: 0 }).everyHours, 6);
    assert.equal(C.normalizeSchedule({ schedule_mode: 'times', sync_times: ['25:00', 'x'] }).mode, 'interval');
  });
  test('times are de-duplicated and sorted', () => {
    assert.deepEqual(times('18:00', '09:00', '18:00').times, ['09:00', '18:00']);
  });
});

describe('interval mode', () => {
  test('is due only once the interval has passed', () => {
    assert.equal(C.dueSince(every(6), at(8), at(13, 59)), null);
    assert.equal(C.dueSince(every(6), at(8), at(14)), at(14));
    assert.equal(C.nextRunAt(every(6), at(8), at(9)), at(14));
  });
  test('a long sleep causes one catch-up, not several', () => {
    const now = at(9, 0, 12);
    assert.equal(C.dueSince(every(6), at(8), now) <= now, true);
    assert.equal(C.dueSince(every(6), now, now), null);
  });
  test('never synced is due now', () => assert.equal(C.dueSince(every(6), null, at(9)), 0));
});

describe('times mode', () => {
  const s = times('09:00', '18:00');
  test('is due after a chosen time and not before', () => {
    assert.equal(C.dueSince(s, at(18, 1, 9), at(8, 59)), null);
    assert.equal(C.dueSince(s, at(18, 1, 9), at(9)), at(9));
    assert.equal(C.dueSince(s, at(9, 1), at(10)), null);
  });
  test('next run rolls over to tomorrow', () => {
    assert.equal(C.nextRunAt(s, at(9, 1), at(10)), at(18));
    assert.equal(C.nextRunAt(s, at(18, 1), at(19)), at(9, 0, 11));
  });
  test('a time already past when it was saved waits for tomorrow', () => {
    const saved = C.normalizeSchedule({ schedule_mode: 'times', sync_times: ['09:00'], schedule_saved_at: new Date(at(10)).toISOString() });
    assert.equal(C.dueSince(saved, null, at(11)), null);
    assert.equal(C.nextRunAt(saved, null, at(11)), at(9, 0, 11));
    assert.equal(C.dueSince(saved, null, at(9, 0, 11)), at(9, 0, 11));
  });
  test('missed while the computer was off: due as soon as it is back', () => {
    assert.equal(C.dueSince(s, at(9, 1, 8), at(7, 0, 10)), at(18, 0, 9));
  });
});

test('turned off means never due and nothing scheduled', () => {
  const off = C.normalizeSchedule({ is_sync_enabled: false });
  assert.equal(C.dueSince(off, null, at(9)), null);
  assert.equal(C.nextRunAt(off, null, at(9)), null);
});

describe('retries', () => {
  const s = every(6);
  test('temporary failures back off, then wait for the next slot', () => {
    const now = at(14);
    const next = (failures, code = 'network') => C.nextAttemptAt(s, { lastSuccessAt: at(8), failures, code }, now);
    assert.equal(next(1), now + 15 * 60_000);
    assert.equal(next(2), now + 60 * 60_000);
    assert.equal(next(3), now + 6 * HOUR);
  });
  test('needing the seller to sign in is not retried in a loop', () => {
    const now = at(14);
    assert.equal(C.nextAttemptAt(s, { lastSuccessAt: at(8), failures: 1, code: 'ebay_signed_out' }, now), now + 6 * HOUR);
  });
});

describe('failure codes', () => {
  test('raw errors map to one code', () => {
    const code = (m) => C.failureCode(new Error(m));
    assert.equal(code('Failed to fetch'), 'network');
    assert.equal(code('Frame with ID 0 is showing error page'), 'network'); // offline
    assert.equal(code('Frame with ID 0 was removed.'), 'tab_closed');
    assert.equal(code('No tab with id: 12.'), 'tab_closed');
    assert.equal(code('something odd'), 'unknown');
    assert.equal(C.failureCode(C.fail('ebay_signed_out')), 'ebay_signed_out');
  });
  test('every code has a message a seller can act on', () => {
    for (const c of C.CODES) assert.ok(C.messageFor(c).length > 10, c);
  });
});

test('orders are split into batches', () => {
  assert.deepEqual(C.batches([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

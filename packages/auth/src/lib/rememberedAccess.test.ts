// Run with: node --test packages/auth/src/lib/rememberedAccess.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetAccess, recallAccess, rememberAccess } from './rememberedAccess.ts';

const NOW = Date.parse('2026-12-22T10:00:00Z');
const HOUR = 3_600_000;
const active = { access: 'active', subscriptionEnd: null as string | null };

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

test('an active answer comes back for the same user within a day', () => {
  const store = memory();
  rememberAccess('a', active, NOW, store);
  assert.deepEqual(recallAccess('a', NOW + 23 * HOUR, store), active);
  assert.equal(recallAccess('a', NOW + 24 * HOUR, store), null, 'a day old');
  assert.equal(recallAccess('a', NOW - HOUR, store), null, 'saved in the future');
  assert.equal(recallAccess('b', NOW, store), null, 'someone else');
});

test('every other answer is never kept and clears the old one', () => {
  for (const access of ['none', 'trial', 'trial_expired', 'past_due']) {
    const store = memory();
    rememberAccess('a', active, NOW, store);
    rememberAccess('a', { access, subscriptionEnd: null }, NOW, store);
    assert.equal(recallAccess('a', NOW, store), null, access);
    assert.equal(store.data.size, 0, access);
  }
});

test('an answer whose subscription has ended is not used', () => {
  const store = memory();
  rememberAccess('a', { ...active, subscriptionEnd: '2026-12-22T11:00:00Z' }, NOW, store);
  assert.ok(recallAccess('a', NOW, store));
  assert.equal(recallAccess('a', NOW + 2 * HOUR, store), null);
});

test('signing out, damaged data and blocked storage all mean "ask the server"', () => {
  const store = memory();
  rememberAccess('a', active, NOW, store);
  forgetAccess(store);
  assert.equal(recallAccess('a', NOW, store), null);
  for (const bad of ['{', 'null', '{}', '{"userId":"a","answer":{"access":"active"}}', '{"userId":"a","savedAt":"x","answer":{"access":"active"}}']) {
    assert.equal(recallAccess('a', NOW, { ...store, getItem: () => bad }), null, bad);
  }
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); }, removeItem() { throw new Error(); } };
  rememberAccess('a', active, NOW, blocked as never);
  forgetAccess(blocked as never);
  assert.equal(recallAccess('a', NOW, blocked as never), null);
});

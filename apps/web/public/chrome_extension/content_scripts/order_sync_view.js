// order_sync_view.js — what the order sync button on eBay says in each state.
// Pure rules, no page and no chrome.* calls, so every state can be tested.
(function (root) {
  'use strict';

  const MINUTE = 60_000;
  // These wait for the seller, so the button shows them until they are solved.
  const FIX = {
    ebay_signed_out: { text: 'Sign in to eBay', label: 'Sign in to eBay', open: 'ebay' },
    signed_out: { text: 'Sign in to SellerSuit', label: 'Open SellerSuit', open: 'app' },
  };
  // Shown only in the panel: either it is tried again by itself, or it can wait.
  const HELP = {
    ebay_refused: { line: 'eBay refused the orders report. Open your orders page once, then sync again.', label: 'Open eBay orders', open: 'ebay' },
    not_allowed: { line: 'Your plan does not include order sync.', label: 'See plans', open: 'plans' },
    busy: { line: 'Your orders are syncing on another computer.' },
    server: { line: 'Some orders could not be saved.' },
    network: { line: 'The connection dropped during the last sync.' },
    stopped: { line: 'The last sync was cut off before it finished.' },
    account_changed: { line: 'The SellerSuit account changed, so the sync was stopped.' },
  };

  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const orders = (n) => count(n, 'order', 'orders');

  function ago(at, now) {
    const min = Math.floor((now - at) / MINUTE);
    if (min < 1) return 'just now';
    if (min < 60) return `${count(min, 'minute', 'minutes')} ago`;
    if (min < 24 * 60) return `${count(Math.floor(min / 60), 'hour', 'hours')} ago`;
    return `${count(Math.floor(min / 1440), 'day', 'days')} ago`;
  }

  function when(at, now) {
    if (at <= now + MINUTE) return 'in a moment';
    const time = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const day = (t) => new Date(t).toDateString();
    if (day(at) === day(now)) return `today at ${time}`;
    if (day(at) === day(now + 24 * 60 * MINUTE)) return `tomorrow at ${time}`;
    return `${new Date(at).toLocaleDateString('en-US', { weekday: 'long' })} at ${time}`;
  }

  /** The few words shown for a moment when a sync ends, or null to stay quiet. */
  function ending(result) {
    if (!result) return null;
    if (result.status === 'synced') {
      if (result.added) return { look: 'done', text: `${result.added} new ${result.added === 1 ? 'order' : 'orders'}` };
      return result.manual ? { look: 'done', text: 'Orders are up to date' } : null;
    }
    if (!result.manual || FIX[result.code]) return null;
    return result.code === 'busy'
      ? { look: 'busy', text: 'Syncing on another computer' }
      : { look: 'alert', text: 'Sync did not finish' };
  }

  /**
   * state: what the engine stored (null when nobody is signed in to SellerSuit).
   * progress: the running sync, or null. flash: a short message on show, or null.
   * askOrder: an order is open and the seller has not said yet if it may be saved.
   */
  function view({ state, progress, flash, askOrder }, now) {
    const on = !!state?.schedule?.enabled;
    const base = { look: on ? 'idle' : 'off', text: '', lines: [], fix: null, canSync: true, syncing: false };

    if (progress) {
      const saving = progress.step === 'saving' && progress.total > 0;
      const text = saving ? `Syncing ${progress.done} of ${progress.total}` : 'Syncing orders';
      return {
        ...base, look: 'syncing', syncing: true, canSync: false,
        text: progress.manual ? text : '', // a scheduled sync only turns the icon
        lines: [saving ? `Saved ${progress.done} of ${orders(progress.total)}` : 'Getting your orders from eBay'],
      };
    }
    if (!state) {
      return {
        ...base, canSync: false, lines: ['Sign in to SellerSuit to sync your orders.'],
        fix: { label: FIX.signed_out.label, open: 'app' }, signedOut: true,
      };
    }

    const lines = [state.lastSuccessAt ? `Last synced ${ago(state.lastSuccessAt, now)}` : 'Orders have not been synced yet'];
    const need = FIX[state.lastCode];
    const help = HELP[state.lastCode];
    const result = state.lastResult;
    if (need) {
      lines.unshift(state.lastCode === 'signed_out'
        ? 'SellerSuit needs you to sign in again before it can sync.'
        : 'eBay needs you to sign in before orders can sync.');
    } else if (state.lastCode) {
      lines.unshift(help?.line || 'The last sync did not finish.');
    } else if (state.newOrders) {
      lines.push(`${state.newOrders} new ${state.newOrders === 1 ? 'order' : 'orders'} since you last looked`);
    } else if (result?.status === 'synced') {
      lines.push(result.updated ? `${orders(result.updated)} updated` : 'Everything is up to date');
    }

    if (!state.lastSuccessAt) {
      lines.push('Sync now saves your orders from the last 90 days to your SellerSuit account, including buyer names, usernames and shipping addresses.');
    }

    const out = { ...base, lines, next: on && state.nextAt ? `Next sync ${when(state.nextAt, now)}` : 'Orders sync only when you press Sync now' };
    if (need) return { ...out, look: 'alert', text: need.text, fix: { label: need.label, open: need.open } };
    if (help?.open) out.fix = { label: help.label, open: help.open };
    if (flash) return { ...out, look: flash.look, text: flash.text };
    return askOrder ? { ...out, look: 'idle', text: 'Save this order?' } : out;
  }

  /**
   * May an order the seller opens on eBay be saved? 'yes', 'no', 'ask', or null when
   * nobody is signed in to SellerSuit. The answer belongs to the account that gave it.
   */
  function orderChoice({ orderSync, orderPages }) {
    if (!orderSync?.userId) return null;
    if (orderPages?.userId !== orderSync.userId) return 'ask';
    return orderPages.on === true ? 'yes' : 'no';
  }

  /** Hidden for good, or until a moment that has not come yet. */
  const isHidden = (prefs, now) => !!prefs?.hidden || (prefs?.hideUntil || 0) > now;

  function tomorrow(now) {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  }

  /** The seller's choices when they differ from the saved schedule, else null. */
  function changedSchedule(draft, saved) {
    const times = [...new Set(draft.times.filter(Boolean))].sort();
    if (!draft.on) return saved?.enabled ? { mode: 'off' } : null;
    if (draft.mode === 'times') {
      if (!times.length) return null;
      const same = saved?.enabled && saved.mode === 'times' && saved.times.join() === times.join();
      return same ? null : { mode: 'times', times };
    }
    const same = saved?.enabled && saved.mode === 'interval' && saved.everyHours === draft.everyHours;
    return same ? null : { mode: 'interval', everyHours: draft.everyHours };
  }

  root.SSOrderSyncView = { view, ending, isHidden, tomorrow, changedSchedule, orderChoice, ago, when };
})(window);

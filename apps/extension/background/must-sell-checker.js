/**
 * Keeps the Must Sell list up to date. Runs only in the owner's browser, and only while
 * the owner has switched it on in the admin site.
 *
 * Once a minute it asks the server for one product, opens the supplier page in the
 * SellerSuit window, reads it (page-reader.js), closes it and sends what it says. The
 * server decides what is due, how fast, and what happens with the answer.
 *
 * Listing always goes first: nothing starts while the Bulk Lister works, and a check that
 * is going on is dropped. The server gives that product out again later.
 *
 * A CAPTCHA is reported and never avoided. The server then waits for the owner. The same when the
 * supplier shows this browser another country's shop or currency: every next page would show it too.
 */
(function (root) {
  'use strict';

  const Core = root.SSBulkCore;

  const KEY = 'mustSellChecker';         // { on, note }
  const WORKER_KEY = 'mustSellWorkerId'; // names this browser, not the person: it stays after sign-out
  const TAB_KEY = 'mustSellTab';         // the open supplier page; forgotten when Chrome closes, like the tab
  const CAPTCHA_KEY = 'mustSellCaptcha'; // { claimId, message }: what the owner must do first, not told to the server yet
  const ALARM = 'ss-must-sell-check';

  let running = null;
  let session = 0;               // goes up when it is switched off
  let turn = Promise.resolve();  // the server hears "on" and "off" in the order they were pressed
  const inTurn = (job) => (turn = turn.catch(() => {}).then(job));

  const load = async () => (await chrome.storage.local.get(KEY))[KEY] || { on: false, note: null };
  const save = (state) => chrome.storage.local.set({ [KEY]: state });

  let naming = null;
  const workerId = () => (naming ||= (async () => {
    const { [WORKER_KEY]: known } = await chrome.storage.local.get(WORKER_KEY);
    const id = known || crypto.randomUUID();
    if (!known) await chrome.storage.local.set({ [WORKER_KEY]: id });
    return id;
  })());

  // ── The server ────────────────────────────────────────────────────────────

  const refused = (code) => Object.assign(new Error(code), { code });

  /** A plain request, which never renews the sign-in. Throws without a connection or when it takes too long. */
  const request = (path, { token, signal = AbortSignal.timeout(10_000), ...more } = {}) => fetch(`${root.getUrls().SUPABASE_URL}${path}`, {
    ...more,
    signal,
    headers: { 'Content-Type': 'application/json', apikey: root.getApiKeys().SUPABASE_ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });

  /**
   * Our server also says 401 when the sign-in service has trouble. So ask that service: only its
   * clear no means "signed out". It does not know the extension's own kind of sign-in ("new");
   * AuthHelper throws that one away when it cannot be renewed.
   */
  async function isSignInRefused() {
    const { token, type } = await root.AuthHelper.getAuthToken();
    if (!token || type === 'new') return false;
    const { status } = await request('/auth/v1/user', { token });
    return status === 401 || status === 403;
  }

  /** Renews the SellerSuit sign-in when it has run out. */
  async function signIn() {
    if ((await root.AuthHelper.getAuthToken()).token) return;
    // It cannot be renewed without a connection or while the sign-in service is down, and that is not "signed out".
    const health = await request('/auth/v1/health');
    if (!health.ok) throw new Error(`sign-in service ${health.status}`);
    await root.SSOrderSync.ensureSignedIn().catch((err) => { throw err.syncCode === 'signed_out' ? refused('signed_out') : err; });
  }

  /** Throws { code } when the checker must stop. Any other error is temporary. */
  async function call(body, retried = false) {
    await signIn();
    const res = await root.AuthHelper.callEdgeFunction('must-sell-check', { ...body, workerId: await workerId() }, { timeout: 20_000 });
    if (!res.error) return res.data;
    if (res.status === 401 && !retried) return call(body, true);
    if (res.status === 401 && await isSignInRefused()) throw refused('signed_out');
    if (res.status === 403) throw refused('not_admin');
    throw new Error(`must-sell-check ${body.action} ${res.status}`);
  }

  // ── One check ─────────────────────────────────────────────────────────────

  /** Closes the page of a check that ended or was cut off. The window stays when the Bulk Lister works in it. */
  async function tidy() {
    const { [TAB_KEY]: tabId } = await chrome.storage.session.get(TAB_KEY);
    if (!tabId) return;
    const { closeTab, closeWindow } = root.SSBulkRunner.browser;
    await closeTab(tabId);
    await chrome.storage.session.remove(TAB_KEY);
    if (!(await root.SSBulkRunner.busy())) await closeWindow();
  }

  /** Makes the server wait for the owner. "captcha" is its only code for that. Kept until the server has it: before that no other page may open. */
  async function sendCaptcha() {
    const { [CAPTCHA_KEY]: captcha } = await chrome.storage.local.get(CAPTCHA_KEY);
    if (!captcha) return;
    await call({ action: 'problem', code: 'captcha', ...captcha });
    await chrome.storage.local.remove(CAPTCHA_KEY);
  }

  async function checkItem({ claimId, item }, mine) {
    const { openTab, closeTab } = root.SSBulkRunner.browser;
    const over = async () => mine !== session || root.SSBulkRunner.busy();
    if (await over()) return;

    let drop;
    let isDropped = false; // remembered: a short run may be over when it is asked again
    let watch = null;
    let product = null;
    let trouble = null;
    const dropped = new Promise((done) => { drop = () => { isDropped = true; done(null); }; });
    try {
      const reading = root.SSPageReader.read({
        item, openTab, closeTab,
        stillMine: () => mine === session,
        onTab: async (tabId) => {
          await chrome.storage.session.set({ [TAB_KEY]: tabId });
          watch = setInterval(async () => {
            chrome.runtime.getPlatformInfo().catch(() => {}); // Chrome stops an idle worker after 30 seconds
            if (await over()) drop();
          }, 1000);
        },
      });
      product = await Promise.race([reading, dropped]);
      if (product?.variantScanBlocked) throw new Error('captcha');
      if (product) {
        Core.checkPage(product, item);
        Core.checkSiteCurrency(product, item.supplier);
      }
    } catch (err) {
      console.warn('[must-sell]', err.message);
      trouble = Core.outcomeOf(err, item.supplier);
    } finally {
      clearInterval(watch);
      await tidy();
    }

    // Dropped, or not the page's fault (no window, or the owner closed it): the server gives it out again.
    if (!watch || isDropped || (await over())) return;
    if (trouble?.code === 'captcha' || trouble?.code === 'not_usd') {
      await chrome.storage.local.set({ [CAPTCHA_KEY]: { claimId, message: trouble.message } });
      return sendCaptcha();
    }
    if (trouble?.outcome === 'requeue') return;
    if (trouble) await call({ action: 'problem', claimId, code: trouble.code, message: trouble.message });
    else await call({ action: 'save', claimId, reading: Core.readingOf(product) });
  }

  async function check() {
    const mine = session;
    await ready;
    if (!(await load()).on) return void chrome.alarms.clear(ALARM);
    if (await root.SSBulkRunner.busy()) return;
    try {
      await sendCaptcha();
      if (mine !== session) return;
      const reply = await call({ action: 'claim' });
      if (mine !== session) return;
      if (reply.status === 'off') return await stop('other_computer');
      await save({ on: true, note: null });
      if (reply.status === 'item') await checkItem(reply, mine);
    } catch (err) {
      if (mine !== session) return;
      if (err.code) return await stop(err.code);
      console.warn('[must-sell]', err.message);
      await save({ on: true, note: 'offline' }); // the next alarm tries again
    }
  }

  /** The alarm rang. One check at a time. */
  function tick() {
    running ||= check().catch((err) => console.error('[must-sell]', err)).finally(() => { running = null; });
    return running;
  }

  // ── On and off ────────────────────────────────────────────────────────────

  async function stop(note) {
    session++;
    await save({ on: false, note });
    await chrome.alarms.clear(ALARM);
  }

  async function status() {
    const { on, note } = await load();
    return { success: true, on, note, version: chrome.runtime.getManifest().version };
  }

  /** Tells the server first, so this computer takes over from another one. */
  function turnOn() {
    const mine = session;
    return inTurn(async () => {
      try {
        await call({ action: 'switch', on: true });
        if (mine === session) {
          await save({ on: true, note: null });
          await chrome.alarms.create(ALARM, { periodInMinutes: 1 });
        }
      } catch (err) {
        const state = await load();
        if (mine === session) await (err.code ? stop(err.code) : save({ ...state, note: 'offline' }));
      }
      const now = await status();
      return { ...now, success: now.on };
    });
  }

  /** Stops here at once. The server is told when it can be reached. */
  function turnOff() {
    const stopped = stop(null); // not waited for here: "on" may be pressed right after this
    const mine = session;
    return inTurn(async () => {
      await stopped;
      try {
        await call({ action: 'switch', on: false });
      } catch (err) {
        if (mine === session) await save({ on: false, note: err.code || 'offline' });
      }
      const now = await status();
      return { ...now, success: !now.on };
    });
  }

  /** Gives the place back, in at most 5 seconds. Not with call(): that could renew the sign-in and save it after the person left. */
  async function sayGoodbye() {
    const signal = AbortSignal.timeout(5000);
    const { token } = await root.AuthHelper.getAuthToken();
    if (token) await request('/functions/v1/must-sell-check', { token, signal, method: 'POST', body: JSON.stringify({ action: 'switch', on: false, workerId: await workerId() }) });
  }

  /** Never throws: signing out must always work. */
  async function signOut() {
    try {
      const { on } = await load();
      await stop(null);
      if (on) await sayGoodbye().catch((err) => console.warn('[must-sell] goodbye', err.message));
      await chrome.storage.local.remove([KEY, CAPTCHA_KEY]);
    } catch (err) {
      console.warn('[must-sell] sign-out', err.message);
    }
  }

  chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === ALARM) tick(); });

  /** Every time the worker starts: close what a stopped worker left open, and put the alarm back if Chrome lost it. */
  async function restore() {
    await tidy();
    if ((await load()).on && !(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, { periodInMinutes: 1 });
  }

  root.SSMustSellChecker = { turnOn, turnOff, status, tick, signOut };
  const ready = restore().catch((err) => console.warn('[must-sell] restore', err.message));
})(typeof window !== 'undefined' ? window : self);

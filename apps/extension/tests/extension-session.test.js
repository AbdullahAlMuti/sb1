// extension-session.test.js — pairing-code sign-in and token refresh against a
// fake of the real extension-token-redeem / extension-token-refresh contract:
// flat camelCase fields, ISO expiry, 15-minute access tokens, one-time refresh
// tokens (reusing one revokes the whole session).
// Run: node --test apps/extension/tests/extension-session.test.js

/* global setTimeout, Response */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const nowSeconds = () => Date.now() / 1000;
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

/** chrome.storage.local supporting both the callback and the promise form. */
function makeStorage(initial = {}) {
  const store = { ...initial };
  const reply = (value, callback) => {
    if (!callback) return Promise.resolve(value);
    setTimeout(() => callback(value), 0);
    return undefined;
  };
  const local = {
    get(keys, callback) {
      const names = keys === null ? Object.keys(store) : [].concat(keys);
      const found = {};
      for (const name of names) if (name in store) found[name] = store[name];
      return reply(found, callback);
    },
    set(items, callback) {
      // Like Chrome, drop undefined instead of overwriting with it.
      for (const [key, value] of Object.entries(items)) {
        if (value !== undefined) store[key] = value;
      }
      return reply(undefined, callback);
    },
    remove(keys, callback) {
      for (const key of [].concat(keys)) delete store[key];
      return reply(undefined, callback);
    },
  };
  return { store, local };
}

/** Server with refresh-token rotation and replay revocation. */
function makeServer() {
  const server = {
    accessToken: null,
    refreshToken: null,
    revoked: false,
    offline: false,
    refreshStatus: null, // force this HTTP status from the refresh endpoint
    beforeRefreshReply: null,
    counts: {},
    serial: 0,
  };

  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  server.issue = () => {
    server.serial += 1;
    server.accessToken = `ssat_${server.serial}`;
    server.refreshToken = `ssrt_${server.serial}`;
    return {
      success: true,
      tokenType: 'Bearer',
      accessToken: server.accessToken,
      accessTokenExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      refreshToken: server.refreshToken,
      refreshTokenExpiresAt: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
      sessionId: 'session-1',
      deviceId: 'device-1',
      workspaceId: 'workspace-1',
    };
  };

  server.fetch = async (url, init) => {
    const name = String(url).split('/').pop();
    server.counts[name] = (server.counts[name] || 0) + 1;
    await tick();
    if (name === 'extension-config') {
      return json({
        extension_new_auth_enabled: true,
        extension_legacy_fallback_enabled: false,
      });
    }
    if (server.offline) throw new TypeError('Failed to fetch');
    if (name === 'extension-token-redeem') return json(server.issue());
    if (name === 'extension-token-refresh') {
      if (server.refreshStatus) return json({ success: false }, server.refreshStatus);
      const { refreshToken } = JSON.parse(init.body);
      if (server.revoked || refreshToken !== server.refreshToken) {
        server.revoked = true;
        return json({ success: false, error: 'Refresh token replay detected' }, 401);
      }
      const body = server.issue();
      await server.beforeRefreshReply?.();
      return json(body);
    }
    if (server.revoked || init.headers.Authorization !== `Bearer ${server.accessToken}`) {
      return json({ success: false, error: 'Invalid access token' }, 401);
    }
    return json({ success: true, user: { id: 'user-1', email: 'user@example.com' } });
  };
  return server;
}

/** Web Locks stand-in: one queue, shared by every context given this object. */
function makeLocks() {
  let tail = Promise.resolve();
  return {
    request(_name, callback) {
      const run = tail.then(callback);
      tail = run.catch(() => {});
      return run;
    },
  };
}

function loadAuthHelper(server, storage, locks) {
  const win = makeWindow();
  win.chrome = { storage: { local: storage.local } };
  win.fetch = server.fetch;
  win.navigator = { locks };
  loadInto(win, 'common/auth-helper.js');
  return win.AuthHelper;
}

/** A signed-in extension; expiresIn is the access token's remaining seconds. */
function signedIn({ expiresIn = 600, locks } = {}) {
  const server = makeServer();
  const body = server.issue();
  const storage = makeStorage({
    extensionAccessToken: body.accessToken,
    extensionRefreshToken: body.refreshToken,
    extensionTokenExpiresAt: Math.floor(nowSeconds() + expiresIn),
    extensionDeviceId: body.deviceId,
  });
  return { server, storage, auth: loadAuthHelper(server, storage, locks) };
}

function assertStoredSession(store, server) {
  assert.equal(store.extensionAccessToken, server.accessToken);
  assert.equal(store.extensionRefreshToken, server.refreshToken);
  assert.equal(store.extensionDeviceId, 'device-1');
  const remaining = store.extensionTokenExpiresAt - nowSeconds();
  assert.ok(remaining > 890 && remaining <= 900, `expiry must be in seconds, got ${store.extensionTokenExpiresAt}`);
}

describe('REDEEM_PAIRING', () => {
  test('stores the session returned by extension-token-redeem', async () => {
    const server = makeServer();
    const storage = makeStorage({ tempConnectToken: 'connect', tempClientSecret: 'secret' });
    const auth = loadAuthHelper(server, storage);

    // message-router.js reads these as service-worker globals.
    let listener;
    globalThis.AuthHelper = auth;
    globalThis.authLog = () => {};
    globalThis.getUrls = () => ({ SUPABASE_FUNCTIONS: 'https://backend.test/functions/v1' });
    globalThis.getApiKeys = () => ({});
    const win = makeWindow();
    win.fetch = server.fetch;
    win.chrome = {
      storage: { local: storage.local },
      runtime: { id: 'ext', onMessage: { addListener: (fn) => { listener = fn; } } },
    };
    loadInto(win, 'background/message-router.js');

    const reply = await new Promise((resolve) => {
      listener({ action: 'REDEEM_PAIRING' }, { id: 'ext' }, resolve);
    });

    assert.deepEqual(reply, { success: true });
    assertStoredSession(storage.store, server);
    assert.equal(storage.store.tempConnectToken, undefined);
    assert.equal(storage.store.extensionBootstrapCache.user.id, 'user-1');
    assert.equal((await auth.getAuthToken()).token, server.accessToken);
  });
});

describe('extension token refresh', () => {
  test('stores the rotated session', async () => {
    const { server, storage, auth } = signedIn();
    assert.equal(await auth.refreshExtensionToken(), true);
    assert.equal(server.serial, 2);
    assertStoredSession(storage.store, server);
  });

  test('getAuthToken refreshes a locally expired access token', async () => {
    const { server, auth } = signedIn({ expiresIn: -1 });
    const result = await auth.getAuthToken();
    assert.equal(result.token, 'ssat_2');
    assert.equal(result.isValid, true);
    assert.equal(result.type, 'new');
    assert.equal(server.counts['extension-token-refresh'], 1);
  });

  test('a 401 on an unexpired token refreshes and retries the call', async () => {
    const { server, auth } = signedIn();
    server.accessToken = 'ssat_replaced_on_server';
    const result = await auth.callEdgeFunction('some-function');
    assert.equal(result.error, null);
    assert.equal(server.counts['some-function'], 2);
  });

  test('two refreshes at once share one request', async () => {
    const { server, auth } = signedIn();
    const results = await Promise.all([auth.refreshExtensionToken(), auth.refreshExtensionToken()]);
    assert.deepEqual(results, [true, true]);
    assert.equal(server.counts['extension-token-refresh'], 1);
    assert.equal(server.revoked, false);
  });

  test('two calls with an expired token share one refresh', async () => {
    const { server, auth } = signedIn({ expiresIn: -1 });
    const results = await Promise.all([auth.callEdgeFunction('a'), auth.callEdgeFunction('b')]);
    assert.deepEqual(results.map((r) => r.error), [null, null]);
    assert.equal(server.counts['extension-token-refresh'], 1);
  });

  test('the service worker and the panel share one refresh', async () => {
    const locks = makeLocks();
    const { server, storage, auth } = signedIn({ expiresIn: -1, locks });
    const panelAuth = loadAuthHelper(server, storage, locks);
    const results = await Promise.all([auth.getAuthToken(), panelAuth.getAuthToken()]);
    assert.deepEqual(results.map((r) => r.token), ['ssat_2', 'ssat_2']);
    assert.equal(server.counts['extension-token-refresh'], 1);
    assert.equal(server.revoked, false);
  });

  test('a late 401 for an already replaced token does not refresh again', async () => {
    const { server, auth } = signedIn();
    await auth.refreshExtensionToken('ssat_1');
    assert.equal(await auth.refreshExtensionToken('ssat_1'), true);
    assert.equal(server.counts['extension-token-refresh'], 1);
  });

  test('a refresh the server rejects clears the session', async () => {
    const { server, storage, auth } = signedIn({ expiresIn: -1 });
    server.revoked = true;
    assert.equal((await auth.getAuthToken()).isValid, false);
    assert.equal(storage.store.extensionAccessToken, undefined);
    assert.equal(storage.store.extensionRefreshToken, undefined);
  });

  test('logging out during a refresh does not bring the session back', async () => {
    const { server, storage, auth } = signedIn();
    server.beforeRefreshReply = () => auth.clearNewAuthSession();
    assert.equal(await auth.refreshExtensionToken(), false);
    assert.equal(storage.store.extensionAccessToken, undefined);
    assert.equal(storage.store.extensionRefreshToken, undefined);
  });
});

describe('offline', () => {
  test('an expired token offline keeps the session and recovers later', async () => {
    const { server, storage, auth } = signedIn({ expiresIn: -1 });
    server.offline = true;
    const offline = await auth.callEdgeFunction('some-function');
    assert.equal(offline.status, 0, 'must read as a connection problem, not as signed out');
    assert.equal(storage.store.extensionRefreshToken, 'ssrt_1');

    server.offline = false;
    assert.equal((await auth.callEdgeFunction('some-function')).error, null);
  });

  test('losing the network between a 401 and its refresh keeps the session', async () => {
    const { server, storage } = signedIn();
    server.accessToken = 'ssat_replaced_on_server';
    const realFetch = server.fetch;
    const dropRefresh = async (url, init) => {
      if (String(url).endsWith('extension-token-refresh')) throw new TypeError('Failed to fetch');
      return realFetch(url, init);
    };
    const flaky = loadAuthHelper({ fetch: dropRefresh }, storage);
    assert.equal((await flaky.callEdgeFunction('some-function')).status, 0);
    assert.equal(storage.store.extensionAccessToken, 'ssat_1');
    assert.equal(storage.store.extensionRefreshToken, 'ssrt_1');
  });

  for (const status of [429, 503]) {
    test(`a ${status} from the refresh endpoint keeps the session`, async () => {
      const { server, storage, auth } = signedIn({ expiresIn: -1 });
      server.refreshStatus = status;
      assert.equal(await auth.refreshExtensionToken(), false);
      assert.equal((await auth.callEdgeFunction('some-function')).status, 0);
      assert.equal(storage.store.extensionRefreshToken, 'ssrt_1');
    });
  }
});

// admin-control.test.js — what the admin decides reaches the upload: paused
// suppliers, the oldest version that may list, and the listing templates.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

function withStorage(stored, file) {
  const win = makeWindow();
  win.chrome = { storage: { local: { get: (_keys, done) => done(stored) } } };
  loadInto(win, file);
  return win;
}

const stopFrom = (config, version) => withStorage({}, 'common/auth-helper.js').AuthHelper.uploadStopFrom(config, version);

describe('uploadStopFrom', () => {
  test('an older version is stopped, the same or a newer one is not', () => {
    assert.match(stopFrom({ minimum_extension_version: '1.10.0' }, '1.9.0').all, /too old/);
    assert.equal(stopFrom({ minimum_extension_version: '1.5.0' }, '1.5.0').all, null);
    assert.equal(stopFrom({ minimum_extension_version: '1.5' }, '1.10.0').all, null);
  });
  test('names the paused supplier', () => {
    assert.match(stopFrom({ paused_suppliers: ['walmart'] }, '1.5.0').suppliers.walmart, /Walmart is paused/);
  });
  test('nothing is stopped when the server says nothing', () => {
    assert.deepEqual(stopFrom({}, '1.5.0'), { all: null, suppliers: {} });
  });
});

describe('the uploader', () => {
  const check = (stored, product) => withStorage(stored, 'common/ebay-listing-api.js').SellerSuitUploader._checkOpen(product);
  const uploadStop = { all: null, suppliers: { walmart: 'Walmart is paused' } };

  test('refuses a paused supplier only', async () => {
    await assert.rejects(check({ uploadStop }, { supplier: 'walmart' }), /Walmart is paused/);
    await check({ uploadStop }, { supplier: 'amazon' });
    await check({ uploadStop }, {});
  });
  test('refuses everything when the version is too old', async () => {
    await assert.rejects(check({ uploadStop: { all: 'too old', suppliers: {} } }, { supplier: 'amazon' }), /too old/);
  });
  test('lists when nothing was ever fetched', async () => {
    await check({}, { supplier: 'walmart' });
  });
});

describe('the chosen template', () => {
  const chosen = (stored) => withStorage(stored, 'common/ebay-listing-api.js').EbayListingApiHelper.getSelectedListingTemplate();
  const listingTemplates = [{ id: 'default-professional', html: 'D' }, { id: 'bold', html: 'B' }];

  test('comes from the admin', async () => {
    assert.deepEqual(await chosen({ selectedListingTemplateId: 'bold', listingTemplates }), { id: 'bold', htmlContent: 'B' });
  });
  test('falls back to the default when it was closed', async () => {
    assert.equal((await chosen({ selectedListingTemplateId: 'gone', listingTemplates })).htmlContent, 'D');
  });
  test('is the built-in one until the templates have arrived', async () => {
    assert.match((await chosen({ selectedListingTemplateId: 'default-professional' })).htmlContent, /\{description\}/);
  });
  test('stays off for a customer who never had one', async () => {
    assert.equal(await chosen({ listingTemplates }), null);
  });
});

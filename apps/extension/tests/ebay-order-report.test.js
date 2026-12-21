// ebay-order-report.test.js — turning eBay's orders report into orders.
// Run: node --test apps/extension/tests/ebay-order-report.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

function parse(lines) {
  const win = makeWindow();
  loadInto(win, 'common/sync-utils.js');
  return win.SyncUtils.parseEbayCsv(lines.join('\n'));
}

const HEAD = 'Sales Record Number,Order Number,Buyer Name,Item Title,Quantity,Total Price,eBay Tax Status,Sale Date,Paid On Date,Ship By Date,Shipped On Date,Tracking Number';

test('shipped date and tracking set the status', () => {
  const [o] = parse([HEAD, '214,11-22222-33333,A B,Mug,1,$12.84,Code:PAID,Nov-17-26,Nov-17-26,Nov-19-26,Nov-18-26,9400111']);
  assert.equal(o.order_status, 'shipped');
  assert.equal(o.shipped_on_date, 'Nov-18-26');
  assert.equal(o.tracking_number, '9400111');
});

test('tax status is never used as the order status', () => {
  const [o] = parse([HEAD, '215,11-22222-33334,A B,Mug,1,$12.84,Code:PAID,Nov-17-26,Nov-17-26,Nov-19-26,,']);
  assert.equal(o.order_status, 'paid');
  assert.equal(o.shipped_on_date, null);
  assert.equal(o.tracking_number, null);
});

test('an unpaid order is pending, but only when the report has a paid column', () => {
  const [unpaid] = parse([HEAD, '216,11-22222-33335,A B,Mug,1,$12.84,,Nov-17-26,,Nov-19-26,,']);
  assert.equal(unpaid.order_status, 'pending');
  const [unknown] = parse(['Order Number,Item Title,Total Price', '11-22222-33336,Mug,$5.00']);
  assert.equal(unknown.order_status, 'paid');
});

test('the "record(s) downloaded" footer is not an order', () => {
  const orders = parse([HEAD, '214,11-22222-33333,A B,Mug,1,$12.84,,Nov-17-26,Nov-17-26,Nov-19-26,,', '1,record(s) downloaded,,,,,,,,,,']);
  assert.equal(orders.length, 1);
});

test('tracking on a later line of the same order is kept', () => {
  const [o] = parse([HEAD,
    '214,11-22222-33333,A B,Mug,1,$12.84,,Nov-17-26,Nov-17-26,Nov-19-26,,',
    '215,11-22222-33333,A B,Cup,1,$12.84,,Nov-17-26,Nov-17-26,Nov-19-26,Nov-18-26,9400222']);
  assert.equal(o.line_items.length, 2);
  assert.equal(o.order_status, 'shipped');
  assert.equal(o.tracking_number, '9400222');
});

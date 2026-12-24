// Used and refurbished goods must be recognised: SellerSuit lists everything as New.
// Run: node --test apps/extension/tests/supplier-condition.test.js
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { makeWindow, loadInto } from './helpers/load-global.js';

const win = makeWindow();
for (const file of ['supplier-adapter.js', 'registry.js']) loadInto(win, `suppliers/core/${file}`);
for (const supplier of ['walmart', 'aliexpress']) loadInto(win, `suppliers/${supplier}/adapter.js`);
loadInto(win, 'common/ebay-listing-api.js');

for (const [name, adapter] of [['Walmart', win.SSWalmartAdapter], ['AliExpress', win.SSAliExpressAdapter]]) {
  const condition = (raw) => adapter.normalize({ sourceId: '1', ...raw }).condition;

  describe(`${name} condition`, () => {
    const titles = {
      Refurbished: ['Restored Apple iPhone 12 64GB', 'Apple Watch Series 7 (Restored)', 'AirPods Pro - Restored', 'Apple iPad (Renewed Premium)', 'HP EliteBook 840 Refurbished Laptop 16GB', 'Certified Refurbished Dyson V8',
        'Dell Laptop Grade A Refurbished for Office', 'Refurbished in USA Dell Laptop', 'Apple iPhone 11 64GB - Restored Premium', 'Apple iPhone 12 64GB Black Restored',
        'Apple iPhone 13 - Restored - 128GB Black', 'Restored KitchenAid Mixer', 'Refurbished Zebra Label Printer'],
      Used: ['Used Apple iPhone 8', 'Pre-Owned Apple iPad Air', 'Nintendo Switch (Used)', 'Coach Bag [Preowned]', 'Canon EOS 80D, Used', 'Open Box Ninja Blender',
        'Pre-owned in Excellent Condition Coach Bag', 'Used in Good Condition iPhone 8', 'Apple iPhone 12 - Used Very Good Condition', 'Apple iPhone 12 64GB Used', 'Second Hand iPhone 8',
        'Original Apple iPhone 8 Used 64GB Unlocked', 'Original Used iPhone 11 Unlocked', 'Apple iPhone XR 95% New Unlocked', 'Pre Owned Apple iPhone 11 64GB',
        'Original Second Hand Apple iPhone 8 64GB', 'Apple iPhone 12 Like New 64GB', 'Coach Leather Bag Used', 'Coach Bag Good Used Condition'],
    };
    for (const [expected, list] of Object.entries(titles)) {
      for (const title of list) test(`${title}: ${expected}`, () => assert.equal(condition({ title }), expected));
    }

    for (const title of [
      'Used by professionals: Hair Clipper', 'Magnetic Sign for used cars', 'Used Cars Window Sticker', 'Widely Used Kitchen Scale', 'Cleaner (used for ovens)',
      'Renewal Serum for Used Look Jeans', 'Watch with second hand', 'Brand New, Not Refurbished Phone', 'Polish for Restored Furniture', 'Steel Bottle 24oz',
      'Used Oil Drain Container 15 Quart', 'Used Oil Filter Crusher 12 Ton', 'Used Cooking Oil Storage Can', 'Used Coffee Grounds Knock Box', 'Used Book Sale Banner',
      'Restored Vintage Style Lamp', 'Refurbished-look lamp', 'Renewed Spirit Candle', 'Renewed: A Devotional for Women', 'Refurbished Label Stickers 500 pcs',
      'Repair Tool Kit for iPhone Refurbished Screens', 'Laptop Stand Can Be Used As Desk', 'Phone Grip Widely Used', 'Nurse Watch, Second Hand, Waterproof', 'Shoe Cleaner Makes Sneakers Like New', 'Screen Polish Makes Phone Look Like New',
      'New Phone, Not a Refurbished One', 'Never Used or Refurbished Phone', 'Certified Pre-Owned Cars Banner', 'Faith Restored',
      'Second Hand Clock Movement Kit', 'Open Box Cutter Knife', 'Used Razor Blade Disposal Case', 'Diecast Restored 1967 Mustang GT500 Model', 'Apple Watch Band Compatible with Used Series 9',
    ]) {
      test(`${title}: nothing named`, () => assert.equal('condition' in adapter.normalize({ sourceId: '1', title }), false));
    }

    // "Used" as a verb in a title that names a device or a model number.
    for (const title of [
      'SG90 Servo Motor Used for Arduino Robot', '3D Printer Nozzle MK8 Used for Ender 3', 'Universal Laptop Charger 65W Used for Dell HP', 'Camera Bag Used for Travel',
      'Tablet Stand Used for Kitchen', 'Portable Speaker Used Outdoors', 'Tablet Stand Used Vertically',
    ]) {
      test(`${title}: new goods`, () => {
        assert.equal(condition({ title }), undefined);
        assert.equal(condition({ title, specs: { Condition: 'New' } }), 'New');
      });
    }

    test('a Condition of New wins over an unclear title, not over a clear label', () => {
      const saysNew = (title) => condition({ title, specs: { Condition: 'Brand New' } });
      for (const title of ['Second Hand Clock Movement Kit', 'Open Box Cutter Knife', 'Open Box Tray', 'Second Hand Organizer Rack', 'Tablet Stand Used Upright', 'Phone Holder Restored Classic Look', 'Camera Bag Used']) assert.equal(saysNew(title), 'New', title);
      for (const title of ['Nintendo Switch (Used)', 'Canon EOS 80D, Used', 'Pre-Owned Apple iPad Air', 'Open Box Ninja Blender', 'Second Hand iPhone 8']) assert.equal(saysNew(title), 'Used', title);
      for (const title of ['AirPods Pro - Restored', 'Refurbished HP Laptop']) assert.equal(saysNew(title), 'Refurbished', title);
    });

    test('a word before the first "for" still counts', () => {
      assert.equal(condition({ title: 'Original Used iPhone 11 for AT&T' }), 'Used');
      assert.equal(condition({ title: 'HP EliteBook 840 Restored for Business' }), 'Refurbished');
      for (const title of ['Used Upright Shark Vacuum', 'Used Outdoor JBL Speaker', 'Used Underwater Camera']) assert.equal(condition({ title }), 'Used', title);
      assert.equal(condition({ title: 'Laptop Screen for Used Dell XPS' }), undefined);
      assert.equal(condition({ title: 'Laptop Sleeve for Dell Restored XPS' }), undefined);
    });

    test('the page\u2019s own details count too', () => {
      const said = (Condition) => condition({ title: 'Phone', specifications: { Condition } });
      for (const text of ['Used', 'Pre-Owned: Like New', 'Pre Owned', 'Open Box', 'New, open box', 'Second-hand', '95% new', 'Used in good condition']) assert.equal(said(text), 'Used', text);
      for (const text of ['Restored', 'Seller refurbished']) assert.equal(said(text), 'Refurbished', text);
      for (const text of ['New', '100% Brand New', 'Brand new, never used', 'New, can be used immediately', 'Brand new, not refurbished']) assert.equal(said(text), 'New', text);
      assert.equal(said('Dry'), undefined);
      assert.equal(condition({ title: 'Phone', specs: { 'Item condition': 'Used' } }), 'Used');
      assert.equal(condition({ title: 'Phone', specs: { Use: 'Used for travel' } }), undefined);
      assert.equal(condition({ title: 'Phone', conditionType: 'Restored' }), 'Refurbished');
      assert.equal(condition({ title: 'Phone (Restored)', specs: { Condition: 'New' } }), 'Refurbished', 'one warning is enough');
      assert.equal(condition({ title: 'Used Motorcycle Trailer Hitch', specs: { Condition: 'New' } }), 'New', 'the page decides when the title is not clear');
    });

    test('the uploader refuses it', async () => {
      const product = adapter.normalize({ sourceId: '1', title: 'Restored Phone' });
      await assert.rejects(() => win.SellerSuitUploader._runSafetyChecks(product), /can only list items as New/);
    });
  });
}

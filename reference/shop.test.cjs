const {before, test} = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../assets/catalog.json');
let shop, skus;
before(async () => {
  shop = await import('./shop.mjs');
  skus = shop.indexSkus(catalog);
});
const keys = products => products.map(p => p.id);
const basket = (items = {}, code = '', delivery = 'trail') => ({items, code, delivery});
const amounts = ({subtotal, discount, shipping, total}) => [subtotal, discount, shipping, total];

test('R1 defaults to editorial order without mutating the catalog', () => {
  assert.deepEqual(keys(shop.selectProducts(catalog)), ['ridge','drift','ember','tide','mesa','flint']);
});
test('R1 search trims and intersects category; all three fields are searchable', () => {
  assert.deepEqual(keys(shop.selectProducts(catalog,{category:'照明餐厨',query:'  暖光 '})), ['ember']);
  assert.deepEqual(keys(shop.selectProducts(catalog,{category:'过夜',query:'余烬'})), []);
  assert.deepEqual(keys(shop.selectProducts(catalog,{query:'营地家具'})), ['drift','mesa']);
  const asciiCatalog = [{name:'Tent', category:'Sleep', description:'Dry'}];
  assert.equal(shop.selectProducts(asciiCatalog,{query:'TENT'}).length, 1);
});
test('R1 ascending, descending and editorial sorts preserve original order on ties', () => {
  assert.deepEqual(keys(shop.selectProducts(catalog,{sort:'asc'})), ['ember','flint','drift','tide','mesa','ridge']);
  assert.deepEqual(keys(shop.selectProducts(catalog,{sort:'desc'})), ['ridge','mesa','tide','drift','ember','flint']);
  assert.equal(catalog[0].id, 'ridge');
});
test('R2 clamps increments to individual SKU stock; zero stock cannot be added', () => {
  const state = basket();
  for (let i = 0; i < 7; i++) shop.changeQuantity(state, skus, 'ridge-moss', 1);
  shop.changeQuantity(state, skus, 'ridge-sand', 1);
  shop.changeQuantity(state, skus, 'unknown', 1);
  assert.deepEqual(state.items, {'ridge-moss':4});
});
test('R2 quantities are independent per color; decrement and removal delete zero lines', () => {
  const state = basket({'ember-amber':2,'ember-moss':1});
  assert.equal(shop.summarize(state, skus).count, 3);
  assert.equal(shop.summarize(state, skus).lines.length, 2);
  shop.changeQuantity(state, skus, 'ember-moss', -1);
  assert.deepEqual(state.items, {'ember-amber':2});
  shop.changeQuantity(state, skus, 'ember-amber', -2);
  assert.deepEqual(state.items, {});
});
test('R2 bad session falls back; known integers are clamped; code and delivery restore', () => {
  for (const value of [undefined, '{', 'null', '7']) assert.deepEqual(shop.restore(value, skus), basket());
  const raw = JSON.stringify(basket({'ridge-moss':99,'ridge-sand':1,'drift-sand':0.5,'ember-moss':'1',unknown:1}, ' wild60 ', 'express'));
  assert.deepEqual(shop.restore(raw, skus), basket({'ridge-moss':4},'WILD60','express'));
});
test('R3 fixed A: standard free shipping and fixed express charge', () => {
  const state = basket({'ridge-moss':1,'ember-amber':2}, shop.normalizeCode(' wild60 '));
  assert.deepEqual(amounts(shop.summarize(state, skus)), [58700,6000,0,52700]);
  state.delivery = 'express';
  assert.deepEqual(amounts(shop.summarize(state, skus)), [58700,6000,3800,56500]);
});
test('R3 fixed B: discount removes free shipping; quantity changes requalify', () => {
  const state = basket({'ridge-moss':1,'drift-sand':1});
  assert.deepEqual(amounts(shop.summarize(state, skus)), [51800,0,0,51800]);
  state.code = 'WILD60';
  assert.deepEqual(amounts(shop.summarize(state, skus)), [51800,6000,1800,47600]);
  shop.changeQuantity(state, skus, 'drift-sand', -1);
  const quote = shop.summarize(state, skus);
  assert.equal(quote.promo, 'threshold');
  assert.deepEqual(amounts(quote), [32900,0,1800,34700]);
});
test('R3 exact integer-cent cutoffs for coupon and shipping', () => {
  assert.equal(shop.quote(39899,'WILD60','trail').discount,0);
  assert.equal(shop.quote(39900,'WILD60','trail').discount,6000);
  assert.equal(shop.quote(49999,'','trail').shipping,1800);
  assert.equal(shop.quote(50000,'','trail').shipping,0);
  assert.equal(shop.quote(55999,'WILD60','trail').shipping,1800);
  assert.equal(shop.quote(56000,'WILD60','trail').shipping,0);
});
test('R3 invalid coupon, empty bag and currency formatting', () => {
  assert.equal(shop.quote(70000,'OTHER','trail').promo,'invalid');
  assert.equal(shop.quote(70000,'OTHER','trail').discount,0);
  assert.deepEqual(amounts(shop.summarize(basket({},'WILD60','express'),skus)), [0,0,0,0]);
  assert.equal(shop.money(12900), '¥129.00');
});
test('R3 single simulated receipt clears quantities and code but keeps delivery', () => {
  const state = basket({'ridge-moss':1,'ember-amber':2}, 'WILD60', 'express');
  assert.deepEqual(shop.checkout(state, skus), {count:3,total:56500});
  assert.deepEqual(shop.restore(JSON.stringify(state),skus), basket({},'','express'));
  assert.equal(shop.checkout(state,skus),null);
});

import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite, holds;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  holds = await vite.ssrLoadModule('/src/planner/holds-filter.jsx');
});
after(() => vite.close());

const row = (oid, cust, fabric, colour, why, more) => ({ oid, so: '', hold: 'Y', why, type: 'imported', idle: false, info: { cust, fabric, colour }, ...more });
const ROWS = [row('194001', 'ACME', 'MESH (350 GSM)', 'GREY/BLACK', 'Greige not ready'), row('194002', 'ACME', 'KNIT', 'RED', 'Quality issue', { type: 'order', note: 'Shade band' }),
  row('194003', 'BETA', 'KNIT', 'RED', 'Excel: Closed', { idle: true }), { oid: '194004', so: '', hold: 'Y', why: 'Greige not ready', type: 'imported', info: null }];
const LOT = { key: 'k', ref: '3012-J-1-B1', orders: ['194009'], note: 'Customer call', cust: 'BETA', fabric: 'KNIT', colour: 'BLUE', type: 'lot' };
const ids = filter => holds.filterHolds([...ROWS, LOT], filter).map(x => x.oid || x.ref);

test('Holds are found by Order ID, customer, fabric, colour, reason and note, held lots included', () => {
  assert.equal(ids({}).length, 5);
  assert.deepEqual(ids({ q: '194004' }), ['194004'], 'also without order details');
  assert.deepEqual(ids({ q: '194001, 194003' }), ['194001', '194003']);
  assert.deepEqual(ids({ q: 'acme grey/black' }), ['194001']);
  assert.deepEqual(ids({ q: 'shade band' }), ['194002']);
  assert.deepEqual(ids({ q: '194009' }), ['3012-J-1-B1']);
  assert.deepEqual(ids({ q: '194585' }), []);
  assert.deepEqual(ids({ cust: 'BETA', fabric: 'KNIT' }), ['194003', '3012-J-1-B1']);
  assert.deepEqual(ids({ colour: 'RED', why: 'Quality issue' }), ['194002']);
  assert.deepEqual([ids({ type: 'idle' }), ids({ type: 'lot' })], [['194003'], ['3012-J-1-B1']]);
});

test('each filter offers only what the other filters leave, and keeps its own choice', () => {
  assert.deepEqual(holds.holdChoices(ROWS, { cust: 'ACME' }, 'fabric'), [['KNIT', 1], ['MESH (350 GSM)', 1]]);
  assert.deepEqual(holds.holdChoices(ROWS, { cust: 'ACME' }, 'cust'), [['ACME', 2], ['BETA', 1]]);
  assert.deepEqual(holds.holdChoices(ROWS, { cust: 'ACME', why: 'Excel: Closed' }, 'why'), [['Excel: Closed', 0], ['Greige not ready', 1], ['Quality issue', 1]]);
});

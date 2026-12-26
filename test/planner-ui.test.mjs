import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { createServer } from 'vite';
import { groupItems } from '../src/planner/exception-items.js';
import { plannerRequest, retryRead } from '../src/services/http/http-errors.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite;
before(async () => { vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } }); });
after(() => vite.close());

test('selecting any planning exception shows its controls', async () => {
  const { Selection } = await vite.ssrLoadModule('/src/planner/planning-warnings.jsx');
  const kinds = ['', 'hold', 'split', 'additional', 'slip', 'reference', 'excel'];
  for (const kind of kinds) for (const extra of [{}, { automatic: true }, { rejected: true }, { approved: true }, { scheduled: true }, { state: 'acknowledged' }]) {
    const row = { id: '1', key: '1', kind, state: 'open', orderId: '190001', unit: 'KGS', qty: 5, ...extra };
    assert.match(renderToString(h(Selection, { rows: [row], actions: {}, clear() {} })), /selected/, kind + JSON.stringify(extra));
  }
});

test('exceptions group without Map.groupBy, in the server order', () => {
  const a = { group: 'A' }, b = { group: 'B' }, c = { group: 'A' };
  assert.deepEqual(groupItems([a, b, c]), [['A', [a, c]], ['B', [b]]]);
  assert.deepEqual(groupItems(undefined), []);
});

test('a read tries again after a short outage, a write never does', async t => {
  let calls = 0, failures = 1;
  t.mock.method(globalThis, 'fetch', async () => ++calls <= failures
    ? new Response('{"ok":false}', { status: 503, headers: { 'content-type': 'application/json' } })
    : new Response('{"ok":true,"value":1}', { status: 200, headers: { 'content-type': 'application/json' } }));
  assert.equal((await plannerRequest('/api/plan/meta')).value, 1);
  assert.equal(calls, 2);
  calls = 0;
  const write = await plannerRequest('/api/holds/hold', { method: 'POST', body: '{}' });
  assert.equal(write.ok, false);
  assert.equal(calls, 1);
  assert.equal(retryRead(0, { status: 503 }), true);
  assert.equal(retryRead(0, { status: 403 }), false);
  assert.equal(retryRead(9, { status: 503 }), false);
});

test('a double click sends a write once; other writes and later ones are sent', async t => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; await new Promise(done => setTimeout(done, 20)); return Response.json({ ok: true, calls }); });
  const save = body => plannerRequest('/api/holds/save', { method: 'POST', body });
  const [a, b] = await Promise.all([save('{"oid":1}'), save('{"oid":1}'), save('{"oid":2}')]);
  assert.equal(calls, 2);
  assert.deepEqual(a, b);
  await save('{"oid":1}');
  assert.equal(calls, 3);
  await Promise.all([plannerRequest('/api/holds'), plannerRequest('/api/holds')]);
  assert.equal(calls, 5);
});

test('the lot panel lists each order once and links to its requirement', async t => {
  const { default: Panel, lotOrders } = await vite.ssrLoadModule('/src/planner/issue-lot-panel.jsx');
  assert.deepEqual(lotOrders({ oidList: ['1', 1, '', '2'] }), ['1', '2']);
  globalThis.window = { location: { pathname: '/', search: '', hash: '' }, scrollX: 0, scrollY: 0, history: { state: null } };
  t.after(() => { delete globalThis.window; });
  const Drawer = ({ children, footer }) => h('div', null, children, footer);
  const html = renderToString(h(MemoryRouter, null, h(Panel, { lot: { ref: 'L1', oidList: ['190001', '190002'], kg: 10 }, Drawer, Swatch: () => null, canEdit: true, request: async () => ({ rows: [] }), reload() {}, date: String, onHold() {}, onClose() {} })));
  assert.match(html, /href="\/planning\/jki-dyeing\/orders\?q=190001"/);
  assert.match(html, /Select every order of this lot/);
});

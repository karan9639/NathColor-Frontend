import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  const { default: Panel } = await vite.ssrLoadModule('/src/planner/issue-lot-panel.jsx');
  const { lotOrders } = await vite.ssrLoadModule('/src/planner/lot-hold.jsx');
  assert.deepEqual(lotOrders({ oidList: ['1', 1, '', '2'] }), ['1', '2']);
  globalThis.window = { location: { pathname: '/', search: '', hash: '' }, scrollX: 0, scrollY: 0, history: { state: null } };
  t.after(() => { delete globalThis.window; });
  const Drawer = ({ children, footer }) => h('div', null, children, footer);
  const html = renderToString(h(MemoryRouter, null, h(Panel, { lot: { ref: 'L1', oidList: ['190001', '190002'], kg: 10 }, Drawer, Swatch: () => null, canEdit: true, request: async () => ({ rows: [] }), reload() {}, date: String, onClose() {} })));
  assert.match(html, /href="\/orders\/detail\/190001"/);
  // One Hold decides its scope in the dialog, so the panel has no second selection of orders.
  assert.doesNotMatch(html, /Select every order of this lot/);
});

const childKeys = node => [node.props.children].flat(9).filter(Boolean).map(child => child.key);
test('children without a key never share one with a numbered child', async () => {
  const { element, Loading } = await vite.ssrLoadModule('/src/planner/views.js');
  const mixed = childKeys(element('div', { children: [element('b', {}), ...[0, 1, 2].map(n => element('i', {}, n)), element('u', {})] }));
  assert.equal(new Set(mixed).size, 5);
  assert.ok(mixed.every(Boolean));
  const rows = childKeys(Loading({}));
  assert.equal(new Set(rows).size, 5);
  // The first port and the maintained views describe the same helper.
  const helper = file => /const keyChildren = .*/.exec(readFileSync(new URL(file, import.meta.url), 'utf8'))[0];
  assert.equal(helper('../src/planner/views.js'), helper('../jki-dyeing-src/patches/react_port.py'));
});

test('a page whose first load failed offers Retry instead of loading for ever', async () => {
  const { Loading } = await vite.ssrLoadModule('/src/planner/views.js');
  const html = renderToString(h(Loading, { read: { error: 'Cannot reach NathColor.', reload() {} } }));
  assert.match(html, /role="alert"/);
  assert.match(html, /Cannot reach NathColor\./);
  assert.match(html, /Retry/);
  assert.match(renderToString(h(Loading, { read: { error: '' } })), /Loading/);
});

test('Lot Making fills in a Job Card only when the ERP leaves one choice', async () => {
  const { onlyMatch } = await vite.ssrLoadModule('/src/planner/lot-making-card.jsx');
  const a = { id: 'a', lot: '9001/1 (1)', jobCards: ['159901'] }, b = { id: 'b', lot: '9002/1 (1)', jobCards: ['159902'] };
  assert.equal(onlyMatch({ manualLotOptions: [a] }), a);
  assert.equal(onlyMatch({ manualLotOptions: [a], manualLot: a.lot, manualSrc: 'erp' }), a);
  assert.equal(onlyMatch({ manualLotOptions: [a, b] }), null);
  assert.equal(onlyMatch({ manualLotOptions: [a], manualLot: 'X/1', manualSrc: 'erp' }), null);
  assert.equal(onlyMatch({ manualLotOptions: [a], manualLot: a.lot, manualSrc: 'entered' }), null);
  assert.equal(onlyMatch({ manualLotOptions: [a], greige: 'MADE' }), null);
});

test('closing fields show reported weight as an explicit choice and hide actuals on hold', async () => {
  const { ClosingFields } = await vite.ssrLoadModule('/src/planner/closing-fields.jsx');
  const { closingDraft } = await vite.ssrLoadModule('/src/planner/lot-defaults.js');
  const lot = {manualLot:'4758/7', jobCards:['151688'], ids:'194844', kg:29, reportedKg:35};
  const render = patch => renderToString(h(ClosingFields, {lot,draft:{...closingDraft(lot),...patch},change(){}}));
  const html=render({});
  assert.match(html,/value="done" selected=""/);
  assert.match(html,/4758\/7/);
  assert.match(html,/151688/);
  assert.match(html,/194844/);
  assert.match(html,/35 KG reported/);
  assert.doesNotMatch(html,/value="(?:29|35)"/);
  assert.doesNotMatch(render({status:'hold'}),/Actual dyed KG|Dyeing date/);
});

test('All Dates station screens apply the displayed filters to both downloads and respect account rights',async()=>{
  const {StationList}=await vite.ssrLoadModule('/src/planner/production-lists.jsx');
  const {AuthContext}=await vite.ssrLoadModule('/src/context/AuthContext.jsx');
  for(const kind of ['lotmaking','labdip','finishing','quality','redye','jet','chemicals','processing']){
    let path;
    const useRead=url=>{path=url;return {data:{rows:[],total:0,counts:{all:2,pending:1,ok:1},statuses:[['pending','Pending'],['ok','OK']]}}};
    const render=canEdit=>renderToString(h(MemoryRouter,{initialEntries:['/?from=2026-12-01&to=2026-12-31&mc=J-1&brand=ABC&cust=Test&q=4758&status=pending,ok']},
      h(AuthContext.Provider,{value:{user:{roles:['admin']}}},h(StationList,{kind,useRead,canEdit}))));
    const html=render(true);
    assert.match(html,/Select All/);assert.match(html,/Clear Selection/);
    assert.match(html,/Download Editable Workbook/);assert.match(html,/File Back/);
    const links=[...html.matchAll(/href="([^"]*work-file[^"]*)"/g)].map(m=>new URL(m[1].replaceAll('&amp;','&'),'http://test'));
    assert.equal(links.length,2);
    assert.equal(links[0].searchParams.get('report'),'1');
    for(const link of links){
      assert.equal(link.pathname,'/api/work-file/'+kind+'.xlsx');
      for(const key of ['from','to','mc','cust','brand','q','status'])assert.equal(link.searchParams.get(key),new URL(path,'http://test').searchParams.get(key));
      assert.equal(link.searchParams.has('limit'),false);
    }
    const readonly=render(false);
    assert.match(readonly,/Download Report/);
    assert.doesNotMatch(readonly,/Download Editable Workbook|File Back/);
  }
});

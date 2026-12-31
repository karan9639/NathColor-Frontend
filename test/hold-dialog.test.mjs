import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite, hold;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  hold = await vite.ssrLoadModule('/src/components/planning/hold-dialog.jsx');
});
after(() => vite.close());

test('a saved reason opens in the form unchanged, and Other needs its own text', () => {
  const { holdValue, holdWhy } = hold;
  assert.equal(holdWhy(holdValue()), 'Greige not ready', 'the usual reason at planning');
  assert.equal(holdWhy(holdValue({ why: 'Quality issue' })), 'Quality issue');
  assert.deepEqual([holdValue({ why: 'Waiting for lace' }).reason, holdWhy(holdValue({ why: 'Waiting for lace' }))], ['Other', 'Waiting for lace']);
  assert.equal(holdWhy({ ...holdValue(), reason: 'Other', other: '  ' }), '');
});

test('the result names what changed, what did not, and whether the plan followed', () => {
  const { holdResult } = hold;
  assert.deepEqual(holdResult({ n: 1, replanned: true }, 'hold'), { text: '1 order on hold until released. Plan updated.', warn: false });
  assert.deepEqual(holdResult({ n: 2, skipped: [{ id: '1', reason: 'Already on hold.' }], planError: 'No stock report.' }, 'release'),
    { text: '2 orders released. Planning eligibility restored. 1 not changed: 1 · Already on hold. The plan was not updated: No stock report.', warn: true });
  assert.equal(holdResult({ ok: true }, 'hold', 'lot', '2027-01-05').text, '1 lot on hold until 05/01/2027.');
  assert.deepEqual(holdResult({ n: 1, kept: [{ id: '7', why: 'Lab dip not OK' }] }, 'release'), { text: '1 order released. Planning eligibility restored. 7 is still on hold: Lab dip not OK.', warn: true });
});

test('every page uses the shared hold form: no page writes to the hold endpoints itself', async () => {
  const root = new URL('../src/', import.meta.url), found = [];
  for (const name of await readdir(root, { recursive: true })) if (/\.jsx?$/.test(name) && /['"`]\/(api\/)?(holds\/(hold|release)|holdreq)['"`]|\/holds\/['"`]\s*\+/.test(await readFile(new URL(name, root), 'utf8'))) found.push(name);
  assert.deepEqual(found.sort(), ['planner/lot-hold.jsx', 'services/order-holds.service.js']);
});

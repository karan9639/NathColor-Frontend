// The work queue page, the lot actions and the table export.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite, work, action, items, xlsx;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  [work, action, items, xlsx] = await Promise.all(['/src/pages/production/work.jsx', '/src/planner/lot-action.jsx', '/src/planner/exception-items.js', '/src/utils/styled-xlsx.js'].map(path => vite.ssrLoadModule(path)));
});
after(() => vite.close());

test('the work queue opens on the last week, and a range works in either order', () => {
  const at = (...args) => work.workDates(...args, '2027-01-02');
  assert.deepEqual(at('week', '', ''), ['2026-12-26', '']);
  assert.deepEqual(at('today', '', ''), ['2027-01-02', '2027-01-02']);
  assert.deepEqual(at('range', '2026-12-31', '2026-12-01'), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(at('all', '2026-12-31', ''), ['', '']);
});
test('a department opens on its own work, planning on all of it', () => {
  assert.equal(work.ownQueue(['greige']), 'lotmaking'); assert.equal(work.ownQueue(['lab']), 'labdip');
  assert.equal(work.ownQueue(['admin', 'lab']), ''); assert.equal(work.ownQueue(['planner']), ''); assert.equal(work.ownQueue(undefined), '');
});
test('every step has a screen that opens on the lot', () => {
  const lot = { day: 46386, ref: '3012-J-1-B1' };
  for (const act of ['lotmaking', 'labdip', 'dyes', 'jet', 'batch', 'closing', 'finishing', 'rope', 'heat', 'finish', 'redye', 'holds']) assert.match(action.stepHref(act, lot), /3012-J-1-B1/, act);
});
test('every exception category is in one group of the planner', () => assert.deepEqual(items.TABS.flatMap(([, , parts]) => parts).sort(), items.CATEGORIES.map(([key]) => key).sort()));

test('every department has its workbook; all work together has one for all of them', () => {
  assert.deepEqual(['', 'review', 'lotmaking', 'labdip', 'chemicals', 'jet', 'closing', 'finishing'].map(work.workbookOf), ['work', 'work', 'lotmaking', 'labdip', 'chemicals', 'jet', 'closing', 'finishing']);
});
test('the Excel menu uses the same three names on every screen', async () => {
  const { readFile } = await import('node:fs/promises'), text = await readFile(new URL('../src/planner/work-excel.jsx', import.meta.url), 'utf8');
  for (const name of ['Download Report', 'Download Editable Workbook', 'File Back']) assert.ok(text.includes(`<strong>${name}</strong>`), name);
  for (const file of ['../src/planner/views.js', '../src/planner/preplan-page.jsx', '../src/planner/finishing-report.jsx']) assert.doesNotMatch(await readFile(new URL(file, import.meta.url), 'utf8'), /Upload Completed Excel|Download Editable Excel|"Export Excel"|Fileback/);
});

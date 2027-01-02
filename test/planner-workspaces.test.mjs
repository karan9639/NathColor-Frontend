// The planner's tabs, the Issue Plan tabs and the approvals that a lot can get.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite, nav, menu, plan, approval, fabrics, fill, machine, lists, dash;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  [nav, menu, plan, approval, fabrics, fill, machine, lists, dash] = await Promise.all(['/src/planner/navigation.js', '/src/constants/navigation.js', '/src/planner/issue-plan.jsx', '/src/planner/approval-drawer.jsx', '/src/planner/fabric-issues.jsx', '/src/planner/fill-result.jsx', '/src/planner/machine-plan.jsx', '/src/planner/production-lists.jsx', '/src/components/dashboard/factory-dashboard.jsx'].map(path => vite.ssrLoadModule(path)));
});
after(() => vite.close());

test('Machine Plan is the workspace, and its views stay inside it', () => {
  assert.deepEqual(menu.workspaceSections(nav.PLANNER_BASE).map(([title]) => title), ['Machine Plan', 'Requirements', 'Pre-plan']);
  for (const page of ['orders', 'preplan']) assert.equal(menu.activeSection(nav.plannerHref(page)), nav.plannerHref(page));
  for (const [page] of nav.MACHINE_VIEWS) {
    assert.equal(menu.activeSection(nav.plannerHref(page)), nav.plannerHref('machine'), page);
    assert.equal(menu.findNavItem(nav.plannerHref(page)).path, nav.PLANNER_BASE, page);
  }
  assert.equal(menu.activeSection(nav.plannerHref('machine/2')), nav.plannerHref('machine'));
  assert.equal(nav.isPlannerTab('colours'), false);
});

test('every production screen belongs to one department', () => {
  const at = path => [menu.findNavItem(path).path, menu.activeSection(path)];
  assert.deepEqual(menu.workspaceSections('/production').map(([title]) => title), ['Work to do', 'Preparation', 'Dyeing', 'Finishing', 'Quality & Re-dye', 'History']);
  for (const path of ['greige', 'greige/make/46386', 'labdip', 'receipts'].map(nav.plannerHref)) assert.deepEqual(at(path), ['/production', nav.plannerHref('greige')], path);
  for (const path of ['closings', 'closings/all', 'mes'].map(nav.plannerHref)) assert.deepEqual(at(path), ['/production', nav.plannerHref('closings')], path);
  assert.deepEqual(at(nav.plannerHref('finishing')), ['/production', nav.plannerHref('finishing')]);
  for (const path of [nav.plannerHref('live'), '/production/work', ...['dyes-issue', 'jet-loading', 'rope-opener', 'heat-setting', 'stenter-loading'].map(slug => '/production/' + slug)]) assert.deepEqual(at(path), ['/production', '/production/work'], path);
  for (const path of ['quality', 'redye'].map(nav.plannerHref)) assert.deepEqual(at(path), ['/production', nav.plannerHref('quality')], path);
});

test('saved links to moved screens open their new place and keep their filters', () => {
  const to = nav.plannerDestination;
  assert.equal(to('/today'), nav.plannerHref('live'));
  assert.equal(to('/nath?panel=inputs&owners=all'), nav.plannerHref('status') + '?owners=all');
  assert.equal(to('/status'), nav.plannerHref('status'));
  assert.equal(to('/lots?q=191004'), nav.plannerHref('lots') + '?q=191004');
  assert.equal(to('/stages/46386'), nav.plannerHref('greige/make/46386'));
  assert.equal(to('/jobwork'), nav.JOBWORK_PATH);
});

test('a batch is found by its state and by any part of its identity', () => {
  const lot = { kind: 'lot', state: 'action', ref: '0101-J-1-B1', oids: ['196342'], jobCards: ['144206'], cust: 'MOCHIKO', fabric: 'MICRO LYCRA', colour: 'WHITE' };
  const found = (q, show = '', cell = lot) => machine.batchMatches(cell, 'J-1', { q, show });
  assert.ok(found('63')); assert.ok(found('442')); assert.ok(found('moch white')); assert.ok(found('', 'action'));
  assert.ok(!found('', 'ready')); assert.ok(!found('ZZ'));
  assert.ok(found('', 'empty', { kind: 'free', state: 'empty' })); assert.ok(!found('1', '', { kind: 'free', state: 'empty' }));
  assert.ok(found('', 'blank', { ...lot, state: 'issued', closing: 'blank' })); assert.ok(!found('', 'hold', { ...lot, state: 'issued', closing: 'blank' }));
});

test('one list of closing statuses: no Not Done, CLOSED also supports a whole lot, blank when nobody recorded one', async () => {
  const c = await vite.ssrLoadModule('/src/constants/closing-status.js');
  assert.deepEqual(c.CLOSING.map(x => x.word), ['DONE', 'PART DONE', 'HOLD', 'GREIGE NOT READY', 'LAB DIP NOT OK', 'SHADE NOT OK – RE DYE', 'OTHER REASON', 'CLOSED']);
  assert.deepEqual(c.LOT_CLOSING.map(x=>x.key), c.CLOSING.map(x=>x.key)); assert.ok(c.CLOSING.every(x => x.effect));
  assert.deepEqual([c.closingState({}), c.closingState({ planningHold: 'x' }), c.closingState({ closingKey: 'greige', planningHold: 'x' })], ['blank', 'blank', 'greige']);
  assert.deepEqual([c.closingFilter('notdone'), c.closingFilter('shade')], ['', 'shade'], 'a link of an earlier version shows all lots');
  assert.deepEqual(machine.ISSUED_FILTERS.map(x => x[0]), ['', ...c.LOT_CLOSING.map(x => x.key), 'blank']);
});

test('the dashboard periods are whole calendar days', () => {
  const dates = (period, from = '', to = '') => dash.periodDates(period, from, to, '2027-01-02');
  assert.deepEqual(dates('today'), ['2027-01-02', '2027-01-02']); assert.deepEqual(dates('yesterday'), ['2027-01-01', '2027-01-01']);
  assert.deepEqual(dates('7'), ['2026-12-27', '2027-01-02']); assert.deepEqual(dates('month'), ['2027-01-01', '2027-01-02']);
  assert.deepEqual(dates('last-month'), ['2026-12-01', '2026-12-31']); assert.deepEqual(dates('all'), ['', '']); assert.deepEqual(dates('custom', '2026-11-05', '2026-11-09'), ['2026-11-05', '2026-11-09']);
});

test('a lot of the issue day is in exactly one tab', () => {
  const lot = more => ({ mark: 'OK', greigeStatus: 'Ready', ...more });
  assert.equal(plan.lotTab(lot()), 'ready');
  assert.equal(plan.lotTab(lot({ materialApproval: {} })), 'approved');
  assert.equal(plan.lotTab(lot({ shortApproval: {} })), 'approved');
  assert.equal(plan.lotTab(lot({ mark: 'NO', greigeStatus: 'Stock Short' })), 'action');
  assert.equal(plan.lotTab(lot({ mark: 'NO', materialApproval: {} })), 'action', 'an approval does not hide another reason');
  assert.equal(plan.lotTab(lot(), true), 'action', 'nothing is ready while the plan itself is blocked');
  assert.equal(plan.lotTab(lot({ greigeStatus: 'Held' }), true), 'held');
});

test('only a real shortage or an unlisted material can be approved', () => {
  const kind = approval.approvalKind;
  assert.equal(kind({ canArrange: true, greigeStatus: 'Partial Stock' }), 'short');
  assert.equal(kind({ canArrange: true, mappingRequired: true, greigeStatus: 'Fabric Not Matched' }), 'material');
  assert.equal(kind({ canArrange: true, mappingRequired: true, mappingConflict: true }), '');
  assert.equal(kind({ canArrange: true, greigeStatus: 'Stock Short', shortApproval: {} }), '', 'already approved');
  assert.equal(kind({ canArrange: false, greigeStatus: 'Stock Short' }), '');
  assert.equal(kind({ canArrange: true, greigeStatus: 'Ready' }), '');
});

test('a long order list is summarised', () => {
  assert.equal(plan.compactIds('1, 2'), '1, 2');
  assert.equal(plan.compactIds('1, 2, 3, 4, 5', 2), '1, 2 +3 more');
  assert.equal(plan.compactIds(null), '');
});

test('waiting lots are one decision per fabric, and free stock is counted once', () => {
  const lot = (ref, more) => ({ ref, colour: 'WHITE', kg: 100, greigeRequiredKg: 100, canArrange: true, greigeStatus: 'Stock Short', greigeFabric: 'TRICOT 60', greigeAvailableKg: 5, u3AvailableKg: 250, ...more });
  const [tricot, mesh] = fabrics.fabricIssues([lot('A'), lot('B'), lot('C', { colour: 'BLACK' }), lot('D', { greigeFabric: 'MESH', mappingRequired: true, greigeStatus: 'Fabric Not Matched', u3AvailableKg: 0, greigeAvailableKg: 0 })]);
  assert.deepEqual([tricot.kind, tricot.lots.length, tricot.needKg, tricot.u2Kg, tricot.u3Kg, [...tricot.colours]], ['short', 3, 300, 5, 250, ['WHITE', 'BLACK']]);
  assert.equal(mesh.kind, 'material');
  assert.deepEqual(fabrics.transferLots(tricot).map(row => row.ref), ['A', 'B'], 'only whole lots that U-3 covers');
});

test('stock counted in metres leads to the weight form, two matches to the mapping', () => {
  const kind = lot => fabrics.fabricIssues([{ ref: 'A', fabric: 'MATTY', kg: 1, ...lot }])[0].kind;
  assert.equal(kind({ issueReason: 'U-2 counts this fabric in metres. Enter its verified weight.' }), 'weight');
  assert.equal(kind({ mappingConflict: true, mappingRequired: true }), 'conflict');
  assert.equal(fabrics.weightHref('MATTY 6X6'), nav.plannerHref('settings') + '?weight=MATTY+6X6');
});

test('the fill result says what changed, also when nothing did', () => {
  const result = { ready: 45, total: 95, before: { ready: 39 }, newlyReady: 7, replacements: 5, lost: [{}] };
  assert.equal(fill.fillSummary(result), '45 of 95 lots are ready (+6). 5 lots moved forward from later work. 2 lots of this date now have material. 1 lot can no longer be issued.');
  assert.match(fill.fillSummary({ ...result, ready: 39, newlyReady: 0, replacements: 0, lost: [] }), /^No change: 39 lots ready/);
});

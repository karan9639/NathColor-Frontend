// The planner's tabs, the Issue Plan tabs and the approvals that a lot can get.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createServer } from 'vite';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
let vite, nav, menu, plan, approval, fabrics, fill;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  [nav, menu, plan, approval, fabrics, fill] = await Promise.all(['/src/planner/navigation.js', '/src/constants/navigation.js', '/src/planner/issue-plan.jsx', '/src/planner/approval-drawer.jsx', '/src/planner/fabric-issues.jsx', '/src/planner/fill-result.jsx'].map(path => vite.ssrLoadModule(path)));
});
after(() => vite.close());

test('every planner screen has its own tab in the order of the work, and no second level', () => {
  assert.deepEqual(menu.workspaceSections(nav.PLANNER_BASE).map(([title]) => title), ['Overview', 'Requirements', 'Pre-plan', 'Machine Plan', 'Calendar', 'Lots', 'Issue Plan', 'Holds']);
  for (const [page] of nav.PLANNER_TABS) assert.equal(menu.activeSection(nav.plannerHref(page)), nav.plannerHref(page), page || 'overview');
  assert.equal(menu.activeSection(nav.plannerHref('machine/2')), nav.plannerHref('machine'));
  assert.equal(nav.isPlannerTab('colours'), false);
});

test('saved links to moved screens open their new place and keep their filters', () => {
  const to = nav.plannerDestination;
  assert.equal(to('/today'), nav.plannerHref('live'));
  assert.equal(to('/nath?panel=inputs&owners=all'), nav.plannerHref() + '?owners=all');
  assert.equal(to('/status'), nav.plannerHref());
  assert.equal(to('/lots?q=191004'), nav.plannerHref('lots') + '?q=191004');
  assert.equal(to('/stages/46386'), nav.plannerHref('greige/make/46386'));
  assert.equal(to('/jobwork'), nav.JOBWORK_PATH);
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

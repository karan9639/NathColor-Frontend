// What a configurable role sees in the menus, and what its labels and readers hold. The server has its own tests for the same rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allows, mayCorrect, mayOpen, plannerRole, workbookAccess } from '../src/constants/access.js';
import { labelDocument, parseLabels } from '../src/tools/labels.js';
import { orderOfQr, qrIdentities, readBehind } from '../src/utils/job-card-qr.js';

const person = (access, stations = [], corrects = []) => ({ access, stations, corrects });

test('a department account keeps every page; a configurable role opens its own only', () => {
  for (const path of ['/orders', '/administration', '/planning/jki-dyeing/machine']) assert.equal(mayOpen(path, { access: null }), true);
  const reader = person(['orders:view', 'planner:view']);
  for (const path of ['/orders', '/orders/detail/195', '/search?q=1', '/planning/jki-dyeing/machine', '/account/contact']) assert.equal(mayOpen(path, reader), true, path);
  for (const path of ['/', '/jobwork', '/dispatch', '/imports', '/administration', '/planning/jki-dyeing/closings', '/planning/jki-dyeing/settings', '/planning/jki-dyeing/users', '/production/scan', '/something-new'])
    assert.equal(mayOpen(path, reader), false, path);
});
test('planning tools follow create, edit and approve', () => {
  assert.equal(plannerRole('machine', person(['planner:view'])), 'director');
  assert.equal(plannerRole('machine', person(['planner:view', 'planner:edit'])), 'planner');
  assert.equal(plannerRole('closings', person(['production:view'])), 'director');
  assert.equal(allows(person(['planner:edit']), 'planner:approve'), false);
});
test('a workbook can be filed back only by who may record and correct that station', () => {
  const access = ['production:view', 'production:download', 'production:import', 'scan:closing'];
  assert.deepEqual(workbookAccess('closing', person(access)), { report: true, edit: false });
  assert.deepEqual(workbookAccess('closing', person([...access, 'correct:closing'])), { report: true, edit: true });
  assert.equal(mayCorrect(person([], ['jet'], []), 'jet'), false);
  assert.equal(mayCorrect({}, 'jet'), true);
});
test('labels hold what the scanner reads; an order label is never a Job Card', () => {
  const [card] = parseLabels('150451 | Navy', 'card');
  assert.equal(card.code, '150451'); assert.deepEqual(card.info, ['Navy']); assert.equal(card.problem, '');
  assert.ok(parseLabels('ABC', 'card')[0].problem);
  assert.equal(parseLabels('150451\n150451', 'card').length, 1, 'one label for a repeated number');
  const [order] = parseLabels('195970', 'order', 'https://factory.example');
  assert.equal(orderOfQr(order.code), '195970'); assert.deepEqual(qrIdentities(order.code), []);
  assert.equal(labelDocument(Array.from({ length: 25 }, (_, n) => ({ number: String(n), info: [] })), [], 'a4x24').match(/<section>/g).length, 2);
  assert.match(labelDocument([{ number: '<b>', info: [] }], [''], '70x40'), /&lt;b&gt;/);
});
test('a reader that types behind an older number is read on its own', () => {
  assert.equal(readBehind('2612-J-1-B32612-J-1-B4', '2612-J-1-B3'), '2612-J-1-B4');
  assert.equal(readBehind('150451', ''), '150451');
  assert.equal(readBehind('2612-J-1-B3', '2612-J-'), '2612-J-1-B3');
});

test('Tools and nested links require real admin membership, even with legacy grants',()=>{
  for(const path of ['/tools','/tools/qr','/tools/formulas?key=allowance','/Tools/','/tools/fabric-mapping']){
    for(const role of ['planner','ppc','dyeing','operator','merch','viewer','stock','lab','quality']){
      assert.equal(mayOpen(path,{role}),false);
      assert.equal(mayOpen(path,{roles:[role],duties:['admin'],access:['tools:view','master:view']}),false);
    }
    assert.equal(mayOpen(path,{roles:['admin']}),true);
  }
});

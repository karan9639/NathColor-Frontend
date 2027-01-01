import test from 'node:test';
import assert from 'node:assert/strict';
import { qrIdentities, parseJobCardQr } from '../src/utils/job-card-qr.js';
test('a scanned code gives its Job Card, lot or Manual Lot No.', () => {
  for (const [raw, wanted] of [['150451', ['150451']], ['3012-j-1-b1', ['3012-J-1-B1']], ['4409/5 (3)', ['4409/5 (3)']], ['4647/4+5', ['4647/4+5']], ['RP2026/0145', ['RP2026/0145']], ['3150\\greige (7)', ['3150/greige (7)']],
    ['Job Card No: 150451 | Lot: 4409/5 (3)', ['150451', '4409/5 (3)']], ['{"jobCardNo":150451,"manualLotNo":"4409/5"}', ['150451', '4409/5']],
    ['https://x.test/production/lot?day=46386&ref=3012-J-1-B1', ['3012-J-1-B1']], ['https://x.test/job-cards/150451', ['150451']],
    ['CUSTOMER A\n150451\n4409/5 (3)\n258.2', ['4409/5 (3)', '150451']]]) assert.deepEqual(qrIdentities(raw), wanted, raw);
});
test('other text is not sent anywhere', () => {
  for (const raw of ['', 'hello', '2026/12/30', 'javascript:alert(1)', 'https://x.test/?q=150451', '{"a":1}', 'WIFI:S:shop;P:secret;;']) assert.equal(parseJobCardQr(raw), null, raw);
});

test('the rejected part of a lot keeps its own ref; text behind a ref is never part of it', () => {
  assert.equal(parseJobCardQr('1812-J-1-B2-R'), '1812-J-1-B2-R');
  assert.equal(parseJobCardQr('Lot 1812-J-1-B2-R2, re-dye'), '1812-J-1-B2-R2');
  assert.equal(parseJobCardQr('Lot 1812-J-1-B2-RED'), '1812-J-1-B2');
});

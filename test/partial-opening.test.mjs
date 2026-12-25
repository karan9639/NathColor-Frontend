import test from 'node:test';
import assert from 'node:assert/strict';
import {preflightJobCards} from '../src/utils/jobcard-import-preview.js';

test('mixed opening files keep invalid rows for server validation without blocking submission',()=>{
  const card={orderId:'100',jobCardNo:'1',itemName:'KNIT',customerName:'Party',jobCardDate:'2026-12-23',kgs:55};
  const rows=[card,{...card,orderId:'101',jobCardNo:''},{...card,kgs:65}];
  const result=preflightJobCards(rows);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.warnings.length,2);
  assert.deepEqual(result.rows,rows);
});

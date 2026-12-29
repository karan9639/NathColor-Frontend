import test from 'node:test';
import assert from 'node:assert/strict';
import {openingUploadMetadata} from '../src/utils/snapshot-upload.js';
import {readU2StockTable} from '../src/utils/u2-stock-import.js';

test('an Open Job Cards upload needs its date in every mode and leaves the scope to the server by default',()=>{
  for(const mode of ['auto','complete','merge','reference'])
    assert.equal(openingUploadMetadata({mode,reportDate:'',reportUnit:'(U-2)'}).allowed,false);
  assert.equal(openingUploadMetadata({mode:'auto',reportDate:'2026-12-28',reportUnit:''}).allowed,false);
  const {allowed,payload}=openingUploadMetadata({mode:'auto',reportDate:'2026-12-28',reportUnit:'(U-2)'});
  assert.equal(allowed,true);
  assert.deepEqual([payload.reportScope,payload.reportAsOf,payload.confirmShrink,'completeSnapshot' in payload],['auto','2026-12-28',false,false]);
  assert.equal(openingUploadMetadata({mode:'complete',reportDate:'2026-12-28',reportUnit:'(U-2)'}).payload.confirmShrink,true);
});

test('the U-2 register hands over its printed total only when it has one',()=>{
  const table=[['Fabric Name','Current Stock'],['KNIT A',40],['',5],['KNIT B',60]];
  assert.equal(readU2StockTable([table]).stockTotal,null);
  assert.deepEqual(readU2StockTable([[...table,['TOTAL',105]]]).stockTotal,{printed:105,excluded:5,omitted:0});
  assert.throws(()=>readU2StockTable([[...table,['TOTAL',400]]]),/does not match/);
});

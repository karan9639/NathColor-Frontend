import test from 'node:test';
import assert from 'node:assert/strict';
import {machineCount,machineStatusMetrics} from '../src/utils/machine-status.js';
import {mappingCandidates,requiredFabricRows,erpFabricRecords,searchErpFabricRecords} from '../src/utils/planner-fabric-review.js';
import {plannerDestination,plannerHref} from '../src/planner/navigation.js';
import {unifiedGreigeRows,filterGreigeRows} from '../src/utils/unified-greige.js';

import {formatDate} from '../src/utils/format.js';

test('Excel serial dates and plant times render in IST across the year boundary',()=>{
  assert.equal(formatDate('46329'),'03/11/2026');
  assert.equal(formatDate(46329.5,true),'03/11/2026, 12:00');
  assert.equal(formatDate('2026-12-31T19:00:00Z'),'01/01/2027');
});

test('issue review keeps separate Fabric IDs and excludes a mapped shortage',()=>{
  const rows=['A','B','A','C'].map((fabricId,i)=>({fabricId,ref:String(i),fabric:'MESH',mappingRequired:i!==3,
    greigeRequiredKg:10,mark:i===3?'SHORT':''}));
  const required=requiredFabricRows({greigeReport:{ok:true},rows});
  assert.deepEqual(required.map(r=>[r.fabricId,r.lots,r.kg]),[['A',2,20],['B',1,10]]);
  assert.deepEqual(requiredFabricRows({issued:true,greigeReport:{ok:true},rows}),[]);
});
test('exact Fabric ID outranks stock quantity and alternative ERP labels remain searchable',()=>{
  const rows=['A','B'].map((FabricId,i)=>({FabricId,FabricName:'MESH',currentStock:i*100,approvedAliases:['RED KNIT']}));
  assert.equal(mappingCandidates(rows,'MESH','','A')[0].FabricId,'A');
  assert.equal(mappingCandidates(rows,'RED KNIT').length,2);
  const erp=erpFabricRecords(rows);
  assert.equal(searchErpFabricRecords(erp,'MESH').length,2);
  assert.equal(searchErpFabricRecords(erp,'MESH B')[0].FabricId,'B');
});
test('reported zero stock is a shortage even with a matching U-3 item',()=>{
  const rows=unifiedGreigeRows([{fabricName:'MESH',currentStock:0,uom:'KGS',erpFabricName:'ABC'}],
    [{itemName:'MESH',closing:{qtyKgs:100}}]);
  assert.equal(filterGreigeRows(rows,'U-2','unmapped').length,0);
  assert.equal(filterGreigeRows(rows,'U-2','short').length,1);
});
test('missing machine readings and navigation preserve actual state',()=>{
  assert.equal(machineCount(undefined,23,'Available'),'—');
  assert(machineStatusMetrics(null,23).every(([,count])=>count==='—'));
  assert.equal(machineCount({Unknown:4},23,'Available'),'Unconfirmed');
  assert.equal(plannerDestination('stages/3'),plannerHref('greige/make/3'));
  assert.equal(plannerDestination('orders?view=legacy&q=100'),plannerHref('orders?q=100'));
});

test('ERP HTML retains legacy punctuation and valid Unicode and rejects damaged declared UTF-8', async()=>{
  const {decodeErpHtml}=await import('../src/utils/spreadsheet.js');
  assert.equal(decodeErpHtml(Uint8Array.of(65,177,53,37,160,150)), 'A±5%\u00a0–');
  const utf8=new TextEncoder();
  assert.equal(decodeErpHtml(utf8.encode('नमस्ते ±5%')), 'नमस्ते ±5%');
  assert.equal(decodeErpHtml(Uint8Array.of(255,254,65,0)), 'A');
  assert.throws(()=>decodeErpHtml(Uint8Array.of(...utf8.encode('<meta charset="utf-8">'),177)),/Invalid UTF-8/);
});

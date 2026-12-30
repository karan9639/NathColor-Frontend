import test from 'node:test';
import assert from 'node:assert/strict';
import {machineCount,machineStatusMetrics} from '../src/utils/machine-status.js';
import {mappingCandidates,requiredPlanFabrics,requiredFabricRows,erpFabricRecords,searchErpFabricRecords} from '../src/utils/planner-fabric-review.js';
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
test('the shortage horizon groups equivalent unmatched names by ID while preserving zero balances as matched',()=>{
  const rows=['Fine Mesh [180 GSM]','FINE MESH (180g)','FineMesh 180 G.S.M.','Mapped'].map((fabric,i)=>({
    key:'unmatched:'+i,fabric,fabricId:i===2?'B':'A',stock:i===3?0:null,lots:1,need:10}));
  const list=requiredPlanFabrics({report:{ok:true},byFabric:rows});
  assert.deepEqual(list.map(r=>[r.fabricId,r.kg,r.lots]),[['A',20,2],['B',10,1]]);
});
test('mapping review reads pending lots without including ready reservations or customer material',()=>{
  const pending=[
    {fabricId:'9',fabric:'RIB',mappingRequired:true,greigeRequiredKg:15,ref:'A',mark:'NO'},
    {fabric:'RIB',stock:'jobwork-review',ref:'B',mark:'NO'},
  ];
  const ready=[{fabricId:'9',fabric:'RIB',greigeRequiredKg:20,ref:'C',mark:'OK'}];
  assert.deepEqual(requiredFabricRows({greigeReport:{ok:true},rows:ready,pending}),
    [{fabricId:'9',fabric:'RIB',lots:1,kg:15,refs:['A']}]);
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

test('machine grids keep Hold in the batch drawer, not under every batch card', async()=>{
  const {readFile}=await import('node:fs/promises');
  const views=await readFile(new URL('../src/planner/views.js',import.meta.url),'utf8');
  // LotHold appears only in the drawer (issued lot) - never as a grid cell control
  assert.equal((views.match(/i\(LotHold,/g)||[]).length,1);
  assert.doesNotMatch(views,/controls:\s*p\.role==="planner"|controls:v\.canHold/);
  // One Hold in the drawer: the lot or its orders are chosen in the dialog.
  assert.doesNotMatch(views,/"Hold these orders"|"Hold batch"/);
});

test('greige workbook exports every alias once and re-import only adds new ERP aliases',async()=>{
  const {greigeWorkbookSheets,mappingAdditions,masterIdOf}=await import('../src/utils/greige-workbook.js');
  const mappings=[
    {sourceUnit:'U-2',FabricName:'Micro Lycra 190 GSM',FabricId:'',ERP_Name:'MICRO LYCRA 180',approvedAliases:['MICRO LYCRA 180 GSM'],spec:{gsm:190},currentStock:400,uom:'KGS',stockAsOf:'2026-12-21'},
    {sourceUnit:'U-2',FabricName:'Zero Mesh',FabricId:'Z-1',ERP_Name:'',approvedAliases:[],currentStock:0,uom:'KGS',stockAsOf:'2026-12-21'},
    {sourceUnit:'U-3',FabricName:'Nylon Brush',FabricId:'',ERP_Name:'',currentStock:1093.6,uom:'KGS',stockAsOf:'2026-12-15'},
  ];
  const sheets=greigeWorkbookSheets({mappings,erpRecords:[{FabricName:'MICRO LYCRA 180',spec:{gsm:180}},{FabricName:'NEW ERP MESH',FabricId:'E9'}],
    commitments:[{fabric:'Micro Lycra 190 GSM',reservedKg:100,availableKg:300}]});
  assert.deepEqual(Object.keys(sheets),['Fabric Master','Fabric Mapping','U-2 Stock','U-3 Stock','Unmapped Fabrics']);
  const map=sheets['Fabric Mapping'].slice(1);
  assert.equal(map.filter(r=>r[0]==='U2:Micro Lycra 190 GSM').length,3); // stock row + ERP name + alias
  assert.equal(masterIdOf(mappings[1]),'U2:Z-1');
  const u2=sheets['U-2 Stock'].slice(1).find(r=>r[2]==='Micro Lycra 190 GSM');
  assert.deepEqual([u2[4],u2[6],u2[7],u2[8]],[400,100,300,'2026-12-21']); // physical, reserved, available, date stay separate
  assert.ok(sheets['Unmapped Fabrics'].some(r=>r[3]==='NEW ERP MESH'));
  // Re-import: the exported sheet changes nothing; a typed row for a zero-stock fabric is an addition; an unknown master is reported.
  assert.equal(mappingAdditions(sheets['Fabric Mapping'],mappings).additions.length,0);
  const edited=[...sheets['Fabric Mapping'],['U2:Z-1','ERP','E9','NEW ERP MESH','','',''],['U2:NOPE','ERP','','X','','','']];
  const plan=mappingAdditions(edited,mappings);
  assert.deepEqual(plan.additions.map(a=>[masterIdOf(a.stock),a.names.map(n=>n.name)]),[['U2:Z-1',['NEW ERP MESH']]]);
  assert.equal(plan.skipped.length,1);
});

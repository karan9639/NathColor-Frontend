import assert from 'node:assert/strict';
import test from 'node:test';
import {filterGreigeRows, summarizeGreige, unifiedGreigeRows} from '../src/utils/unified-greige.js';

test('balances kept from an earlier report are never shown as current stock', () => {
  const rows = unifiedGreigeRows([{fabricName:'A', uom:'KGS', currentStock:10}, {fabricName:'B', uom:'KGS', currentStock:90, retainedStock:true}], []);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'all').map(row => row.fabricName), ['A']);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'positive').map(row => row.fabricName), ['A']);
  assert.deepEqual(filterGreigeRows(rows, 'all', 'retained').map(row => row.fabricName), ['B']);
  assert.equal(summarizeGreige(filterGreigeRows(rows, 'all', 'all')).total, 10);
});

test('combined filters search approved ERP aliases without multiplying physical balances', () => {
  const item={fabricId:'F-03',fabricName:'Store Knit',currentStock:'12.75',uom:'KGS',
    erpFabricName:'Rib',approvedAliases:['Blue Mesh','Fine Mesh','Blue Mesh']};
  const rows=unifiedGreigeRows([item,{...item,fabricId:'F-04',mappingConflict:true},
    {...item,retainedStock:true}], [{itemName:'Store Knit',closing:{qtyKgs:12.75}}]);
  const options={mapping:'mapped',min:'12.75',max:'12.75',q:'f-03 knit rib blue'};
  const result=filterGreigeRows(rows,'U-2','positive',options);
  assert.equal(result.length,1);
  assert.equal(result[0].erpNames,'Rib · Blue Mesh · Fine Mesh');
  assert.equal(summarizeGreige(result).total,12.75);
  assert.equal(filterGreigeRows(rows,'U-2','positive',{...options,min:'13'}).length,0);
  const earlier=filterGreigeRows(rows,'U-2','positive',{...options,source:'earlier'});
  assert.equal(earlier.length,1);
  assert.equal(summarizeGreige(earlier).total,0);
  assert.equal(filterGreigeRows(rows,'all','positive',{mapping:'review'})[0].fabricId,'F-04');
  assert.equal(filterGreigeRows(rows,'U-3','positive',{mapping:'unmapped'}).length,1);
});

test('numeric filters keep missing measurements separate from zero and negative quantities',()=>{
  const rows=unifiedGreigeRows([],[
    {itemName:'Unknown'}, {itemName:'Zero',closing:{qty:0}},
    {itemName:'Negative',closing:{qtyKgs:'(3.5)'}},
  ]);
  const names=(status,options)=>filterGreigeRows(rows,'all',status,options).map(row=>row.fabricName);
  assert.deepEqual(names('negative'),['Negative']);
  assert.deepEqual(names('zero'),['Zero']);
  assert.deepEqual(names('all',{min:'-3.5',max:'0'}),['Negative','Zero']);
  assert.deepEqual(names('all',{max:'-3.6'}),[]);
});

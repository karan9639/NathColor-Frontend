import test from 'node:test';
import assert from 'node:assert/strict';
import * as xlsx from 'xlsx';
import {readWorkbook} from '../src/utils/excel-report.worker.js';
import {parseERPFile,withErpOccurrences} from '../src/utils/erp-file-parser.js';
import {buildWorkbook} from '../src/utils/styled-xlsx.js';

test('PO reader selects the named worksheet with spaces and keeps hidden sheets out',async()=>{
  const book=xlsx.utils.book_new();
  for (const name of ['Other',' po ','Hidden']) xlsx.utils.book_append_sheet(book,xlsx.utils.aoa_to_sheet([[name]]),name);
  const file=()=>new File([xlsx.write(book,{bookType:'xlsx',type:'array'})],'planner.xlsx');
  const def={knittingFormat:true,sheet:'PO'};
  const reader=await readWorkbook(file(),def);
  assert.deepEqual(reader.sheetRows(' po '),[[' po ']]);
  assert.deepEqual(reader.sheetRows('Other'),[]);
  xlsx.utils.book_set_sheet_visibility(book,1,1);
  await assert.rejects(parseERPFile(file(),def,{readWorkbook}),/no sheet named PO/);
});

test('occurrence counts span processing batches without changing the original report',()=>{
  const row={'Challan Number':'001','Invoice No':'20','Despatch Qty.':'15'};
  const state=new Map();
  const first=withErpOccurrences([row],state);
  const rest=withErpOccurrences([{...row,'Despatch Qty.':'20'},row],state);
  assert.deepEqual([...first,...rest].map(r=>r.__erp_occurrence),[1,1,2]);
  assert.equal(row.__erp_occurrence,undefined);
});

test('date-shaped identifiers stay text and report dates are sortable numbers',()=>{
  const columns=['orderId','manualLotNo','reportDate'].map(key=>({key,label:key}));
  const bytes=buildWorkbook({title:'ERP',columns,rows:[{orderId:'2026-12-03',manualLotNo:'0012',reportDate:'2026-12-03'}]});
  const sheet=xlsx.read(bytes,{type:'array'}).Sheets.Data;
  assert.deepEqual([sheet.A4.v,sheet.B4.v],['2026-12-03','0012']);
  assert.equal(sheet.C4.t,'n');
});

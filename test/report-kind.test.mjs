import test from 'node:test';
import assert from 'node:assert/strict';
import {assertReportKind} from '../src/utils/erp-file-parser.js';
import {IMPORTS} from '../src/constants/imports.js';

const sheet=(title,header,...rows)=>[[[title],['* COMPANY(U-2)-2026-2027'],header,...rows]];
const files={
  'orders-book':sheet('ORDER BOOK NEW REPORT',['ORDER ID','CUSTOMER NAME','ITEM NAME','DELIVERY DATE']),
  'dyeing-programs':sheet('Dyeing Schedules Status Report',['Dyeing Schedule No.','Order ID','Customer Name','Item Name','Job card No.','Manual Lot No.']),
  'job-cards-opening':sheet('Open Job Card Report',['ORDER ID','JOB CARD NO.','MANUAL LOT NO.','CUSTOMER NAME','ITEM NAME']),
  'job-cards-closing':sheet('Closed Job Card Report',['ORDER ID','JOB CARD NO.','MANUAL LOT NO.','JOB CARD CLOSED DATE','CUSTOMER NAME','ITEM NAME']),
  dispatch:sheet('Despatch Details Report',['Challan Number','Invoice No','Despatch Qty.']),
  pendency:sheet('Customer Wise Order Pendency',['Order ID','Customer Name','Item Name','Despatch Quantity','Balance Quantity']),
};

test('a report uploaded under another import is refused by its printed title and named',()=>{
  for(const kind of ['orders-book','dyeing-programs','job-cards-opening','job-cards-closing','dispatch','recipes','yarn-stock','greige-stock-u2','greige-stock-u3'])
    for(const [name,tables] of Object.entries(files)){
      const check=()=>assertReportKind(tables,IMPORTS[kind]);
      if(name===kind)assert.doesNotThrow(check,kind);
      else assert.throws(check,/^Error: This file is the .+ report\. Upload it under Imports/,`${name} under ${kind}`);
    }
});

test('without a title, columns of another report still protect the Order Book and Open Job Cards',()=>{
  const bare=name=>[[files[name][0][2]]];
  for(const kind of ['orders-book','job-cards-opening']){
    assert.doesNotThrow(()=>assertReportKind(bare(kind),IMPORTS[kind]));
    for(const name of ['pendency','dyeing-programs','job-cards-closing'])
      assert.throws(()=>assertReportKind(bare(name),IMPORTS[kind]),/This file is the/,`${name} under ${kind}`);
  }
});

test('a customer or item called like a report does not refuse the file',()=>{
  const [table]=files['orders-book'];
  assert.doesNotThrow(()=>assertReportKind([[...table,['1','ORDER BOOK TRADERS','CLOSED JOB CARD FABRIC','2026-12-30']]],IMPORTS['orders-book']));
  assert.doesNotThrow(()=>assertReportKind([[...table,['1','CLOSED JOB CARD LTD','KNIT','2026-12-30']]],IMPORTS['orders-book']));
});

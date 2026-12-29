import { parseStockNumber } from './stock-number.js';
// U-2 stock register and legacy two-column uploads share one canonical payload.
const key = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
export const cleanMappingName = value => {
  const s = clean(value);
  return /^(?:NA|N\/A|NIL|NONE|NULL|0|-+|#.*)$/i.test(s) ? '' : s;
};
const totalName = name => /^(?:ZZ\.?\s*)?(?:GRAND\s+)?(?:SUB\s*)?TOTAL(?:\s+STOCK)?\s*[:.]?$/i.test(name);
const numeric = parseStockNumber;
const kgStockFields = ['currentstockkg','currentstockkgs','currentstockkilograms','stockkg','stockkgs'];
const stockField = headings => [...kgStockFields,'currentstock'].find(k=>headings.includes(k));
export function confirmMissingStockKg(rows, confirmed) {
  return rows.map(row => confirmed === true && !clean(row.uom) ? {...row,uom:'KGS'} : row);
}
export function normalizeU2Rows(records) {
  const rows = [], errors = [];
  records.forEach((row, index) => {
    const fields = Object.fromEntries(Object.entries(row ?? {}).map(([k,v]) => [key(k),v]));
    const fabricName = clean(fields.fabricname ?? fields.itemname ?? fields.fabric ?? fields.item);
    const fabricId = cleanMappingName(fields.fabricid) || cleanMappingName(fields.itemid) ||
      cleanMappingName(fields.itemcode) || cleanMappingName(fields.fabriccode);
    if (totalName(fabricName)) return;
    const kgField = kgStockFields.find(k=>Object.hasOwn(fields,k));
    const currentStock = numeric(kgField ? fields[kgField] : (fields.currentstock ?? fields.stock ?? fields.closingqty ?? fields.quantity ?? fields.qty));
    if (!fabricName || !Number.isFinite(currentStock)) {
      errors.push(`Data row ${index + 1}: fabric name and numeric Current Stock are required.`); return;
    }
    const printedUom = clean(fields.uom || fields.unitofmeasure || fields.unitofmeasurement).toUpperCase();
    if (kgField && printedUom && !/^(KGS?\.?|KILOGRAMS?)$/.test(printedUom)) { errors.push(`Data row ${index + 1}: KG stock heading conflicts with UOM ${printedUom}.`); return; }
    const uom = printedUom || (kgField ? 'KGS' : '');
    const dimensions={};
    for(const [field,raw] of [['gsm',fields.gsm || fields.fabricgsm],['width',fields.widthmm || fields.fabricwidthmm || fields.width || fields.fabricwidth]]) {
      const printed=clean(raw);
      if(!printed || printed==='0') continue;
      const number=numeric(printed.replace(field==='gsm'?/\s*G\.?\s*S\.?\s*M\.?$/i:/\s*MM$/i,''));
      if(!Number.isFinite(number) || number<=0) {
        errors.push('Data row '+(index+1)+': invalid '+(field==='gsm'?'GSM':'width in mm')+'.');return;
      }
      dimensions[field]=number;
    }
    rows.push({ fabricName, ...dimensions, ...(fabricId ? {fabricId} : {}), currentStock, ...(uom ? {uom} : {}), erpFabricName: cleanMappingName(fields.erpfabricname ?? fields.erpname), unit3Name: cleanMappingName(fields.unit3name) });
  });
  return {rows, errors};
}
export function readU2StockTable(tables, names = [], sheetInfo = []) {
  const candidates = [];
  for (const [i, table] of tables.entries()) {
    if (sheetInfo[i]?.hidden) continue;
    const header = table.findIndex(row => row.some(v => key(v) === 'fabricname') && stockField(row.map(key)));
    if (header < 0) continue;
    const headings = table[header].map(key);
    candidates.push({table, header, headings, index:i, name:names[i], info:sheetInfo[i], priority: (String(names[i]).trim().toUpperCase() === 'SUMMARY' ? 10 : 0) + (headings.includes('erpfabricname') ? 1 : 0)});
  }
  candidates.sort((a,b) => b.priority-a.priority);
  if (!candidates.length) throw new Error('U-2 stock requires Fabric Name and Current Stock columns.');
  if (candidates.length > 1 && candidates[0].priority === candidates[1].priority) throw new Error('Multiple U-2 stock sheets found. Keep one stock summary to avoid importing the wrong snapshot.');
  const {table, header, headings, index, name, info} = candidates[0];
  const column = field => headings.indexOf(field);
  const stockKey=stockField(headings);
  const fabricIdKey = ['fabricid','itemid','itemcode','fabriccode'].find(k => headings.includes(k));
  const cols = ['fabricname',stockKey,'gsm','fabricgsm','widthmm','fabricwidthmm','width','fabricwidth','erpfabricname','unit3name','uom','unitofmeasure','unitofmeasurement',...(fabricIdKey ? [fabricIdKey] : [])];
  const records = [], sourceRows = [], warnings = [], detail = [];
  let declaredTotal = null, totalIndex = -1;
  const rowNumber = i => i + (info?.startRow ?? 0) + 1;
  for (let i = header+1; i < table.length; i++) {
    const row = table[i] ?? [];
    const item = Object.fromEntries(cols.map(c => [c, column(c) < 0 ? '' : row[column(c)]]));
    if (fabricIdKey) item.fabricid = item[fabricIdKey];
    if (totalName(clean(item.fabricname))) {
      if (!/^SUB/i.test(clean(item.fabricname))) {
        if (declaredTotal !== null) throw new Error('Multiple stock total rows found.');
        totalIndex = i;
        declaredTotal = numeric(item[stockKey]);
        if (!Number.isFinite(declaredTotal)) throw new Error('Invalid stock total in worksheet.');
      }
      continue;
    }
    if (!Object.values(item).some(v => clean(v))) continue;
    const fabric = clean(item.fabricname);
    const qty = numeric(item[stockKey]);
    // An unidentified positive balance cannot be allocated to any fabric. Exclude
    // it explicitly; never discard an unknown negative adjustment or bad quantity.
    if (!fabric && Number.isFinite(qty) && qty >= 0 && !cleanMappingName(item.erpfabricname) && !cleanMappingName(item.unit3name)) {
      detail.push({index:i, qty, excluded:true});
      warnings.push(`Row ${rowNumber(i)}: missing fabric name. Excluded source quantity ${qty.toLocaleString('en-IN',{maximumFractionDigits:3})}.`);
      continue;
    }
    records.push(item);
    sourceRows.push(rowNumber(i));
    detail.push({index:i, qty, excluded:false});
  }
  const result = normalizeU2Rows(records);
  if (result.errors.length) throw new Error(result.errors.slice(0,5).map(e => e.replace(/Data row (\d+)/, (_, i) => `Worksheet row ${sourceRows[Number(i)-1]}`)).join(' '));
  if (!result.rows.length) throw new Error('No U-2 stock fabrics found.');
  const detailTotal = detail.reduce((s,r)=>s+r.qty,0);
  let omitted = 0;
  if (declaredTotal !== null && Math.abs(detailTotal-declaredTotal)>0.05) {
    // Only accept an incorrect total when the actual SUM formula proves that
    // trailing detail rows were omitted and its cached total agrees with that range.
    const col = column(stockKey);
    const formula = info?.formulaAt?.(totalIndex,col) ?? '';
    const address = info?.addressAt?.(header+1,col) ?? '';
    const expected = address.match(/^([A-Z]+)(\d+)$/i);
    const range = formula.match(/^=?SUM\(\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)\)$/i);
    const end = range ? Number(range[4]) : 0;
    const missed = detail.filter(r=>rowNumber(r.index)>end);
    const covered = detail.filter(r=>rowNumber(r.index)<=end).reduce((s,r)=>s+r.qty,0);
    const proved = expected && range && range[1].toUpperCase()===expected[1].toUpperCase() && range[3].toUpperCase()===expected[1].toUpperCase() && Number(range[2])===Number(expected[2]) && end>=Number(expected[2]) && end<rowNumber(totalIndex)-1 && missed.length && missed.every(r=>r.index<totalIndex && !r.excluded) && Math.abs(covered-declaredTotal)<=0.05;
    if (!proved) throw new Error('Current Stock sum does not match the worksheet total. Recalculate and save the workbook before importing.');
    omitted = Math.round(missed.reduce((s,r)=>s+r.qty,0)*1000)/1000;
    warnings.push(`Row ${rowNumber(totalIndex)}: total formula omits ${missed.length} detail row(s) with source quantity ${omitted.toLocaleString('en-IN',{maximumFractionDigits:3})}. All named detail rows are included.`);
  }
  const sum = list => Math.round(list.reduce((s,r)=>s+r.qty,0)*1000)/1000;
  return {rows:result.rows, sheetName:name, tableIndex:index, warnings,
    stockTotal:declaredTotal === null ? null : {printed:declaredTotal, excluded:sum(detail.filter(r=>r.excluded)), omitted}};
}

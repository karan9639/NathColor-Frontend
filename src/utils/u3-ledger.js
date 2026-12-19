/** Parser for the real 14-column ERP U-1 greige ledger (shown as U-3 in NathColor). */
import { asText, excelDate, headerKey } from './import-mappers.js';
import { parseStockNumber } from './stock-number.js';
const same = (a,b) => headerKey(a) === headerKey(b);
const fabricIdHeaders = new Set(['fabricid','itemid','fabriccode','itemcode']);
const measuredAt = (cells, i, rowNo, title) => {
  const value = cells[i];
  if (value === undefined || value === null || asText(value) === '' || asText(value) === '-') throw new Error(`ERP row ${rowNo}: blank ${title}. The ERP prints 0 for zero stock; export the complete ledger again.`);
  return numberAt(cells, i, rowNo, title);
};
const numberAt = (cells, i, rowNo, title) => {
  const value = cells[i];
  if (value === undefined || value === null || asText(value) === '' || asText(value) === '-') return 0;
  const n = parseStockNumber(value);
  if (!Number.isFinite(n)) throw new Error(`ERP row ${rowNo}: invalid ${title}: ${value}`);
  return n;
};
const dateAt = (cells, i, rowNo) => {
  const value = cells[i];
  if (value === undefined || value === null || !asText(value) || asText(value) === '-') return null;
  const parsed = excelDate(value);
  if (!parsed) throw new Error(`ERP row ${rowNo}: invalid date ${value}`);
  return parsed;
};
export function normalizeU3GreigeSheet(table) {
  if (!Array.isArray(table) || !table.length) throw new Error('Greige U-1 ledger workbook is empty');
  // Two verified exports of this same ERP ledger use different merged-header anchors:
  // 256947.xlsx places the Closing heading in I, while 295.xlsx places it in J.
  // Importantly, the actual 14-column data schema does NOT move: Closing Qty
  // and Closing Qty Kgs still occupy I and J in both exports.
  const isLedgerHeader = (r) => Array.isArray(r)
    && same(r[0], 'Item Name')
    && same(r[1], 'UOM')
    && same(r[4], 'Receipt')
    && same(r[7], 'Issue')
    && (same(r[8], 'Closing') || same(r[9], 'Closing'));
  const headerIndex = table.findIndex(isLedgerHeader);
  if (headerIndex < 0) throw new Error('Expected ERP stock ledger headers: Item Name (A), UOM (B), Receipt (E), Issue (H), Closing (I or J).');
  const sub = table[headerIndex + 2] ?? [];
  if (!same(sub[4], 'Qty') || !same(sub[5], 'Qty Kgs') || !same(sub[6], 'Qty') || !same(sub[7], 'Qty Kgs') || !same(sub[8], 'Qty') || !same(sub[9], 'Qty Kgs') || !same(sub[10], 'Date') || !same(sub[11], 'Qty Kgs') || !same(sub[12], 'Date') || !same(sub[13], 'Qty Kgs')) {
    throw new Error('Unexpected U-1 ledger subheaders. Expected Receipt Qty/Kgs (E-F), Issue Qty/Kgs (G-H), Closing Qty/Kgs (I-J), Last Received Date/Kgs (K-L) and Last Issue Date/Kgs (M-N).');
  }
  const fabricIdColumn=table.slice(headerIndex,headerIndex+3).flatMap(row=>(row||[]).map((value,index)=>({key:headerKey(value),index})))
    .find(cell=>cell.index>=14&&fabricIdHeaders.has(cell.key))?.index;
  const out=[];const identities=new Map();const skipped=[];
  table.forEach((r,idx)=>{
    if(idx<=headerIndex+2 || !Array.isArray(r))return;
    const name=asText(r[0]),uom=asText(r[1]).toUpperCase();
    if(!name) return;
    // ERP repeats report title + headers on every printed page and has a Total footer.
    if (/^(stock ledger|item name|total\b|page \d+\b)/i.test(name) || !uom && !r.slice(2,14).some(v=> typeof v==='number')) {skipped.push(idx+1);return;}
    if(!/^(KGS?|KG\.?|MTRS?|METERS?|PCS|YRD|YARDS?|NOS?)$/i.test(uom)) {
      throw new Error(`ERP row ${idx+1}: unknown UOM ${JSON.stringify(uom)} for ${name}; check the report instead of importing zero stock.`);
    }
    const doc={ itemName:name,uom,...(fabricIdColumn!==undefined&&asText(r[fabricIdColumn])?{fabricId:asText(r[fabricIdColumn])}:{}),
      opening:{qty:numberAt(r,2,idx+1,'Opening Qty'),qtyKgs:numberAt(r,3,idx+1,'Opening Kgs')},
      receipt:{qty:numberAt(r,4,idx+1,'Receipt Qty'),qtyKgs:numberAt(r,5,idx+1,'Receipt Kgs')},
      issue:{qty:numberAt(r,6,idx+1,'Issue Qty'),qtyKgs:numberAt(r,7,idx+1,'Issue Kgs')},
      // The ERP prints 0 explicitly; a blank closing balance on an item row is not a zero stock.
      closing:{qty:measuredAt(r,8,idx+1,'Closing Qty'),qtyKgs:measuredAt(r,9,idx+1,'Closing Kgs')},
      lastReceived:{date:dateAt(r,10,idx+1),qtyKgs:numberAt(r,11,idx+1,'Last Received Kgs')},
      lastIssue:{date:dateAt(r,12,idx+1),qtyKgs:numberAt(r,13,idx+1,'Last Issue Kgs')}
    };
    const key=`${name.trim().replace(/\s+/g,' ').toUpperCase()}|${uom}`;
    if (identities.has(key)) {
      const prior=identities.get(key);
      if(JSON.stringify(prior.doc)===JSON.stringify(doc)){skipped.push(idx+1);return;}
      throw new Error(`ERP row ${idx+1}: ${name} / ${uom} conflicts with ERP row ${prior.row}; verify item identity and amounts.`);
    }
    identities.set(key,{doc,row:idx+1});out.push(doc);
  });
  if(!out.length)throw new Error('No real stock ledger rows found after skipping repeated page headers');
  checkLedgerComplete(table, out);
  return out;
}

// The ERP prints "Page n of m" on every page and one "Total:" row at the end. When they are in the
// file, all pages must be present and the items must add up to the printed closing stock.
function checkLedgerComplete(table, rows) {
  const pages = new Set();
  let expected = 0, total = null;
  for (const row of table) {
    if (!Array.isArray(row)) continue;
    const marker = /\bPage\s+(\d+)\s+of\s+(\d+)\b/i.exec(row.map(asText).join(' '));
    if (marker) {
      const count = Number(marker[2]);
      if (expected && expected !== count) throw new Error('Pages from two different U-3 stock reports are mixed in this file. Export one complete report again.');
      expected = count;
      pages.add(Number(marker[1]));
    }
    if ([row[0], row[1]].some(value => /^(grand\s+)?total\s*:?$/i.test(asText(value)))) total = row;
  }
  const missing = Array.from({ length: expected }, (_, i) => i + 1).filter(page => !pages.has(page));
  if (missing.length) throw new Error(`U-3 stock report pages are missing: ${missing.slice(0, 10).join(', ')} of ${expected}. Export the complete report again.`);
  if (expected && !total) throw new Error('The U-3 stock report Total row is missing. Export the complete report again.');
  if (!total) return;
  for (const [label, index, field] of [['Closing Qty', 8, 'qty'], ['Closing Qty Kgs', 9, 'qtyKgs']]) {
    const printed = parseStockNumber(total[index]);
    if (!Number.isFinite(printed)) continue;
    const sum = round3(rows.reduce((s, r) => s + r.closing[field], 0));
    if (Math.abs(sum - printed) > 0.05) throw new Error(`U-3 stock ${label} total does not match: the items add up to ${sum} but the report prints ${printed}. The file is incomplete or changed. Export it again.`);
  }
}

// ---------------------------------------------------------------------------------------------
// U-1/U-3 "STOCK DETAIL REPORT": one line per greige roll in stock (verified on U3 stock.xls).
// Columns are located by heading, never by position. Page title/heading rows repeat on every
// printed page; the last page ends with "Total : <Qty> <Qty Kgs>".
//
// Dates: the legacy XLS stores day<=12 dates with day and month exchanged under an mm/dd/yy
// format, so the stored serial is wrong while the printed text is right. Every printed date in
// the report is dd/mm/yy (verified for all 7,419 rolls); only printed text is accepted here.
//
// The ERP truncates a long Lot No on the last line of a page and prints the remainder as a
// quantity-less line (same Item Name, no Book No/Qty/Roll) directly under the next page's
// headings. That remainder is joined back to the roll it belongs to.
const DETAIL_HEADINGS = ['Book No', 'Book Date', 'Item Name', 'UOM', 'Width', 'GSM', 'Machine no', 'Date Of Manufacturing', 'Lot No', 'Qty', 'Qty Kgs', 'Roll No'];
const KNOWN_UOM = /^(KGS?|KG\.?|MTRS?|METERS?|PCS|YRD|YARDS?|NOS?)$/i;
const detailColumns = row => {
  if (!Array.isArray(row)) return null;
  const at = {};
  for (const heading of DETAIL_HEADINGS) {
    const found = row.reduce((list, cell, i) => same(cell, heading) ? [...list, i] : list, []);
    if (found.length !== 1) return null;
    at[heading] = found[0];
  }
  at.fabricId = row.findIndex(cell => fabricIdHeaders.has(headerKey(cell)));
  return at;
};
export const isU3StockDetail = table => Array.isArray(table) && table.some(row => detailColumns(row));
const printedDay = (value, rowNo, title) => {
  if (typeof value === 'number' || value instanceof Date) {
    throw new Error(`ERP row ${rowNo}: ${title} is a stored date value, not printed text. This ERP export stores some dates with day and month exchanged; upload the original report so the printed date is read.`);
  }
  const text = asText(value);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);
  if (!m) throw new Error(`ERP row ${rowNo}: invalid ${title} ${JSON.stringify(text)} (expected dd/mm/yy)`);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const iso = `${year}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(parsed.valueOf()) || !parsed.toISOString().startsWith(iso)) throw new Error(`ERP row ${rowNo}: invalid ${title} ${JSON.stringify(text)}`);
  return iso;
};
const dottedDay = text => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
  if (!m) return '';
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const day = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(day.valueOf()) && day.toISOString().startsWith(iso) ? iso : '';
};
const positive = (value, rowNo, title) => {
  const n = parseStockNumber(typeof value === 'string' ? value.trim() : value);
  if (!Number.isFinite(n)) throw new Error(`ERP row ${rowNo}: invalid ${title} ${JSON.stringify(asText(value))}`);
  if (n <= 0) throw new Error(`ERP row ${rowNo}: ${title} must be greater than zero for a roll in stock (found ${n})`);
  return n;
};
const optionalMeasure = (value, rowNo, title) => {
  if (asText(value) === '') return null;
  const n = parseStockNumber(typeof value === 'string' ? value.trim() : value);
  if (!Number.isFinite(n) || n < 0) throw new Error(`ERP row ${rowNo}: invalid ${title} ${JSON.stringify(asText(value))}`);
  return n;
};
const round3 = n => Math.round(n * 1000) / 1000;
const nameKey = name => name.trim().replace(/\s+/g, ' ').toUpperCase();

/** Parse the roll-level STOCK DETAIL REPORT. Returns one stock row per item and UOM, carrying every roll. */
export function normalizeU3StockDetail(table) {
  if (!Array.isArray(table) || !table.length) throw new Error('Greige U-1 stock detail report is empty');
  const headerIndex = table.findIndex(row => detailColumns(row));
  if (headerIndex < 0) throw new Error(`Expected STOCK DETAIL REPORT headings: ${DETAIL_HEADINGS.join(', ')}.`);
  let col = detailColumns(table[headerIndex]);
  const cell = (row, heading) => row[col[heading]];
  let coverage = null, totalPages = null, printedTotal = null;
  const pages = new Map();
  let waitingForHeader = false, canContinueLot = false;
  const rolls = [], byRoll = new Map(), continuations = [], warnings = [];
  const pageHead = (row, idx) => {
    if (asText(cell(row, 'Roll No')) || asText(cell(row, 'Book No')) && /^\d+$/.test(asText(cell(row, 'Book No')))) return false;
    const texts = row.map(asText).filter(Boolean);
    const joined = texts.join(' ');
    const period = /STOCK DETAIL REPORT\s*-\s*FROM\s+(\d{2}\.\d{2}\.\d{4})\s+TO\s+(\d{2}\.\d{2}\.\d{4})/i.exec(joined);
    if (period) {
      const next = { fromDate: dottedDay(period[1]), toDate: dottedDay(period[2]) };
      if (!next.fromDate || !next.toDate || next.fromDate > next.toDate) throw new Error(`ERP row ${idx + 1}: unreadable report period ${period[0]}`);
      if (coverage && (coverage.fromDate !== next.fromDate || coverage.toDate !== next.toDate)) throw new Error(`ERP row ${idx + 1}: report period changes inside the file; upload one complete report.`);
      coverage = next;
      return true;
    }
    const page = /\bPage\s+(\d+)\s+of\s+(\d+)\b/i.exec(joined);
    if (page) {
      const [n, of] = [Number(page[1]), Number(page[2])];
      if (printedTotal || waitingForHeader || !Number.isSafeInteger(of) || !Number.isSafeInteger(n) || n < 1 || n > of || of > table.length) {
        throw new Error(`ERP row ${idx + 1}: invalid page ${n} of ${of}; export the complete report again.`);
      }
      if (totalPages !== null && totalPages !== of) throw new Error(`ERP row ${idx + 1}: page count changes inside the file (${totalPages} and ${of}); upload one complete report.`);
      totalPages = of;
      if (pages.has(n)) throw new Error(`ERP row ${idx + 1}: page ${n} of ${of} appears twice; upload one complete report.`);
      if (pages.size && n < [...pages.keys()].at(-1)) throw new Error(`ERP row ${idx + 1}: page ${n} is out of order.`);
      pages.set(n, idx + 1);
      waitingForHeader = true;
      return true;
    }
    return false;
  };
  for (let idx = 0; idx < table.length; idx++) {
    const row = table[idx];
    if (!Array.isArray(row) || !row.some(v => asText(v) !== '')) continue;
    if (pageHead(row, idx)) continue;
    if (idx < headerIndex) continue;
    const heading = detailColumns(row);
    if (heading) {
      col = heading;
      canContinueLot = waitingForHeader;
      waitingForHeader = false;
      continue;
    }
    const rowNo = idx + 1;
    if (waitingForHeader) throw new Error(`ERP row ${rowNo}: stock headings are missing after the page marker.`);
    const lotText = asText(cell(row, 'Lot No'));
    if (/^total\s*:?$/i.test(lotText) || /^total\s*:?$/i.test(asText(row[0]))) {
      if (printedTotal) throw new Error(`ERP row ${rowNo}: second Total row; upload one complete report.`);
      printedTotal = { qty: parseStockNumber(asText(cell(row, 'Qty'))), qtyKgs: parseStockNumber(asText(cell(row, 'Qty Kgs'))), row: rowNo };
      if (!Number.isFinite(printedTotal.qty) || !Number.isFinite(printedTotal.qtyKgs)) throw new Error(`ERP row ${rowNo}: unreadable report Total`);
      continue;
    }
    if (printedTotal) throw new Error(`ERP row ${rowNo}: stock lines after the report Total; upload one complete report.`);
    const itemName = asText(cell(row, 'Item Name'));
    const bookNo = asText(cell(row, 'Book No')), rollNo = asText(cell(row, 'Roll No'));
    const qtyText = asText(cell(row, 'Qty')), kgText = asText(cell(row, 'Qty Kgs')), uomText = asText(cell(row, 'UOM'));
    if (!bookNo && !rollNo && !qtyText && !kgText && !uomText && itemName && lotText) {
      // Lot No remainder printed under the next page's headings.
      const last = rolls.at(-1);
      if (!canContinueLot || !last || nameKey(last.itemName) !== nameKey(itemName)) {
        throw new Error(`ERP row ${rowNo}: line without Book No, Qty or Roll No (${itemName} / ${lotText}) does not continue the previous roll; check the report.`);
      }
      last.lotNo = `${last.lotNo} ${lotText}`.replace(/\s+/g, ' ').trim();
      canContinueLot = false;
      continuations.push({ row: rowNo, rollNo: last.rollNo, lotNo: last.lotNo });
      continue;
    }
    if (!itemName) throw new Error(`ERP row ${rowNo}: missing Item Name`);
    if (!bookNo) throw new Error(`ERP row ${rowNo}: missing Book No for ${itemName}`);
    if (!rollNo) throw new Error(`ERP row ${rowNo}: missing Roll No for ${itemName}`);
    const uom = uomText.toUpperCase();
    if (!KNOWN_UOM.test(uom)) throw new Error(`ERP row ${rowNo}: unknown UOM ${JSON.stringify(uom)} for ${itemName}; check the report instead of importing it.`);
    const roll = {
      rollNo, bookNo, bookDate: printedDay(cell(row, 'Book Date'), rowNo, 'Book Date'), itemName, uom,
      fabricId: asText(cell(row, 'fabricId')),
      width: optionalMeasure(cell(row, 'Width'), rowNo, 'Width'), gsm: optionalMeasure(cell(row, 'GSM'), rowNo, 'GSM'),
      machineNo: asText(cell(row, 'Machine no')),
      manufacturedOn: asText(cell(row, 'Date Of Manufacturing')) ? printedDay(cell(row, 'Date Of Manufacturing'), rowNo, 'Date Of Manufacturing') : null,
      lotNo: lotText, qty: positive(cell(row, 'Qty'), rowNo, 'Qty'), qtyKgs: positive(cell(row, 'Qty Kgs'), rowNo, 'Qty Kgs'), row: rowNo,
    };
    const prior = byRoll.get(rollNo.toUpperCase());
    if (prior) throw new Error(`ERP row ${rowNo}: Roll No ${rollNo} also appears on ERP row ${prior.row}; a roll can be in stock only once.`);
    byRoll.set(rollNo.toUpperCase(), roll);
    rolls.push(roll);
    canContinueLot = false;
  }
  if (!rolls.length) throw new Error('No greige rolls found in the STOCK DETAIL REPORT.');
  if (!printedTotal) throw new Error('The report Total row is missing. Export the complete STOCK DETAIL REPORT (all pages) again.');
  if (!coverage) throw new Error('The stock report period is missing. Export the original report again.');
  if (totalPages === null) throw new Error('The stock report page markers are missing. Export all original pages again.');
  const missing = Array.from({ length: totalPages }, (_, i) => i + 1).filter(n => !pages.has(n));
  if (missing.length) throw new Error(`Report pages missing: ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '…' : ''} of ${totalPages}. Export the complete report again.`);
  const sumQty = round3(rolls.reduce((s, r) => s + r.qty, 0)), sumKgs = round3(rolls.reduce((s, r) => s + r.qtyKgs, 0));
  if (Math.abs(sumQty - printedTotal.qty) > 0.005 || Math.abs(sumKgs - printedTotal.qtyKgs) > 0.005) {
    throw new Error(`Roll lines total ${sumQty} Qty / ${sumKgs} Kgs but the report prints ${printedTotal.qty} / ${printedTotal.qtyKgs}. The file is incomplete or altered; export it again.`);
  }
  if (coverage) for (const r of rolls) {
    if (r.bookDate < coverage.fromDate || r.bookDate > coverage.toDate) throw new Error(`ERP row ${r.row}: Book Date ${r.bookDate} is outside the report period ${coverage.fromDate} to ${coverage.toDate}.`);
  }
  const items = new Map();
  for (const r of rolls) {
    const key = `${nameKey(r.itemName)}|${r.uom}`;
    const item = items.get(key) || items.set(key, { itemName: r.itemName.replace(/\s+/g, ' ').trim(), uom: r.uom, lines: [] }).get(key);
    if (r.fabricId && item.fabricId && nameKey(r.fabricId)!==nameKey(item.fabricId))
      throw new Error(`ERP row ${r.row}: conflicting Fabric IDs for ${r.itemName} / ${r.uom}.`);
    if (r.fabricId && !item.fabricId) item.fabricId = r.fabricId;
    item.lines.push(r);
  }
  const rows = [...items.values()].map(({ itemName, uom, fabricId, lines }) => {
    const dates = lines.map(l => l.bookDate).sort();
    return {
      itemName, uom, ...(fabricId ? { fabricId } : {}), stockFormat: 'roll-detail',
      closing: { qty: round3(lines.reduce((s, l) => s + l.qty, 0)), qtyKgs: round3(lines.reduce((s, l) => s + l.qtyKgs, 0)) },
      rollDetail: {
        rolls: lines.length, firstReceiptDate: dates[0], lastReceiptDate: dates.at(-1),
        lines: lines.map(({ rollNo, bookNo, bookDate, width, gsm, machineNo, manufacturedOn, lotNo, qty, qtyKgs }) => ({ rollNo, bookNo, bookDate, width, gsm, machineNo, manufacturedOn, lotNo, qty, qtyKgs })),
      },
    };
  });
  const kgMismatch = rolls.filter(r => /^KG/.test(r.uom) && Math.abs(r.qty - r.qtyKgs) > 0.0005);
  if (kgMismatch.length) warnings.push(`${kgMismatch.length} KGS rolls print a Qty different from Qty Kgs (e.g. ${kgMismatch.slice(0, 3).map(r => `${r.rollNo}: ${r.qty}/${r.qtyKgs}`).join(', ')}); Qty Kgs is used as the stock weight.`);
  const lateMade = rolls.filter(r => r.manufacturedOn && r.manufacturedOn > r.bookDate);
  if (lateMade.length) warnings.push(`${lateMade.length} rolls show a manufacturing date after their Book Date (e.g. ${lateMade.slice(0, 3).map(r => r.rollNo).join(', ')}); verify these ERP entries.`);
  const oldMade = coverage ? rolls.filter(r => r.manufacturedOn && r.manufacturedOn < `${Number(coverage.fromDate.slice(0, 4)) - 5}${coverage.fromDate.slice(4)}`) : [];
  if (oldMade.length) warnings.push(`${oldMade.length} rolls show a manufacturing date more than five years before the report period (e.g. ${oldMade.slice(0, 3).map(r => `${r.rollNo}: ${r.manufacturedOn}`).join(', ')}); verify these ERP entries.`);
  if (continuations.length) warnings.push(`${continuations.length} Lot No values continued across a page break were joined to their rolls.`);
  if (coverage) warnings.push(`Report period ${coverage.fromDate} to ${coverage.toDate}: rolls booked before ${coverage.fromDate} are not part of this report.`);
  return {
    rows, warnings,
    detail: { rolls: rolls.length, items: rows.length, qty: sumQty, qtyKgs: sumKgs, printedTotal: { qty: printedTotal.qty, qtyKgs: printedTotal.qtyKgs }, pages: totalPages, coverage, continuations: continuations.length },
  };
}

/** Either verified U-1/U-3 export: the 14-column stock ledger or the roll-level STOCK DETAIL REPORT. */
export function parseU3StockTable(table) {
  if (isU3StockDetail(table)) return { format: 'roll-detail', ...normalizeU3StockDetail(table) };
  return { format: 'ledger', rows: normalizeU3GreigeSheet(table), warnings: [], detail: null };
}

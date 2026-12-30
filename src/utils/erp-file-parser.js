import { readU2StockTable } from './u2-stock-import.js';
import { dataTableRows, headerKey, extractYarnTable, extractOrderBookTable } from './import-mappers.js';
import { parseU3StockTable } from './u3-ledger.js';
import { normalizePlanningSheet } from './knitting.js';
import { printedOpeningFromDate, printedReportStamp } from './report-as-of.js';

export const FILE_EXTENSIONS = '.html,.htm,.xls,.xlsx';

export function reportHeaders(def) {
  if (def.backend === 'orderbook') return ['ORDER ID', 'CUSTOMER NAME'];
  if (def.backend === 'dyeing') return ['Dyeing Schedule No.', 'Order ID'];
  if (def.backend === 'yarn') return ['Main Group', 'Item Code', 'Item Name'];
  if (def.backend === 'greige-u2') return ['Fabric Name', 'Current Stock'];
  if (def.endpoint === '/insertJobCards') return ['ORDER ID', 'JOB CARD NO.', 'MANUAL LOT NO.'];
  if (def.endpoint === '/insertClosedJobCards') return ['ORDER ID', 'JOB CARD NO.', 'JOB CARD CLOSED DATE'];
  if (def.endpoint === '/insertDispatch') return ['Challan Number', 'Invoice No', 'Despatch Qty.'];
  if (def.endpoint === '/upload-recipe') return ['Jobcard No.', 'Manual Lot No.', 'Item Name'];
  return [];
}
// ERP reports share most of their columns (Order ID, Customer, Item), so a report chosen under the wrong import can look
// valid and overwrite lines with another report's values. The printed title, or a column only that report has, tells them apart.
const KNOWN_REPORTS = [
  { kind: 'pendency', name: 'Customer Wise Order Pendency', title: 'customerwiseorderpendency', columns: ['Despatch Quantity', 'Balance Quantity'] },
  { kind: 'dyeing', name: 'Dyeing Schedules', title: 'dyeingschedulesstatus', columns: ['Dyeing Schedule No.', 'Order ID'] },
  { kind: 'closing', name: 'Closed Job Cards', title: 'closedjobcard', columns: ['Job Card No.', 'Job Card Closed Date'] },
  { kind: 'opening', name: 'Open Job Cards', title: 'openjobcard' },
  { kind: 'orderbook', name: 'Order Book', title: 'orderbook' },
  { kind: 'dispatch', name: 'Dispatch Register', title: 'despatchdetails' },
];
const importKind = def => def.backend || { '/insertJobCards': 'opening', '/insertClosedJobCards': 'closing', '/insertDispatch': 'dispatch' }[def.endpoint] || '';
export function assertReportKind(tables, def) {
  const own = importKind(def);
  const rows = tables.slice(0, 4).flatMap(table => (table || []).slice(0, 12)).map(row => row.map(headerKey));
  // A title stands alone in its row; the same words inside a data row mean nothing.
  const known = KNOWN_REPORTS.find(({ title }) => rows.some(row => row.filter(Boolean).length <= 3 && row.some(cell => cell.startsWith(title))))
    ?? (['orderbook', 'opening'].includes(own) && KNOWN_REPORTS.find(({ columns }) => columns && rows.some(row => columns.every(name => row.includes(headerKey(name))))));
  if (known && known.kind !== own)
    throw new Error(`This file is the ${known.name} report. Upload it under Imports › ${known.name}.`);
}
export const LEGACY_RECIPE_HEADERS = ['REGNO', 'SHADE', 'QUALITY'];

export function findReportTable(tables, alternatives) {
  for (const table of tables) {
    for (const required of alternatives) {
      const idx = table.findIndex(row => required.every(label => row.some(cell => headerKey(cell) === headerKey(label))));
      if (idx !== -1) return { table, headerIndex: idx, required };
    }
  }
  throw new Error(`This ERP report does not have the required columns: ${alternatives.map(x => x.join(' / ')).join(' OR ')}`);
}

/** Stable ordinal of an EXACT duplicate row in the full ERP report, before batches are sliced.
 * Distinguishes repeated valid challan/invoice lines without using invoice number alone.
 */
export function withErpOccurrences(rows, seen = new Map()) {
  let keys = [], columns = [];
  return rows.map(row => {
    const names = Object.keys(row);
    // Most rows share one header. Rebuild on any change, including key order,
    // so ties between normalized names keep the original stable sort order.
    if (keys.length !== names.length || names.some((name, i) => name !== keys[i])) {
      keys = names;
      columns = names.filter(key => !/^__erp[_-]/i.test(key))
        .map(key => ({ key, label: headerKey(key) }))
        .sort((a, b) => a.label.localeCompare(b.label));
    }
    const fields = columns.map(({ key, label }) => [label, String(row[key] ?? '').trim()]);
    const signature = JSON.stringify(fields);
    const count = (seen.get(signature) ?? 0) + 1;
    seen.set(signature, count);
    return { ...row, __erp_occurrence: count };
  });
}

/**
 * Every importer returns { rows, reportPeriod, sheetName }.
 * A stable return shape is important: the upload page passes `rows` to
 * normalizeRecords, which expects an array (including when a file is empty).
 *
 * Recognize HTML exported by ERP even when Excel calls it .xls; recognize
 * binary .xls and zipped .xlsx by their signature instead of by their name.
 */
export async function parseERPFile(file, def, { readWorkbook, readHtmlTables, parseWorkbook }) {
  const name = String(file?.name ?? '');
  if (!/\.(?:html?|xlsx?)$/i.test(name)) {
    throw new Error('Unsupported file type. Choose an ERP .html, .htm, .xls or .xlsx file.');
  }
  if (!file || typeof file.slice !== 'function') {
    throw new Error('A readable ERP file is required.');
  }
  if (Number.isFinite(file.size) && file.size > 80 * 1024 * 1024) {
    throw new Error('ERP file exceeds 80 MB. Split or export a smaller report; no records were uploaded.');
  }
  const prefix = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  if (!prefix.length) throw new Error('The ERP file is empty.');
  const isZip = prefix[0] === 0x50 && prefix[1] === 0x4b;
  const isOle = prefix.length >= 8 && [0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1].every((byte, i) => prefix[i] === byte);
  const encoding = prefix[0] === 0xff && prefix[1] === 0xfe ? 'utf-16le'
    : prefix[0] === 0xfe && prefix[1] === 0xff ? 'utf-16be' : 'utf-8';
  let textHead = new TextDecoder(encoding, { fatal: false }).decode(prefix);
  // Strip BOM/whitespace to recognize Excel-compatible HTML exports.
  textHead = textHead.replace(/^\uFEFF/, '').replace(/\u0000/g, '').trimStart();
  const isHtml = !isZip && !isOle && /<(?:!doctype\s+html|html|head|body|table|meta)\b/i.test(textHead);
  const isXmlWorkbook = !isZip && !isOle && /<\?xml\b/i.test(textHead) && /<Workbook\b|urn:schemas-microsoft-com:office:spreadsheet/i.test(textHead);
  if (!isHtml && !isZip && !isOle && !isXmlWorkbook) {
    throw new Error('Unrecognized ERP file contents. Export a genuine Excel workbook or Excel HTML report (renaming a file does not convert it).');
  }
  let tables = [];
  let names = [];
  let sheetInfo = [];
  if (isHtml) {
    tables = await readHtmlTables(file);
    if (!Array.isArray(tables)) throw new Error('HTML report reader returned no tables. Check the ERP export.');
    names = tables.map((_,i)=>`HTML table ${i+1}`);
  } else {
    if (parseWorkbook) return parseWorkbook(file);
    const book = await readWorkbook(file, def).catch(error => {
      throw /password|encrypt/i.test(error?.message) && isOle ? error
        : new Error('This Excel file is damaged or incomplete. Export the report from the ERP again.', { cause: error });
    });
    const sheetNames = Array.isArray(book?.sheetNames) ? book.sheetNames : [];
    if (!sheetNames.length) throw new Error('The Excel workbook contains no readable worksheets.');
    if (def.knittingFormat && def.sheet && !sheetNames.some(x => x.trim().toUpperCase() === def.sheet.toUpperCase())) {
      throw new Error(`This workbook has no sheet named PO. Sheets found: ${sheetNames.slice(0, 10).join(', ')}. Choose the Unit-3 PO planner workbook.`);
    }
    names = def.knittingFormat ? sheetNames.filter(x => x.trim().toUpperCase() === def.sheet.toUpperCase()) : sheetNames;
    // Keep sheet names paired with their rows. A report may be on any worksheet;
    // never depend on a hard-coded MIX sheet except for the verified PO workflow.
    tables = names.map(sheet => book.sheetRows(sheet, def.backend === 'dyeing' || def.backend === 'greige-u2' || !!def.knittingFormat));
    if (def.backend === 'greige-u2') sheetInfo = names.map(sheet => book.sheetInfo?.(sheet));
    if (tables.some(table => !Array.isArray(table))) {
      throw new Error('Excel worksheet parser returned invalid rows. Check the ERP export.');
    }
  }
  if (!tables.length || !tables.some(t => Array.isArray(t) && t.length)) {
    throw new Error('No readable ERP table was found in the selected file.');
  }
  if (!def.knittingFormat) assertReportKind(tables, def);
  const stockReportUnit = cells => {
    const units=[...new Set(cells.flat().flatMap(value=>String(value??'').toUpperCase().match(/\(U-[123]\)/g)||[]))];
    if(units.length>1)throw new Error('The stock report contains conflicting unit headings.');
    return units[0]?.slice(1,-1)||'';
  };
  if (def.backend === 'greige-u2') {
    const parsed = readU2StockTable(tables, names, sheetInfo);
    const index=parsed.tableIndex;
    const table = tables[index] || [];
    const header = table.findIndex(row => row.some(c => /^CURRENTSTOCK/.test(headerKey(c))));
    const preamble=(isHtml?tables.slice(0,index).flat():[]).concat(table.slice(0, Math.max(0, header)));
    return {...parsed, ...printedReportStamp(preamble), reportUnit:stockReportUnit(preamble)};
  }
  if (def.backend === 'greige-u3') {
    const index = tables.findIndex(t => t.some(r => Array.isArray(r) && r.some(x => /item\s*name/i.test(String(x)))));
    const table = tables[Math.max(index, 0)];
    const preamble = (isHtml?tables.slice(0,Math.max(0,index)).flat():[]).concat(table.slice(0, Math.max(0, table.findIndex(row => row.some(c => headerKey(c) === headerKey('Item Name'))))));
    const parsed = parseU3StockTable(table);
    return { rows: parsed.rows, warnings: parsed.warnings, stockFormat: parsed.format, stockDetail: parsed.detail, sheetName: names[Math.max(index, 0)], ...printedReportStamp(preamble), reportUnit:stockReportUnit(preamble) };
  }
  if (def.knittingFormat) return { rows: normalizePlanningSheet(tables[0] || [], name), sheetName: names[0] };
  if (def.backend === 'yarn') {
    // extractYarnTable returns `records` (raw rows), not `rows`.
    // Returning its result unchanged caused undefined.forEach in normalizeYarnRecords.
    const parsed = extractYarnTable(tables, { separateHtmlHeading: isHtml });
    if (!Array.isArray(parsed?.records)) throw new Error('Yarn Stock report contains no readable item rows.');
    return { rows: parsed.records, reportPeriod: parsed.reportPeriod ?? null, sheetName: names[0] };
  }
  if (def.backend === 'orderbook') {
    const rows = extractOrderBookTable(tables);
    // Printed report date ("Date : 24-OCT-2026 03:43 PM") lets the server ignore an older report.
    const at = tables.findIndex(t => t.some(cells => ['order id','customer name','item name'].every(h => cells.some(c => String(c ?? '').trim().toLowerCase() === h))));
    const table = tables[at] ?? [];
    const headerIndex = table.findIndex(cells => cells.some(c => String(c ?? '').trim().toLowerCase() === 'order id'));
    return { rows, ...printedReportStamp(at < 0 ? [] : tables.slice(0, at).flat().concat(table.slice(0, Math.max(0, headerIndex)))) };
  }
  const headers = reportHeaders(def);
  const alternatives = def.endpoint === '/upload-recipe' ? [headers, LEGACY_RECIPE_HEADERS] : [headers];
  const found = findReportTable(tables, alternatives);
  let rows = dataTableRows(found.table.slice(found.headerIndex), found.required, Math.min(3, found.required.length));
  rows = rows.filter(row => {
    const values = Object.values(row);
    if (values.filter(x => String(x ?? '').trim()).length < 2) return false;
    const headerMatches = found.required.filter(h => String(row[h] ?? '').trim().toLowerCase() === h.toLowerCase()).length;
    if (headerMatches >= 2) return false;
    const first = String(values[0] ?? '').trim();
    return !/^(grand\s+total|subtotal|page\s+\d+)$/i.test(first);
  });
  const reportUnit = def.fullOpeningSnapshot ? [...new Set(tables.flatMap(t=>t.slice(0, t===found.table?found.headerIndex:15)).flat().flatMap(v=>String(v??'').match(/\(U-[123]\)/gi)||[]).map(v=>v.toUpperCase()))] : [];
  if(reportUnit.length>1)throw new Error('The Open Job Cards report shows more than one unit. Export a separate report for U-2.');
  const preamble = isHtml ? tables.slice(0,tables.indexOf(found.table)).flat().concat(found.table.slice(0,found.headerIndex)) : found.table.slice(0,found.headerIndex);
  // Line reports (Dispatch, Closed Job Cards, Dyeing, Recipes) also carry their printed date: the
  // server uses it so that an older report never overwrites newer data.
  return { rows, reportUnit: reportUnit[0]||'', ...printedReportStamp(preamble),
    ...(def.fullOpeningSnapshot?{reportFrom:printedOpeningFromDate(preamble)}:{}) };
}

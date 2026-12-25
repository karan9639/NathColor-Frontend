// Greige Stock workbook: Fabric Master, Fabric Mapping (one row per alias), U-2 Stock, U-3 Stock, Unmapped Fabrics.
// Re-import reads only the Fabric Mapping sheet and only ADDS ERP aliases; it never deletes, replaces or creates stock.
import { stockMatchKey } from './planner-fabric-review.js';

const unitCode = row => row.sourceUnit === 'U-3' ? 'U3' : 'U2';
/** The stable stock identity the application uses: unit + stock Fabric ID, else the stock fabric name. */
export const masterIdOf = row => unitCode(row) + ':' + String(row.FabricId || row.FabricName || '').trim();
const num = value => Number.isFinite(Number(value)) && value !== '' && value != null ? Number(value) : '';
const kg3 = value => value === '' ? '' : Math.round(Number(value) * 1000) / 1000;

export const MAPPING_HEADERS = ['Master Fabric ID', 'Source type', 'Source Fabric ID', 'Fabric name', 'GSM', 'Width (mm)', 'Mapping status'];

function erpNamesOf(row) {
  return [...new Set([row.ERP_Name, ...(row.approvedAliases || [])].filter(Boolean))];
}

/** Sheets as arrays of rows (first row = headings). commitments: U-2 availability rows (fabric, fabricId, reservedKg, availableKg). */
export function greigeWorkbookSheets({ mappings = [], erpRecords = [], commitments = [] }) {
  const reserved = new Map();
  for (const c of commitments) {
    for (const key of [c.fabricId && 'ID:' + stockMatchKey(c.fabricId), 'N:' + stockMatchKey(c.fabric)].filter(Boolean))
      if (!reserved.has(key)) reserved.set(key, c);
  }
  const commitmentOf = row => reserved.get(row.FabricId ? 'ID:' + stockMatchKey(row.FabricId) : 'N:' + stockMatchKey(row.FabricName));
  const erpSpec = new Map(erpRecords.map(r => [stockMatchKey(r.FabricName) + '|' + stockMatchKey(r.FabricId || ''), r]));
  const erpByName = new Map(erpRecords.map(r => [stockMatchKey(r.FabricName), r]));
  const mapped = new Set();

  const master = [['Master Fabric ID', 'Unit', 'Stock Fabric ID', 'Stock fabric name', 'GSM', 'Width (mm)', 'ERP names', 'Mapping status',
    'Physical KG', 'Reserved KG', 'Available KG', 'UOM', 'Report date']];
  const mapping = [MAPPING_HEADERS];
  const u2 = [['Master Fabric ID', 'Stock Fabric ID', 'Stock fabric name', 'ERP names', 'Physical stock', 'UOM', 'Reserved KG', 'Available KG', 'Report date', 'Kept from earlier report']];
  const u3 = [['Master Fabric ID', 'Stock Fabric ID', 'Stock fabric name', 'ERP names', 'Physical stock', 'UOM', 'Report date']];
  const unmappedStock = [];

  for (const row of mappings) {
    const id = masterIdOf(row), names = erpNamesOf(row);
    const status = row.mappingConflict ? 'Check mapping' : names.length ? 'Mapped' : 'Unmapped';
    const physical = row.retainedStock ? '' : num(row.currentStock);
    const c = row.sourceUnit === 'U-2' ? commitmentOf(row) : null;
    const reservedKg = c ? kg3(num(c.reservedKg)) : '';
    const availableKg = c ? kg3(num(c.availableKg)) : row.sourceUnit === 'U-2' && row.uom === 'KGS' ? physical : '';
    master.push([id, row.sourceUnit, row.FabricId || '', row.FabricName, num(row.spec?.gsm) || '', num(row.spec?.width) || '', names.length, status,
      row.uom === 'KGS' ? kg3(physical) : '', reservedKg, availableKg, row.uom || '', row.stockAsOf || '']);
    mapping.push([id, row.sourceUnit + ' stock', row.FabricId || '', row.FabricName, num(row.spec?.gsm) || '', num(row.spec?.width) || '', 'Stock fabric']);
    for (const name of names) {
      mapped.add(stockMatchKey(name));
      const erpIds = (row.erpIds || []).filter(Boolean);
      const record = erpIds.map(eid => erpSpec.get(stockMatchKey(name) + '|' + stockMatchKey(eid))).find(Boolean) || erpByName.get(stockMatchKey(name));
      mapping.push([id, 'ERP', record?.FabricId || '', name, num(record?.spec?.gsm) || '', num(record?.spec?.width) || '',
        name === row.ERP_Name ? 'ERP name' : 'Alias']);
    }
    if (row.sourceUnit === 'U-2') u2.push([id, row.FabricId || '', row.FabricName, names.join(' | '), physical, row.uom || '', reservedKg, availableKg, row.stockAsOf || '', row.retainedStock ? 'Yes' : '']);
    else u3.push([id, row.FabricId || '', row.FabricName, names.join(' | '), physical, row.uom || '', row.stockAsOf || '']);
    if (!names.length) unmappedStock.push(['Stock fabric without ERP name', row.sourceUnit, row.FabricId || '', row.FabricName, num(row.spec?.gsm) || '', num(row.spec?.width) || '', id]);
  }
  const unmappedErp = erpRecords.filter(r => !mapped.has(stockMatchKey(r.FabricName)))
    .map(r => ['ERP fabric without stock mapping', 'ERP', r.FabricId || '', r.FabricName, num(r.spec?.gsm) || '', num(r.spec?.width) || '', '']);
  const unmapped = [['Type', 'Source', 'Fabric ID', 'Fabric name', 'GSM', 'Width (mm)', 'Master Fabric ID'], ...unmappedErp, ...unmappedStock];
  return { 'Fabric Master': master, 'Fabric Mapping': mapping, 'U-2 Stock': u2, 'U-3 Stock': u3, 'Unmapped Fabrics': unmapped };
}

/**
 * Read an edited Fabric Mapping sheet (array of rows). Returns the ERP aliases to ADD, per stock fabric.
 * Rows already saved are ignored; rows that do not name a current stock fabric are reported, never created.
 */
export function mappingAdditions(rows, mappings) {
  const head = (rows[0] || []).map(v => String(v ?? '').trim().toLowerCase());
  const col = name => head.indexOf(name.toLowerCase());
  const [cMaster, cType, cId, cName] = ['Master Fabric ID', 'Source type', 'Source Fabric ID', 'Fabric name'].map(col);
  if ([cMaster, cType, cName].some(c => c < 0)) return { ok: false, error: 'Use the Fabric Mapping sheet exported from Greige Stock (columns: ' + MAPPING_HEADERS.join(', ') + ').' };
  const byMaster = new Map(mappings.map(row => [masterIdOf(row).toUpperCase(), row]));
  const additions = new Map(), skipped = [];
  rows.slice(1).forEach((row, i) => {
    const master = String(row[cMaster] ?? '').trim(), type = String(row[cType] ?? '').trim().toUpperCase();
    const name = String(row[cName] ?? '').trim(), erpId = cId >= 0 ? String(row[cId] ?? '').trim() : '';
    if (!master && !name) return;
    if (type !== 'ERP') return; // stock rows describe the stock report and are not edited here
    const stock = byMaster.get(master.toUpperCase());
    if (!stock) { skipped.push({ row: i + 2, name, reason: 'Master Fabric ID ' + (master || '(blank)') + ' is not in the current stock report.' }); return; }
    if (!name) { skipped.push({ row: i + 2, name, reason: 'Fabric name is blank.' }); return; }
    if (erpNamesOf(stock).some(n => stockMatchKey(n) === stockMatchKey(name))) return; // already saved
    const key = masterIdOf(stock);
    if (!additions.has(key)) additions.set(key, { stock, names: [] });
    const list = additions.get(key).names;
    if (!list.some(x => stockMatchKey(x.name) === stockMatchKey(name))) list.push({ name, erpId, row: i + 2 });
  });
  return { ok: true, additions: [...additions.values()], skipped };
}

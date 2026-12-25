// The common inventory view keeps physical stock rows separate. ERP aliases
// are display identifiers, not permission to merge quantities across units.
import { parseStockNumber } from './stock-number.js';
const numeric = value => Number.isFinite(parseStockNumber(value));
export function unifiedGreigeRows(u2, u3) {
  return [...u2.map(row => {
      const uom = String(row.uom || row.stockUom || 'Unknown').trim().toUpperCase();
      const reportedBalance = numeric(row.currentStock) ? parseStockNumber(row.currentStock) : null;
      return {...row, unit:'U-2', uom, reportedBalance, stockKg:/^(KGS?\.?|KILOGRAMS?)$/.test(uom) ? reportedBalance : null,
        mapping:row.mappingConflict?'Review':row.erpFabricName?'Mapped':'Unmapped', sourceUom:row.uom||row.stockUom||'Not specified in source'};
    }),
    ...u3.map(row => {
      const kg = numeric(row.closing?.qtyKgs) ? parseStockNumber(row.closing.qtyKgs) : null;
      const nativeQty = numeric(row.closing?.qty) ? parseStockNumber(row.closing.qty) : null;
      const sourceUom = String(row.uom ?? '').trim().toUpperCase();
      const stockKg = kg ?? (/^(KGS?\.?|KILOGRAMS?)$/.test(sourceUom) ? nativeQty : null);
      return {...row, fabricName:row.itemName, erpFabricName:row.mappingConflict ? '' : row.erpFabricName || row.itemName,
        unit:'U-3', uom:stockKg === null ? sourceUom : 'KGS', sourceUom,
        stockKg, reportedBalance:stockKg ?? nativeQty, mapping:row.mappingConflict ? 'Review' : row.erpFabricName ? 'Mapped' : 'ERP item'};
    })].sort((a,b)=>a.unit.localeCompare(b.unit)||String(a.fabricName).localeCompare(String(b.fabricName),undefined,{numeric:true}));
}
export function filterGreigeRows(rows,unit,filter) {
  return rows.filter(r=>(unit==='all'||r.unit===unit)&& (filter==='retained'?!!r.retainedStock:!r.retainedStock)&&(filter==='all'||filter==='retained'||(filter==='positive'&&r.reportedBalance>0)||(filter==='unmapped'&&r.mapping==='Unmapped')||(filter==='review'&&r.mapping==='Review')||(filter==='short'&&r.reportedBalance!==null&&r.reportedBalance<=0)));
}
export function summarizeGreige(rows) {
  const metres = rows.filter(row => row.uom === 'MTR' && !row.retainedStock && row.reportedBalance !== null);
  return {total:rows.reduce((s,r)=>s+(!r.retainedStock?(r.stockKg??0):0),0),
    metres:metres.reduce((sum,row)=>sum+row.reportedBalance,0), metreRows:metres.length,
    retained:rows.filter(r=>r.retainedStock).length, count:rows.length, positive:rows.filter(r=>r.reportedBalance>0).length, unmapped:rows.filter(r=>r.mapping==='Unmapped'||r.mapping==='Review').length};
}

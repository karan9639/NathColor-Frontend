// The common inventory view keeps physical stock rows separate. ERP aliases
// are display identifiers, not permission to merge quantities across units.
import { parseStockNumber } from './stock-number.js';
const fabricOrder = new Intl.Collator(undefined,{numeric:true});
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
        stockKg, reportedBalance:stockKg ?? nativeQty, mapping:row.mappingConflict ? 'Review' : row.erpFabricName ? 'Mapped' : 'Unmapped'};
    })].map(row => {
    const erpNames = [...new Set([row.erpFabricName,...(row.approvedAliases || [])].filter(Boolean))].join(' · ');
    return {...row, erpNames, stockSource:row.retainedStock?'Earlier Report':'Current Report',
      searchText:[row.fabricId,row.fabricName,erpNames].join(' ').toUpperCase()};
  }).sort((a,b)=>a.unit.localeCompare(b.unit)||fabricOrder.compare(a.fabricName,b.fabricName));
}
export function filterGreigeRows(rows,unit,status,options={}) {
  // Keep existing links to shortages, mapping review and retained balances working.
  const {mapping=status,source=status==='retained'?'earlier':'current',min='',max='',q=''}=options;
  const words=q.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const lower=min===''?-Infinity:Number(min);
  const upper=max===''?Infinity:Number(max);
  const requiresBalance=min!=='' || max!=='' || ['positive','zero','negative','short'].includes(status);
  return rows.filter(row=>{
    if (unit!=='all' && row.unit!==unit) return false;
    if (!!row.retainedStock !== (source==='earlier')) return false;
    if (mapping==='mapped' && row.mapping!=='Mapped') return false;
    if (mapping==='review' && row.mapping!=='Review') return false;
    if (mapping==='unmapped' && row.mapping!=='Unmapped') return false;
    const qty=row.reportedBalance;
    if (requiresBalance && (qty===null || qty<lower || qty>upper)) return false;
    if (status==='positive' && qty<=0 || status==='zero' && qty!==0 ||
        status==='negative' && qty>=0 || status==='short' && qty>0) return false;
    return words.every(word=>row.searchText.includes(word));
  });
}
export function summarizeGreige(rows) {
  const metres = rows.filter(row => row.uom === 'MTR' && !row.retainedStock && row.reportedBalance !== null);
  return {total:rows.reduce((s,r)=>s+(!r.retainedStock?(r.stockKg??0):0),0),
    metres:metres.reduce((sum,row)=>sum+row.reportedBalance,0), metreRows:metres.length,
    retained:rows.filter(r=>r.retainedStock).length, count:rows.length, positive:rows.filter(r=>r.reportedBalance>0).length, unmapped:rows.filter(r=>r.mapping==='Unmapped'||r.mapping==='Review').length};
}

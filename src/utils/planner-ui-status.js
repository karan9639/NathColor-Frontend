// Presentation only: never relax the production gates or change stock balances.
export function uniqueMessages(messages) {
  return [...new Set(messages.filter(Boolean).map(x=>String(x).trim()).filter(Boolean))];
}
export function compactStockMessage(message) {
  const text=String(message||'').trim();
  const retained=text.match(/(\d+) retained balances were not reported in the latest file/i);
  if(retained) return `${retained[1]} saved stock balances need current verification. Upload the missing balances or a complete report.`;
  return text.replace(/Import (U-[23]) stock with its verified ERP as-of date in ERP Imports\./gi,
    (_,unit)=>`Upload current ${unit.toUpperCase()} stock in ERP Imports.`);
}
export function issueStatus(issue) {
  const m=issue||{};
  const sources=Array.isArray(m.stockSources)?m.stockSources:[];
  const details=uniqueMessages([m.productionAction?.message,m.valNote,...sources.map(x=>x.error),m.greigeReport?.error]);
  const blocked=m.productionReady===false;
  const stale=!!m.stale;
  const stockPending=m.stockSynced===false||!m.greigeReport?.ok;
  const action=m.productionAction?.kind;
  const route=action==='closing'?'#/closings':action==='setup'?'#/settings/erp':'#/nath';
  const label=action==='closing'?'Complete closing':action==='setup'?'Review production':'Review planning data';
  const primary=blocked||stockPending?(compactStockMessage(m.productionAction?.message||sources.find(x=>x.error)?.error||m.greigeReport?.error)||'Verify production inputs before issuing.'):stale?'Inputs changed. Re-plan before issuing.':'';
  return {blocked,stale,stockPending,route,label,primary,details};
}

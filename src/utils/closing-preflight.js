// Shared, dependency-free validation of a closed-job-card allocation line.
// Missing identity is not a valid closure; never invent an order or mark it closed.
import { todayISO } from './plant-date.js';
import { parseStockNumber } from './stock-number.js';
const clean = v => String(v ?? '').trim();
const heading = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g,'');
const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function readClosingFields(row) {
  const fields = new Map(Object.entries(row ?? {}).map(([k,v])=>[heading(k),v]));
  return (...names) => {
    for(const name of names) { const v=fields.get(heading(name)); if(clean(v))return v; }
    return '';
  };
}
export function closingField(row,...names) {
  return readClosingFields(row)(...names);
}
export function closingDate(value) {
  const s=clean(value); let y,m,d;
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const day=Number(s);if(day<40000||day>80000)return '';
    return new Date((Math.floor(day)-25569)*86400000).toISOString().slice(0,10);
  }
  let a=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if(a){[,y,m,d]=a.map(Number);}
  else {a=s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3}|\d{1,2})[-/. ](\d{2}|\d{4})$/);if(!a)return '';d=Number(a[1]);m=/^\d+$/.test(a[2])?Number(a[2]):months.indexOf(a[2].toLowerCase())+1;y=Number(a[3]);if(y<100)y+=y>=70?1900:2000;}
  const date=new Date(Date.UTC(y,m-1,d));
  return y>=2000&&y<=2118&&date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.toISOString().slice(0,10):'';
}
/** ERP closed time -> 'HH:MM' or 'HH:MM:SS' (24h); '' when invalid. 12-hour clock with AM/PM needs hour 1-12. */
export function closingTime(value) {
  const m=clean(value).match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]\.?M\.?)?$/i);
  if(!m)return '';
  let h=Number(m[1]);const min=Number(m[2]),sec=m[3]===undefined?null:Number(m[3]),ap=(m[4]||'').replace(/\./g,'').toUpperCase();
  if(min>59||(sec!==null&&sec>59))return '';
  if(ap){if(h<1||h>12)return '';if(ap==='PM'&&h<12)h+=12;if(ap==='AM'&&h===12)h=0;}
  else if(h>23)return '';
  return `${String(h).padStart(2,'0')}:${m[2]}${sec===null?'':':'+m[3]}`;
}
/** Sortable closure instant 'YYYY-MM-DD[THH:MM[:SS]]'; an invalid time keeps the date only, an invalid date gives ''. */
export function closureTimeKey(row) {
  const get=readClosingFields(row);
  const day=closingDate(get('Job Card Closed Date','Closed Date','closeDate'));
  if(!day)return '';
  const t=closingTime(get('Job Card Closed Time','Closed Time','closeTime'));
  return t?`${day}T${t}`:day;
}
// Closed Job Card status vocabulary of the ERP report. Anything else (e.g. a shifted 'Closed By' value in a row
// with a missing cell) is not closure evidence and is rejected with its row number.
export const CLOSURE_STATUSES = ['Closed','Partially Closed'];
const validId=v=>!!clean(v)&&!/^0+(?:\.0+)?$|^(?:null|undefined|n\/?a|-+)$/i.test(clean(v));
export function validateClosingLine(row, today) {
  const f=readClosingFields(row);const errors=[];
  if(!validId(f('Order ID','orderId')))errors.push('missing or zero Order ID');
  if(!validId(f('Job Card No.','jobCardNo')))errors.push('missing or zero Job Card No.');
  if(!clean(f('Manual Lot No.','manualLotNo')))errors.push('missing Manual Lot No.');
  const day=closingDate(f('Job Card Closed Date','Closed Date','closeDate'));
  if(!day)errors.push('invalid or missing closure date');
  else if(today && day>today)errors.push('closure date is in the future');
  const status=clean(f('Status','Job Card Status'));
  if(!status)errors.push('missing closure status');
  else if(!CLOSURE_STATUSES.some(x=>x.toLowerCase()===status.replace(/\s+/g,' ').toLowerCase()))errors.push(`unrecognized closure status "${status.slice(0,40)}" (expected Closed or Partially Closed; check for a missing or shifted cell)`);
  for(const [label,keys] of [['Closed KGS',['Closed KGS','KGS','Quantity KGS','kgs']],['Closed Quantity',['Closed Quantity','Quantity','qty']]]) {
    const n=parseStockNumber(f(...keys)); if(!Number.isFinite(n)||n<0)errors.push('invalid or missing '+label);
  }
  return errors;
}
export function preflightClosingRows(records) {
  const rows=[],errors=[],today=todayISO();
  for(const [i,row] of records.entries()) {
    const issues=validateClosingLine(row,today);
    if(issues.length){const sn=closingField(row,'S. No.','Sr No');const card=closingField(row,'Job Card No.','jobCardNo');errors.push(`Data row ${i+1}${sn?` (ERP S.No. ${sn})`:''}${card?`, Job Card ${card}`:''}: ${issues.join('; ')}`);}
    else rows.push(row);
  }
  return {rows,errors};
}

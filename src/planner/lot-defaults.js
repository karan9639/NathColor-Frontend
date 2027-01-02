import {closingKey} from '../../../nath-backend/src/jki-dyeing/app/src/engine/closing-status.js';
import { isCalendarDate, todayISO } from '../utils/plant-date.js';
import { LOT_CLOSING } from '../constants/closing-status.js';

export function lotNumber(lot) {
  for (const raw of [lot.checkedLot, lot.unverifiedLot, lot.entry?.lots, lot.manualLot, lot.openLots]) {
    const value = String(raw ?? '').replace(/\s*\(unverified\)$/i, '').trim();
    if (value && !/^(N\s*\/?\s*A|Not available|MADE|SENT|—)$/i.test(value)) return value;
  }
  return '';
}

// Only validated Lot Making options may be submitted as a Job Card link.
export function onlyMatch(lot) {
  const [option, ...others] = lot.manualLotOptions || [];
  const known = lotNumber(lot);
  return !lot.greige && !lot.unverifiedLot && option && !others.length && lot.manualSrc !== 'entered' &&
    (!known || known === option.lot) ? option : null;
}

export const blockedOutput = lot => lot.greige === 'SHORT' || (!lot.excelLot && lot.lab === 'NOTOK');

function iso(value) {
  if (Number(value) > 0 && Number(value) < 100000)
    return new Date((Math.floor(Number(value)) - 25569) * 86400000).toISOString().slice(0, 10);
  return String(value || '').slice(0, 10);
}

// A saved correction takes precedence over machine and ERP evidence. No wall-clock
// or plan date fallback. A report weight is offered separately by ClosingFields.
export function closingDraft(lot, bulk = false) {
  const entry = lot.entry || {};
  const key = entry.key || lot.closingKey || lot.closing?.state || lot.state;
  const saved = LOT_CLOSING.find(s => s.key === key) ||
    LOT_CLOSING.find(s => s.key === closingKey(entry.status || lot.status,entry.reason || lot.reason));
  const today = todayISO();
  const on = [entry.dyed_on, entry.on, lot.dyedOn, lot.dates?.dyed, lot.batchEnd, lot.erpLot?.closedOn, lot.knownOn]
    .map(iso).find(d => isCalendarDate(d) && d <= today);
  const kg = [entry.kg_done, entry.kg, lot.kgDone, lot.quantity?.dyed, lot.erpLot?.closedKg, lot.knownKg]
    .find(n => Number.isFinite(Number(n)) && Number(n) > 0);
  return {
    status: saved?.key || (bulk || blockedOutput(lot) || entry.status || lot.byLine || lot.planningHold || (typeof lot.status === 'string' && lot.status) ? '' : 'done'),
    kg: kg ?? '', dyedOn: on || '', lots: lotNumber(lot),
    remarks: entry.remarks || lot.remarks || lot.closingNote || '',
    releaseOn: iso(entry.release_on || entry.release || lot.releaseOn),
  };
}

// An event is a correction only when explicitly supplied by the caller.
// Repeated passes must never inherit another pass's time or machine.
export function stationDraft(stage,lot,event,now) {
  const values=Object.fromEntries(stage.fields.map(f=>[f.name,f.type==='datetime'?now:'']));
  const [when,machine]=stage.fields;
  const planned=stage.act==='jet' && lot?.machines?.find(m=>m.planned&&m.free);
  if(machine) values[machine.name]=event?.machine||planned?.name||'';
  if(when&&event?.at)values[when.name]=event.at.slice(0,16);
  return values;
}

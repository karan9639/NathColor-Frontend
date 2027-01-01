// The finishing entry of one lot: metres received, date and remark. Scan a Lot, Work to Do, the lot record and the Finishing page
// all use this form, and the server checks every entry with the rules of the finishing report.
import { useEffect, useState } from 'react';
import { Field, Input, Select } from '@/components/ui/field';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { plannerRequest } from '@/services/http/http-errors';
import { todayISO } from '@/utils/format';
import { plannerHref } from './navigation.js';

const number = value => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 4 });
const iso = serial => serial > 0 ? new Date((Math.floor(serial) - 25569) * 864e5).toISOString().slice(0, 10) : '';
const LABEL = { CLOSED: 'Closed (finished)', 'SHORT QUANTITY': 'Short quantity, plan the missing metres', 'SHADE NOT OK-REDYE': 'Shade not OK, re-dye' };

function finishedText(result) {
  const main = result.early ? 'Finishing entry kept. It completes when the dye house records the closing.' : result.unchanged ? 'Nothing was changed.' : result.remark === 'CLOSED' ? 'Lot finished.' : result.remark === 'SHORT QUANTITY' ? result.redyes?.length ? 'Lot finished. The short metres are in the next plan.' : 'Lot finished. Nothing more is planned.'
    : result.remark ? 'The lot is first in the next plan for re-dye.' : 'Received metres saved. The lot stays open until it is closed.';
  return [main, ...(result.covered || []), result.customerShort ? `${number(result.customerShort)} m short on customer fabric: not planned from our stock.` : ''].filter(Boolean).join(' ');
}

export function FinishForm({ lot: { day, ref }, id, busy, onSave, onState, onByOrder }) {
  const [lot, setLot] = useState(null), [problem, setProblem] = useState(''), [remarks, setRemarks] = useState([]), [v, setV] = useState({});
  const set = (key, value) => setV(old => ({ ...old, [key]: value }));
  useEffect(() => { let live = true; setLot(null); setProblem(''); onState?.({ ready: false });
    plannerRequest('/api/finishing?' + new URLSearchParams({ day, ref })).then(result => { if (!live) return;
      const found = result.ok ? result.lot : null, orders = !found?.waiting && (!!found?.byLine || !!found?.finishedOn && !found.remark);
      setRemarks(result.remarks || []); setProblem(!result.ok ? result.error : !found ? result.reason || 'waiting' : orders ? 'orders' : ''); setLot(found);
      if (found) setV({ on: iso(found.receivedOn || found.finishedOn) || (iso(day) === todayISO() ? todayISO() : ''), recd: found.recd ?? '', remark: found.remark || (found.plannedMtr > 0 || found.recd != null ? '' : 'CLOSED'), note: found.finNote || '', orders: Object.fromEntries((found.lines || []).map(line => [line.id, line.finMtr ?? ''])) });
      onState?.({ ready: !!found && !orders, missing: result.ok && !found, lot: found });
    });
    return () => { live = false; }; }, [day, ref]);
  if (problem === 'waiting') return <p role="status" className="text-sm">The dyeing of this lot is not recorded yet. Record the Dye-house Closing first: actual KG and dyeing date.</p>;
  if (problem === 'orders') return <p role="status" className="text-sm">Finishing of this lot is recorded by order. {onByOrder ? <button type="button" className="text-primary hover:underline" onClick={() => onByOrder(lot)}>Open the orders</button> : <ContextLink className="text-primary hover:underline" to={plannerHref('finishing') + '?q=' + encodeURIComponent(ref)}>Open the orders</ContextLink>}</p>;
  if (problem) return <p role="alert" className="text-sm text-danger">{problem}</p>;
  if (!lot) return <p role="status" className="text-sm">Loading the finishing record…</p>;
  const planned = lot.plannedMtr > 0 ? lot.plannedMtr : 0, recd = v.recd === '' ? null : Number(v.recd), diff = planned && recd != null ? Math.round((recd - planned) * 1e4) / 1e4 : null;
  const metreLines = (lot.lines || []).filter(line => line.plannedMtr > 0), rejected = v.remark === 'SHADE NOT OK-REDYE', split = metreLines.length > 1 && (v.remark === 'SHORT QUANTITY' || rejected && recd > 0 && recd < planned);
  const submit = event => { event.preventDefault();
    onSave(async () => { const result = await plannerRequest('/api/finishing/report', { method: 'POST', headers: { 'x-jki': '1', 'content-type': 'application/json' }, body: JSON.stringify({ day, ref, rev: lot.rev, recd: v.recd, remark: v.remark, note: v.note, receivedOn: v.on, orders: split ? metreLines.map(line => ({ id: line.id, mtr: v.orders[line.id] ?? '' })) : [] }) });
      if (!result.ok) throw new Error(result.error || 'Could not save. Try again.');
      return { ...result, message: finishedText(result) }; }); };
  return <form id={id} onSubmit={submit}><fieldset disabled={busy} className="space-y-4">
    {lot.waiting && <p role="status" className="rounded-lg bg-accent-soft p-3 text-sm">{lot.problem ? `This entry could not be completed with the closing: ${lot.problem}` : 'The dye-house closing of this lot is not recorded yet. Your entry is kept and completes by itself when the dyed KG is recorded.'}</p>}
    <p className="text-sm text-muted-foreground">{number(lot.kg)} KG {lot.waiting ? 'planned' : 'dyed'}{lot.dyedOn > 0 && ' on ' + iso(lot.dyedOn).split('-').reverse().join('-')}{planned > 0 && ` · ${number(planned)} m planned`}{lot.recd != null && ` · ${number(lot.recd)} m received so far`}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={'All metres received' + (planned ? '' : ' (optional)')} htmlFor={id + 'm'} hint={diff == null ? undefined : diff === 0 ? 'As planned' : `${number(Math.abs(diff))} m ${diff < 0 ? 'short' : 'extra'}`}><Input id={id + 'm'} type="number" inputMode="decimal" min="0" step="any" value={v.recd} onChange={event => set('recd', event.target.value)}/></Field>
      <Field label="Received on" htmlFor={id + 'o'} required><Input id={id + 'o'} type="date" required min={iso(lot.dyedOn)} max={todayISO()} value={v.on} onChange={event => set('on', event.target.value)}/></Field></div>
    <Field label="Status" htmlFor={id + 'r'} hint={rejected && planned > 0 ? 'Enter the rejected metres for a partial rejection. A full or blank receipt rejects the whole lot.' : undefined}><Select id={id + 'r'} value={v.remark} onChange={event => set('remark', event.target.value)}>
      <option value="">{lot.remark ? 'Reopen (pending)' : 'Received in part, lot stays open'}</option>{remarks.filter(word => planned || word !== 'SHORT QUANTITY').map(word => <option key={word} value={word}>{LABEL[word] || word}</option>)}</Select></Field>
    {split && <div className="grid gap-4 sm:grid-cols-2">{metreLines.map(line => <Field key={line.id} label={`${line.oid || line.order ? 'Order ' + (line.oid || line.order) : 'Part ' + (metreLines.indexOf(line) + 1)} · ${rejected ? 'rejected' : 'received'} of ${number(line.plannedMtr)} m`} htmlFor={id + line.id}><Input id={id + line.id} type="number" inputMode="decimal" min="0" step="any" value={v.orders[line.id] ?? ''} onChange={event => set('orders', { ...v.orders, [line.id]: event.target.value })}/></Field>)}</div>}
    <Field label="Remarks (optional)" htmlFor={id + 'n'}><Input id={id + 'n'} maxLength={500} value={v.note} onChange={event => set('note', event.target.value)}/></Field>
    {onByOrder && lot.lines?.length > 0 && !lot.remark && lot.recd == null && (lot.lines.length > 1 || !planned) && <button type="button" className="text-sm text-primary hover:underline" onClick={() => onByOrder(lot)}>Enter it by order instead</button>}
  </fieldset></form>;
}

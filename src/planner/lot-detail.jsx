// The record of one lot. Every screen opens the same one, so its status, quantities and history never differ.
import {LotCorrections} from './lot-corrections.jsx';
import { useEffect, useRef, useState } from 'react';
import { LotHoldDialog } from './lot-hold.jsx';
import UndoIssue from './undo-issue.jsx';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { orderHref, jobCardHref } from '@/constants/navigation';
import { plannerRequest } from '@/services/http/http-errors';
import { formatDate } from '@/utils/format';
import { watchSettled, refreshNow } from '@/services/live-connection';
import { StepButtons, stepHref } from './lot-action.jsx';
import { Input } from '@/components/ui/field';

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const kg = value => value == null ? '—' : number.format(value) + ' KG';
const tone = { done: 'text-success', open: 'text-muted-foreground', 'not recorded': 'text-accent' };
const Fact = ({ label, children }) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{children || '—'}</dd></div>;

export function useLot(day, ref) {
  const [state, setState] = useState({}), [turn, setTurn] = useState(0);
  const key = day + '|' + ref;
  useEffect(() => {
    let live = true, serial=0;
    const read = () => { const current=++serial; return plannerRequest('/api/lot?' + new URLSearchParams({ day, ref })).then(result => { if (live && serial===current) setState({ key, result }); }); };
    read();
    const stop = watchSettled(read);
    return () => { live = false; stop(); };
  }, [key, turn]);
  return state.key === key && state.result ? { ...state.result, reload: () => setTurn(n => n + 1) } : null;
}

// The paper numbers of a lot. They may come after the work: the Lot ID stays the identity.
export function LotNumbers({ lot, onSaved }) {
  const [open, setOpen] = useState(false), [draft, setDraft] = useState({}), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const lock=useRef(false);
  const shown = String(lot.manualLot || '').replace(/ \(unverified\)$/, '');
  async function save(event) {
    event.preventDefault(); if(lock.current)return;
    lock.current=true; setBusy(true);
    const result = await plannerRequest('/api/lot/reference', { method: 'POST', headers: { 'x-jki': '1', 'content-type': 'application/json' }, body: JSON.stringify({ day: draft.day, ref: draft.ref, revision: draft.revision, lot: draft.lot===draft.initialLot?undefined:draft.lot, jobCard: draft.card===draft.initialCard?undefined:draft.card }) });
    lock.current=false; setBusy(false); setNote(result.ok ? result.warnings?.[0] || 'Saved.' : result.error);
    if (result.ok) { setOpen(false); refreshNow(); onSaved?.(); }
  }
  if (!open) return <p className="flex flex-wrap items-center gap-x-3">{lot.canEditNumbers && <button type="button" className="text-primary hover:underline" onClick={() => { setDraft({ day: lot.day, ref: lot.ref, revision: lot.referenceRevision, initialLot: shown, initialCard: lot.manualCard || '', lot: shown, card: lot.manualCard || '' }); setNote(''); setOpen(true); }}>{shown ? 'Correct' : 'Enter'} Manual Lot No. or Job Card</button>}{note && <span role="status" className="text-muted-foreground">{note}</span>}</p>;
  return <form className="flex flex-wrap items-end gap-3" onSubmit={save}><label className="text-xs text-muted-foreground">Manual Lot No.<Input className="mt-1 w-44" value={draft.lot} disabled={busy} onChange={event => setDraft({ ...draft, lot: event.target.value })}/></label><label className="text-xs text-muted-foreground">Manual Job Card<Input className="mt-1 w-44" value={draft.card} disabled={busy} onChange={event => setDraft({ ...draft, card: event.target.value })}/></label>
    <Button type="submit" size="sm" disabled={draft.day!==lot.day || draft.ref!==lot.ref || (draft.card===draft.initialCard && draft.lot===draft.initialLot)} loading={busy}>Save</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>{note && <span role="alert" className="text-danger">{note}</span>}</form>;
}

export function LotRecord({ lot, onSaved }) {
  const { quantity, closing, dates } = lot;
  return <div className="space-y-4 text-sm">
    <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">{lot.status?.label || 'Issued'}</span>
      {lot.movedTo > 0 && <span className="text-muted-foreground">Carried to a later day</span>}
</div>
    {lot.steps?.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 px-3 py-2.5"><span className="grow"><span className="text-muted-foreground">Next: </span><strong className="font-medium">{lot.steps[0].text}</strong></span><StepButtons lot={{ ...lot, kg: quantity.planned }} steps={lot.steps} onSaved={onSaved} all/></div>}
    <LotCorrections lot={lot} href={stepHref} onSaved={onSaved}/>
    <ol className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Stages">{lot.stages.map(stage => <li key={stage.label} className={tone[stage.state]}><span aria-hidden="true">{stage.state === 'done' ? '● ' : '○ '}</span>{stage.label}<span className={stage.state === 'not recorded' ? '' : 'sr-only'}> {stage.state}</span></li>)}</ol>
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      <Fact label="Customer">{lot.customer}</Fact><Fact label="Brand">{lot.brand}</Fact><Fact label="Fabric">{lot.fabric}</Fact><Fact label="Colour">{lot.colour}</Fact>
      {lot.poNumber && <Fact label="PO Number">{lot.poNumber}</Fact>}<Fact label="GSM">{lot.facts?.gsm}</Fact><Fact label="UOM">{lot.facts?.uom}</Fact>
      <Fact label="Machine">{lot.machine && lot.machine + (lot.batch ? ' · batch ' + lot.batch : '')}</Fact><Fact label="Manual Lot No.">{lot.manualLot || 'N/A'}</Fact>
      <Fact label="Planned / issued date">{formatDate(dates.plan)}</Fact><Fact label="Dyed on">{dates.dyed && formatDate(dates.dyed)}</Fact>
      {lot.reportedKg > 0 && <Fact label="Reported">{kg(lot.reportedKg)}</Fact>}
      <Fact label="Planned">{kg(quantity.planned)}</Fact><Fact label="Dyed">{kg(quantity.dyed)}</Fact><Fact label="Balance">{kg(quantity.balance)}</Fact>
      <Fact label="Finished">{[quantity.metres != null && number.format(quantity.metres) + ' m', dates.finished && formatDate(dates.finished)].filter(Boolean).join(' · ')}</Fact>
      <Fact label="Closing">{closing.label}</Fact>{closing.remarks && <Fact label="Remarks">{closing.remarks}</Fact>}
    </dl>
    <LotNumbers lot={lot} onSaved={onSaved}/>
    <div className="grid gap-4 sm:grid-cols-2">
      <section><h3 className="font-semibold">Orders</h3><ul className="mt-1 space-y-1">{lot.orders.map((order, n) => <li key={order.orderId + n}><ContextLink className="text-primary hover:underline" to={orderHref(order.orderId)}>{order.orderId}</ContextLink>{order.kg > 0 && ' · ' + kg(order.kg)}{order.closing && ' · ' + order.closing}</li>)}</ul>
        {(lot.jobCards?.length > 0 || lot.manualCard) && <><h3 className="mt-3 font-semibold">Job Cards</h3><p className="flex flex-wrap gap-x-3">{lot.manualCard && <span>{lot.manualCard} <span className="text-muted-foreground">(manual)</span></span>}{lot.jobCards.map(card => <ContextLink key={card} className="text-primary hover:underline" to={jobCardHref(card)}>{card}</ContextLink>)}</p></>}</section>
      <section><h3 className="font-semibold">Timeline</h3>{lot.events.length ? <ol className="mt-1 space-y-1.5">{lot.events.map((event, n) => <li key={n}><span className="font-medium">{event.label || event.stage}</span>{event.machine && ' · ' + event.machine}{event.remarks && ' · ' + event.remarks}<span className="block text-xs text-muted-foreground">{event.at && formatDate(event.at, !event.dateOnly)}</span></li>)}</ol> : <p className="mt-1 text-muted-foreground">No event is recorded yet.</p>}</section>
    </div>
  </div>;
}

export function LotDialog({ day, lotRef, onClose, children }) {
  const data = useLot(day, lotRef);
  return <Dialog open className="max-w-3xl" title={'Lot ' + lotRef} description={data?.ok ? [data.lot.colour, data.lot.fabric, kg(data.lot.quantity.planned)].filter(Boolean).join(' · ') : ''} onOpenChange={next => !next && onClose()}
    footer={<>{children}<Button variant="outline" onClick={onClose}>Close</Button></>}>
    {!data ? <p role="status" className="text-sm">Loading the lot…</p> : !data.ok ? <p role="alert" className="text-sm text-danger">{data.error}</p> : <LotRecord lot={data.lot} onSaved={data.reload}/>}
  </Dialog>;
}
// An issued batch shows its production record. A planner can hold the whole lot or take it back into the plan.
export function IssuedLot({ day, cell, canHold, canUndo, date, actions, onClose }) {
  const [hold, setHold] = useState(false), [undo, setUndo] = useState(false);
  if (undo) return <UndoIssue day={day} only={cell.ref} request={actions.request} date={date} refresh={actions.refresh} onClose={onClose}/>;
  if (hold) return <LotHoldDialog lot={cell} issuedDay={day} action={cell.planningHold ? 'release' : 'hold'} request={actions.request} refresh={actions.refresh} onClose={onClose}/>;
  return <LotDialog day={day} lotRef={cell.ref} onClose={onClose}>{canHold && cell.canHold && <Button variant="outline" onClick={() => setHold(true)}>{cell.planningHold ? 'Release hold' : 'Hold lot'}</Button>}{canUndo && <Button variant="outline" onClick={() => setUndo(true)}>Take back</Button>}</LotDialog>;
}
// A text button that opens the record, for lists.
export function LotLink({ day, lotRef, className = 'btn ghost sm', children }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className={className} aria-haspopup="dialog" onClick={() => setOpen(true)}>{children || lotRef}</button>{open && <LotDialog day={day} lotRef={lotRef} onClose={() => setOpen(false)}/>}</>;
}

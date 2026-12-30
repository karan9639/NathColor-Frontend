import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { LotHold } from './lot-hold.jsx';

const percent = load => Math.round((load || 0) * 100) + '%', kg = value => Math.round((value || 0) * 10) / 10 + ' KG';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const STOCK = { ready: 'Stock ready', approved: 'Approved', short: 'Stock short', unlisted: 'Not in stock report', waiting: 'Waiting for material' };
const place = (row, date) => row.date ? `${date(row.date, 'ddd dd-mmm')}, ${row.mc} batch ${row.batch}` : 'no machine yet';

// Reads the choices, keeps the last ones on screen while others load, and saves one change of a slot.
function useSlotChange({ url, request, onClose, refresh }) {
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [fixed, setFixed] = useState(null);
  useEffect(() => { let live = true; setLoading(true);
    request(url).then(result => { if (live) { setData(result); setLoading(false); } });
    return () => { live = false; }; }, [url, request, attempt]);
  const save = async (body, done, dates) => {
    if (busy) return;
    setBusy(true); setError('');
    const result = await request('/api/plan/slots', { ...body, planId: data.planId, ...(dates || fixed ? { fixedDate: true } : {}) });
    if (!result.ok) {
      setBusy(false); setError([result.error, result.action].filter(Boolean).join(' '));
      if (result.code === 'FIXED_DATE_CHANGE') setFixed(result.fixed);
      if (result.code === 'PLAN_REVISION_CHANGED') setAttempt(n => n + 1);
      return;
    }
    toast.success(done(result), { duration: 7000 });
    onClose(); await refresh?.(result);
  };
  return { data, loading, busy, error, save, retry: () => setAttempt(n => n + 1) };
}
const FixedDate = ({ rows, date }) => rows.length > 0 && <p role="alert" className="rounded-lg bg-muted p-3">{rows.map(([ids, day, text]) => `${ids} has a fixed DYE ON date ${date(day, 'ddd dd-mmm')}. ${text}`).join(' ')}</p>;

function SlotDialog({ title, description, form, loading, wait, data, retry, busy, busyText, button, ready, onClose, children }) {
  return <Dialog open className="max-w-2xl" title={title} description={description} closeDisabled={busy} dismissOnOutside={false} onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" form={form} loading={busy} disabled={!ready || loading || data?.stale}>{busy ? busyText : button}</Button></>}>
    {!data ? <p role="status" className="text-sm">{wait}</p>
      : !data.ok ? <p role="alert" className="text-sm text-danger">{data.error} <Button size="sm" variant="outline" onClick={retry}>Try again</Button></p>
      : data.stale ? <p role="alert" className="text-sm text-danger">The plan is out of date. Re-plan, then open this again.</p>
      : children}
  </Dialog>;
}

// Gives the machine slot of one lot to a later lot. The first lot keeps its demand and priority and takes its next slot.
function ReplaceLot({ lot, request, date, refresh, onClose }) {
  const change = useSlotChange({ url: '/api/plan/slots?replace=' + encodeURIComponent(lot.ref), request, onClose, refresh }), { data, busy } = change;
  const [chosen, setChosen] = useState(''), [note, setNote] = useState(''), [search, setSearch] = useState(''), [stock, setStock] = useState('ready');
  const all = data?.lots || [], term = search.trim().toLowerCase(), ready = all.filter(row => row.ready), target = data?.target, show = stock === 'ready' && ready.length ? ready : all;
  const lots = show.filter(row => !term || [row.ref, row.ids, row.cust, row.fabric, row.colour, row.mc].join(' ').toLowerCase().includes(term)), pick = lots.find(row => row.key === chosen);
  const left = data?.left || {}, stopped = [[left.load, 'load'], [left.rules, 'colour, process or a planning rule'], [left.shade, 'light-to-dark order']].filter(([n]) => n > 0);
  const submit = event => { event.preventDefault(); if (!pick || !note.trim()) return;
    change.save({ action: 'replace', key: pick.key, day: target.date, mc: target.mc, batch: target.batch, note: note.trim() }, result =>
      `${pick.colour} ${pick.fabric} now has ${target.mc} batch ${target.batch}. ${target.ids} ${result.displaced?.date ? 'moved to ' + place(result.displaced, date) : 'waits for a free slot'}.`, target.fixed || pick.fixed); };
  return <SlotDialog {...change} title={'Replace lot ' + lot.ref} form="replace-lot" wait="Finding compatible lots…" ready={pick && note.trim()} button="Replace lot" busyText="Replacing and updating the plan…" onClose={onClose}
    description={target ? `${target.mc} batch ${target.batch}, ${date(target.date, 'ddd dd-mmm')} · ${target.colour} ${target.fabric} · ${kg(target.kg)} of ${kg(target.cap)} (${percent(target.load)})${target.prePlan ? ' · ' + (target.fixed ? 'Fixed DYE ON' : 'FIRST') : ''}` : ''}>
    <form id="replace-lot" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      {all.length > 0 && <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input type="search" aria-label="Search replacement lots" placeholder="Order, lot, fabric, colour or customer" value={search} onChange={event => setSearch(event.target.value)}/>
        <Select aria-label="Stock" value={ready.length ? stock : 'all'} onChange={event => setStock(event.target.value)}><option value="ready" disabled={!ready.length}>Stock ready ({ready.length})</option><option value="all">All compatible ({all.length})</option></Select></div>}
      {!all.length ? <p>No later lot can use this slot.</p> : !lots.length ? <p>No compatible lot matches this search.</p>
        : <fieldset disabled={busy} className="min-w-0"><legend className="sr-only">Compatible lots</legend>
          <ul className="max-h-72 divide-y divide-border overflow-auto rounded-lg border border-border">{lots.slice(0, 100).map(row => <li key={row.key}><label className="flex min-h-10 items-start gap-2.5 px-3 py-2">
            <input type="radio" name="replacement" className="mt-1" checked={chosen === row.key} onChange={() => setChosen(row.key)}/>
            <span className="min-w-0 flex-1 break-words"><strong className="font-medium">{row.colour}</strong> · {row.fabric} · {kg(row.kg)}
              <span className="block text-xs text-muted-foreground">{[row.date ? 'Planned ' + place(row, date) : 'No machine yet', row.prePlan && (row.fixed ? 'Fixed DYE ON ' + date(row.fixed, 'dd-mmm') : 'FIRST'), row.req && 'Required ' + date(row.req, 'dd-mmm'), row.ids].filter(Boolean).join(' · ')}</span></span>
            <span className="shrink-0 text-right">{percent(row.load)}<span className={'block text-xs ' + (row.ready ? 'text-success' : 'text-amber-900')}>{STOCK[row.stock] || 'Check stock'}</span></span></label></li>)}</ul>
          {lots.length > 100 && <p className="mt-1 text-xs text-muted-foreground">Showing 100 of {lots.length}. Search to find another lot.</p>}</fieldset>}
      {stopped.length > 0 && <p className="text-xs text-muted-foreground">Later lots with stock that cannot use this slot: {stopped.map(([n, why]) => `${n} by ${why}`).join(', ')}.</p>}
      {all.length > 0 && <Field label="Reason" required><Input maxLength={300} value={note} onChange={event => setNote(event.target.value)}/></Field>}
      {pick && <p>Load {percent(target.load)} → {percent(pick.load)}. {target.ids} takes its next possible slot{target.prePlan ? ' and keeps its priority' : ''}. It is not put on hold.{!pick.ready && ' The new lot cannot be issued until its material is ready.'}</p>}
      <FixedDate date={date} rows={pick ? [target.fixed && [target.ids, target.fixed, 'If its next slot is on another day, that date needs an approval.'], pick.fixed && [pick.ids, pick.fixed, 'It will be dyed on this day instead.']].filter(Boolean) : []}/>
      {change.error && <p role="alert" className="text-danger">{change.error}</p>}
    </form>
  </SlotDialog>;
}

// Moves a planned lot, or gives a waiting lot its first slot. Only batches that take the lot are offered.
export function MoveLot({ lot, request, date, refresh, onClose }) {
  const [day, setDay] = useState(''), [chosen, setChosen] = useState(''), [note, setNote] = useState(''), [approved, setApproved] = useState(false);
  const change = useSlotChange({ url: '/api/plan/slots?' + new URLSearchParams({ move: lot.slotKey, ...(day ? { day } : {}) }), request, onClose, refresh }), { data, busy } = change;
  const slots = data?.slots || [], keyOf = slot => slot.mc + ':' + slot.batch, pick = slots.find(slot => keyOf(slot) === chosen), now = data?.lot || lot, word = now.date ? 'Move' : 'Assign';
  const submit = event => { event.preventDefault(); if (!pick || !note.trim() || pick.lower && !approved) return;
    change.save({ action: pick.other ? 'swap' : now.date ? 'move' : 'assign', key: lot.slotKey, day: data.day, mc: pick.mc, batch: pick.batch, belowTarget: !!pick.lower, note: note.trim() }, () =>
      `${now.colour} ${now.fabric} is planned on ${place({ ...pick, date: data.day }, date)}.${pick.other ? ` ${pick.other.ids} took its place.` : ''}`, now.fixed || pick.other?.fixed); };
  return <SlotDialog {...change} title={word + ' lot ' + (now.ref || now.ids)} form="move-lot" wait="Finding suitable slots…" ready={pick && note.trim() && (!pick.lower || approved)} button={pick?.other ? 'Swap lots' : word + ' lot'} busyText="Saving and updating the plan…" onClose={onClose}
    description={[now.date ? 'Now ' + place(now, date) : 'No machine yet', now.colour, now.fabric, kg(now.kg)].filter(Boolean).join(' · ')}>
    <form id="move-lot" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      {data?.dates?.length > 0 && <Field label="Dyeing date"><Select disabled={busy} value={data.day} onChange={event => { setChosen(''); setDay(event.target.value); }}>{data.dates.map(row => <option key={row.date} value={row.date}>{date(row.date, 'ddd dd-mmm')} · {row.free ? plural(row.free, 'free slot') : 'no free slot'}</option>)}</Select></Field>}
      {!slots.length ? <p>{data?.dates?.some(row => row.free) ? 'No suitable slot on this date. Choose another date.' : 'No machine takes this lot under the load, colour, process and shade rules.'}</p>
        : <fieldset disabled={busy || change.loading} className="min-w-0"><legend className="mb-1.5 font-medium">Machine and batch</legend>
          <ul className="max-h-64 divide-y divide-border overflow-auto rounded-lg border border-border" aria-busy={change.loading}>{slots.map(slot => <li key={keyOf(slot)}><label className="flex min-h-10 items-start gap-2.5 px-3 py-2">
            <input type="radio" name="slot" className="mt-1" checked={chosen === keyOf(slot)} onChange={() => { setChosen(keyOf(slot)); setApproved(false); }}/>
            <span className="min-w-0 flex-1 break-words"><strong className="font-medium">{slot.mc} batch {slot.batch}</strong> · {slot.other ? 'Swap' : 'Free'}
              {slot.other && <span className="block text-xs text-muted-foreground">{[slot.other.ids, slot.other.colour, slot.other.fabric, kg(slot.other.kg), slot.other.prePlan && (slot.other.fixed ? 'Fixed DYE ON' : 'FIRST')].filter(Boolean).join(' · ')}</span>}</span>
            <span className="shrink-0">{percent(slot.load)}</span></label></li>)}</ul></fieldset>}
      {pick?.lower && <label className="flex items-start gap-2 rounded-lg bg-muted p-3"><input type="checkbox" className="mt-1" checked={approved} onChange={event => setApproved(event.target.checked)}/><span>Approve {kg(now.kg)} below the {kg(pick.lower.target)} target of {pick.mc}. Verified minimum {kg(pick.lower.min)}. {pick.lower.evidence}</span></label>}
      {slots.length > 0 && <Field label="Reason" required><Input maxLength={300} value={note} onChange={event => setNote(event.target.value)}/></Field>}
      <FixedDate date={date} rows={pick ? [now.fixed && now.fixed !== data.day && [now.ids, now.fixed, 'Saving records your agreement to the new date.'], pick.other?.fixed && pick.other.fixed !== now.date && [pick.other.ids, pick.other.fixed, 'It moves too, and saving records your agreement.']].filter(Boolean) : []}/>
      {change.error && <p role="alert" className="text-danger">{change.error}</p>}
    </form>
  </SlotDialog>;
}

export function MoveButton({ lot, ...tools }) {
  const [open, setOpen] = useState(false), word = lot.date || lot.day || lot.mc && lot.batch > 0 ? 'Move' : 'Assign';
  return <><button type="button" className="btn sm outline" aria-haspopup="dialog" aria-label={word + ' lot ' + (lot.ref || lot.ids)} onClick={() => setOpen(true)}>{word}</button>{open && <MoveLot lot={lot} {...tools} onClose={() => setOpen(false)}/>}</>;
}

// Everything a planner can do with a planned lot that is not issued. Priority does not limit any of it.
export default function LotSlotActions({ lot, planId, request, date, refresh }) {
  const [replacing, setReplacing] = useState(false), tools = { request, date, refresh };
  return <>
    <LotHold lot={lot} plan={{ planId }} request={request} refresh={refresh}/>
    <MoveButton lot={lot} {...tools}/>
    {lot.ref && lot.mc && lot.batch > 0 && <button type="button" className="btn sm outline" aria-haspopup="dialog" onClick={() => setReplacing(true)}>Replace</button>}
    {replacing && <ReplaceLot lot={lot} {...tools} onClose={() => setReplacing(false)}/>}
  </>;
}

// Slots that a planner fixed by hand, and those the current plan could not keep.
export function ManualSlots({ useRead, request, date, refresh }) {
  const { data, reload } = useRead('/api/plan/slots'), [busy, setBusy] = useState('');
  const slots = (data?.slots || []).filter(slot => !slot.hold);
  if (!slots.length) return null;
  const conflicts = slots.filter(slot => slot.status === 'conflict').length;
  const remove = async slot => { if (busy) return; setBusy(slot.key);
    const result = await request('/api/plan/slots', { action: 'release', key: slot.key, planId: data.planId, note: 'Manual slot removed' });
    setBusy(''); if (!result.ok) { toast.error(result.error); reload(); return; }
    toast.success('Manual slot removed. The plan chooses the slot of this lot again.'); reload(); refresh?.(); };
  return <details className="card pad mb12 noprint" open={conflicts > 0 || undefined}><summary>Slots set by a planner ({slots.length}){conflicts > 0 && ` · ${conflicts} to review`}</summary>
    <ul className="col gap8 mt8">{slots.map(slot => <li key={slot.key} className="row wrap gap8"><span className="grow"><strong>{date(slot.day, 'ddd dd-mmm')} · {slot.mc} batch {slot.batch}</strong> {slot.ids && ' · ' + slot.ids} · {slot.note}{slot.reason && <span className="small warn"> {slot.reason}</span>}</span>
      <button type="button" className="btn sm outline" disabled={!!busy} onClick={() => remove(slot)}>{busy === slot.key ? 'Removing…' : 'Remove'}</button></li>)}</ul></details>;
}

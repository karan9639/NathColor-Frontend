import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { LotHold, lotOrders } from './lot-hold.jsx';
import LotTags from './lot-tags.jsx';

const percent = load => Math.round((load || 0) * 100) + '%', kg = value => Math.round((value || 0) * 10) / 10 + ' KG';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const place = (row, date) => row.date ? `${date(row.date, 'ddd dd-mmm')}, ${row.mc} batch ${row.batch}` : 'no machine yet';

// Reads the choices, keeps the last ones on screen while others load, and saves one change of a slot.
function useSlotChange({ url, request, onClose, refresh }) {
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [fixed, setFixed] = useState(null), [rules, setRules] = useState(null);
  useEffect(() => { let live = true; setLoading(true);
    request(url).then(result => { if (live) { setData(result); setLoading(false); } });
    return () => { live = false; }; }, [url, request, attempt]);
  const save = async (body, done, dates, path = '/api/plan/slots') => {
    if (busy) return;
    setBusy(true); setError('');
    const result = await request(path, { ...body, planId: data.planId, ...(dates || fixed ? { fixedDate: true } : {}) });
    if (!result.ok) {
      if (result.code === 'OVERRIDE_REQUIRED') setRules(result.override);
      setBusy(false); setError([result.error, result.action].filter(Boolean).join(' '));
      if (result.code === 'FIXED_DATE_CHANGE') setFixed(result.fixed);
      if (result.code === 'PLAN_REVISION_CHANGED') setAttempt(n => n + 1);
      return;
    }
    toast.success(done(result), { duration: 7000 });
    onClose(); await refresh?.(result);
  };
  return { data, loading, busy, error, save, rules, setRules, retry: () => setAttempt(n => n + 1) };
}
const FixedDate = ({ rows, date }) => rows.length > 0 && <p role="alert" className="rounded-lg bg-muted p-3">{rows.map(([ids, day, text]) => `${ids} has a fixed DYE ON date ${date(day, 'ddd dd-mmm')}. ${text}`).join(' ')}</p>;

function SlotDialog({ title, description, form, loading, wait, data, retry, busy, busyText, button, ready, onClose, children }) {
  return <Dialog open className="max-w-2xl" title={title} description={description} closeDisabled={busy} dismissOnOutside={false} onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" form={form} loading={busy} disabled={!ready || loading}>{busy ? busyText : button}</Button></>}>
    {!data ? <p role="status" className="text-sm">{wait}</p>
      : !data.ok ? <p role="alert" className="text-sm text-danger">{data.error} <Button size="sm" variant="outline" onClick={retry}>Try again</Button></p>
      : data.stale ? <p role="alert" className="text-sm text-danger">This plan was made before machine choices were saved. Refresh the plan, then open this again.</p>
      : children}
  </Dialog>;
}

// The server decides which lots can take a batch and why the others cannot (slotCandidates); every picker shows that list.
export const SHOW = [['recommended', 'Recommended'], ['ready', 'Stock ready'], ['all', 'All compatible'], ['eligible', 'All draft and pending lots'], ['short', 'Stock short'], ['mapping', 'Fabric not mapped'], ['u3', 'U\u20113 arrangement'], ['override', 'Needs an exception'], ['approved', 'Approved'],
  ['preplan', 'Fixed DYE ON and FIRST'], ['existing', 'Existing and carried lots'], ['fresh', 'Fresh Pendency'], ['excluded', 'Not possible']];
export const RESULT = { recommended: ['good', 'Recommended'], compatible: ['', 'Compatible'], override: ['warn', 'Needs an exception'], prohibited: ['bad', 'Not possible'] };
const tone = { good: 'bg-success-soft text-success', warn: 'bg-accent-soft text-accent', bad: 'bg-danger-soft text-danger', '': 'bg-muted text-muted-foreground' };
const Result = ({ row }) => { const [kind, text] = RESULT[row.result] || RESULT.compatible; return <span className={'inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ' + tone[kind]}>{text}</span>; };
// A rule the planner may set aside for this one lot. It is named, confirmed and saved with the planner's name and reason.
const Exceptions = ({ rules, agreed, onChange }) => rules?.length > 0 && <div className="rounded-lg bg-accent-soft p-3"><p className="font-medium">This choice needs an exception</p><ul className="mt-1 list-disc pl-5">{rules.map(rule => <li key={rule.code}>{rule.text}</li>)}</ul>
  <label className="mt-2 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={agreed} onChange={event => onChange(event.target.checked)}/><span>I allow this for this lot. My name and the reason are saved.</span></label></div>;
export const Reasons = ({ left }) => left?.length > 0 && <p className="text-xs text-muted-foreground">Lots with stock that cannot use this batch: {left.map(row => `${row.lots} · ${row.why.toLowerCase()}`).join('; ')}.</p>;
const why = (row, date) => row.why || (row.best ? `First choice: ${row.stock === 'approved' ? 'approved' : 'stock ready'}${row.prePlan ? ', priority order' : ''}${row.req > 0 ? `, required ${date(row.req, 'dd-mmm')}` : ''}, fills ${percent(row.load)}.`
  : row.sameDay ? `Already planned on this date (${row.mc} batch ${row.batch}).` : row.earlier ? 'Planned earlier. This would delay it.' : row.fixed && row.date ? `Has a fixed DYE ON date, ${date(row.fixed, 'dd-mmm')}.` : '');

function useCandidates() {
  const [search, setSearch] = useState(''), [term, setTerm] = useState(''), [show, setShow] = useState(''), [chosen, setChosen] = useState('');
  useEffect(() => { const timer = setTimeout(() => setTerm(search.trim()), 250); return () => clearTimeout(timer); }, [search]);
  return { search, show, chosen, setChosen, query: { ...(term ? { q: term } : {}), ...(show ? { show } : {}) }, term,
    setSearch: value => { setSearch(value); setChosen(''); }, setShow: value => { setShow(value); setChosen(''); } };
}
function LotPicker({ data, list, pick, date, canEdit, disabled, loading }) {
  const rows = data.lots || [];
  const item = row => <><span className="min-w-0 flex-1 break-words"><strong className="font-medium">{row.colour}</strong> · {row.fabric} · {kg(row.kg)}
      <span className="block text-xs text-muted-foreground">{[row.ids, row.cust, row.req > 0 && 'Required ' + date(row.req, 'dd-mmm'), row.shade && row.shade.toLowerCase(), row.date ? 'Planned ' + place(row, date) : 'No machine yet'].filter(Boolean).join(' · ')}</span>
      <span className="mt-1 flex flex-wrap items-center gap-1"><Result row={row}/><LotTags labels={row.labels}/></span>{why(row, date) && <span className="block text-xs">{why(row, date)}</span>}</span><span className="shrink-0">{percent(row.load)}</span></>;
  return <>
    <div className="grid gap-2 sm:grid-cols-[1fr_auto]"><Input type="search" aria-label="Search lots" placeholder="Order, Job Card, lot, customer, fabric or colour" value={list.search} onChange={event => list.setSearch(event.target.value)}/>
      <Select aria-label="Show lots" value={data.show || 'all'} onChange={event => list.setShow(event.target.value)}>{SHOW.map(([key, label]) => <option key={key} value={key} disabled={!data.counts?.[key] && key !== data.show}>{label} ({data.counts?.[key] || 0})</option>)}</Select></div>
    {!rows.length ? <p role="status">{list.term ? 'No suitable lot matches this search.' : 'No waiting or planned lot fits this batch.'}</p>
      : <fieldset disabled={disabled || !canEdit} className="min-w-0" aria-busy={loading}><legend className="sr-only">Lots for this batch</legend>
        <ul className="max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border">{rows.map(row => <li key={row.key}>{row.result === 'prohibited' || !canEdit ? <div className="flex items-start gap-2.5 px-3 py-2">{item(row)}</div>
          : <label className="flex min-h-10 items-start gap-2.5 px-3 py-2"><input type="radio" name="lot" className="mt-1" checked={pick?.key === row.key} onChange={() => list.setChosen(row.key)}/>{item(row)}</label>}</li>)}</ul>
        {data.total > rows.length && <p className="mt-1 text-xs text-muted-foreground">Showing {rows.length} of {data.total}. Search to find another lot.</p>}</fieldset>}
    {data.stopped?.length > 0 && <div><p className="font-medium">Found, but not for this batch</p><ul className="mt-1 divide-y divide-border">{data.stopped.map(row => <li key={row.key} className="py-1.5">{row.ids} · {row.colour} {row.fabric} · {kg(row.kg)} <span className="text-muted-foreground">{row.why}. {row.date ? 'Planned ' + place(row, date) : 'No machine yet'}.</span></li>)}</ul></div>}
    {data.orders?.length > 0 && <div><p className="font-medium">Orders without a lot</p><ul className="mt-1 divide-y divide-border">{data.orders.map(row => <li key={row.oid} className="py-1.5">{row.oid} · {row.colour} {row.fabric} · {row.cust} <span className="text-muted-foreground">{row.why}</span></li>)}</ul></div>}
    {!list.term && <Reasons left={data.left}/>}
  </>;
}
// The exceptions of the chosen lot: those the list knows, or the one the server found while saving.
function useExceptions(pick, change) {
  const [agreed, setAgreed] = useState(false), key = pick && (pick.key || pick.mc + pick.batch), found = change.rules, setFound = change.setRules;
  useEffect(() => { setAgreed(false); setFound(null); }, [key]);
  const rules = [...new Map([...(pick?.override || []), ...(found || [])].map(rule => [rule.code, rule])).values()];
  return { agreed, setAgreed, rules: rules.length ? rules : null, blocked: rules.length > 0 && !agreed, override: rules.length && agreed ? { override: rules.map(rule => rule.code) } : {} };
}
const NotReady = ({ pick }) => pick && !pick.ready && <p>This lot keeps the batch, but it cannot be issued until its material is ready or approved.</p>;

// The lots for one empty batch. A planned lot moves here; a lot without a machine gets its first slot.
export function SuggestLots({ slot, request, date, refresh, canEdit, onClose }) {
  const list = useCandidates(), [note, setNote] = useState('');
  const change = useSlotChange({ url: '/api/plan/slots?' + new URLSearchParams({ suggest: 1, day: slot.date, mc: slot.mc, batch: slot.batch, ...list.query }), request, onClose, refresh }), { data, busy } = change;
  const lots = (data?.lots || []).filter(row => row.result !== 'prohibited'), pick = lots.find(row => row.key === list.chosen) || (!list.chosen && !list.term && lots.find(row => row.best)) || null;
  const { agreed, setAgreed, rules, blocked, override } = useExceptions(pick, change);
  const submit = event => { event.preventDefault(); if (!pick || blocked) return;
    if (slot.issued) return change.save({ day: slot.date, note: note.trim(), lots: [{ key: pick.key, mc: slot.mc, batch: slot.batch, ...override }] }, () => `${pick.colour} ${pick.fabric} is issued for ${date(slot.date, 'ddd dd-mmm')}, ${slot.mc} batch ${slot.batch}.`, pick.fixed, '/api/issue/add');
    change.save({ action: pick.date ? 'move' : 'assign', key: pick.key, day: slot.date, mc: slot.mc, batch: slot.batch, note: note.trim() || 'Suggested lot accepted', ...override }, () => `${pick.colour} ${pick.fabric} is planned in ${slot.mc} batch ${slot.batch}.`, pick.fixed); };
  return <SlotDialog {...change} title={`${slot.issued ? 'Add a lot to this issue' : 'Empty batch'} · ${slot.mc} batch ${slot.batch}`} form="suggest-lot" wait="Finding suitable lots…" ready={canEdit && pick && !blocked && (!rules || note.trim())} button={slot.issued ? 'Issue this lot' : 'Plan this lot'} busyText="Updating the plan…" onClose={onClose}
    description={data?.slot ? `${date(slot.date, 'ddd dd-mmm')} · takes ${kg(data.slot.min)} to ${kg(data.slot.max)}${data.slot.ded ? ' · ' + data.slot.ded + ' only' : ''}` : date(slot.date, 'ddd dd-mmm')}>
    <form id="suggest-lot" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      <LotPicker data={data || {}} list={list} pick={pick} date={date} canEdit={canEdit} disabled={busy} loading={change.loading}/>
      {pick && canEdit && <><Exceptions rules={rules} agreed={agreed} onChange={setAgreed}/><Field label={rules ? 'Reason' : 'Reason (optional)'} required={!!rules}><Input maxLength={300} value={note} onChange={event => setNote(event.target.value)}/></Field><NotReady pick={pick}/>
        <FixedDate date={date} rows={pick.fixed && pick.fixed !== slot.date ? [[pick.ids, pick.fixed, 'Saving records your agreement to the new date.']] : []}/></>}
      {change.error && <p role="alert" className="text-danger">{change.error}</p>}
    </form>
  </SlotDialog>;
}

// Gives the machine slot of one lot to another lot. The first lot keeps its demand and priority and takes its next slot.
function ReplaceLot({ lot, request, date, refresh, onClose }) {
  const list = useCandidates(), [note, setNote] = useState('');
  const change = useSlotChange({ url: '/api/plan/slots?' + new URLSearchParams({ replace: lot.ref, ...list.query }), request, onClose, refresh }), { data, busy } = change;
  const target = data?.target, pick = (data?.lots || []).find(row => row.key === list.chosen && row.result !== 'prohibited') || null;
  const { agreed, setAgreed, rules, blocked, override } = useExceptions(pick, change);
  const submit = event => { event.preventDefault(); if (!pick || blocked || !note.trim()) return;
    change.save({ action: 'replace', key: pick.key, day: target.date, mc: target.mc, batch: target.batch, note: note.trim(), ...override }, result =>
      `${pick.colour} ${pick.fabric} now has ${target.mc} batch ${target.batch}. ${target.ids} ${result.displaced?.date ? 'moved to ' + place(result.displaced, date) : 'waits for a free slot'}.`, target.fixed || pick.fixed); };
  return <SlotDialog {...change} title={'Replace lot ' + lot.ref} form="replace-lot" wait="Finding compatible lots…" ready={pick && !blocked && note.trim()} button="Replace lot" busyText="Replacing and updating the plan…" onClose={onClose}
    description={target ? `${target.mc} batch ${target.batch}, ${date(target.date, 'ddd dd-mmm')} · ${target.colour} ${target.fabric} · ${kg(target.kg)} of ${kg(target.cap)} (${percent(target.load)})${target.prePlan ? ' · ' + (target.fixed ? 'Fixed DYE ON' : 'FIRST') : ''}` : ''}>
    <form id="replace-lot" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      <LotPicker data={data || {}} list={list} pick={pick} date={date} canEdit disabled={busy} loading={change.loading}/>
      {pick && <><Exceptions rules={rules} agreed={agreed} onChange={setAgreed}/><Field label="Reason" required><Input maxLength={300} value={note} onChange={event => setNote(event.target.value)}/></Field>
        <p>Load {percent(target.load)} → {percent(pick.load)}. {target.ids} takes its next possible slot{target.prePlan ? ' and keeps its priority' : ''}. It is not put on hold.</p><NotReady pick={pick}/></>}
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
  const { agreed, setAgreed, rules, blocked, override } = useExceptions(pick, change);
  const submit = event => { event.preventDefault(); if (!pick || blocked || !note.trim() || pick.lower && !approved) return;
    change.save({ action: pick.other ? 'swap' : now.date ? 'move' : 'assign', key: lot.slotKey, day: data.day, mc: pick.mc, batch: pick.batch, belowTarget: !!pick.lower, note: note.trim(), ...override }, () =>
      `${now.colour} ${now.fabric} is planned on ${place({ ...pick, date: data.day }, date)}.${pick.other ? ` ${pick.other.ids} took its place.` : ''}`, now.fixed || pick.other?.fixed); };
  return <SlotDialog {...change} title={word + ' lot ' + (now.ref || now.ids)} form="move-lot" wait="Finding suitable slots…" ready={pick && !blocked && note.trim() && (!pick.lower || approved)} button={pick?.other ? 'Swap lots' : word + ' lot'} busyText="Saving and updating the plan…" onClose={onClose}
    description={[now.date ? 'Now ' + place(now, date) : 'No machine yet', now.colour, now.fabric, kg(now.kg)].filter(Boolean).join(' · ')}>
    <form id="move-lot" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      {data?.dates?.length > 0 && <Field label="Dyeing date"><Select disabled={busy} value={data.day} onChange={event => { setChosen(''); setDay(event.target.value); }}>{data.dates.map(row => <option key={row.date} value={row.date}>{date(row.date, 'ddd dd-mmm')} · {row.free ? plural(row.free, 'free slot') : 'no free slot'}</option>)}</Select></Field>}
      {!slots.length ? <p>{data?.dates?.some(row => row.free) ? 'No suitable slot on this date. Choose another date.' : 'No machine takes this lot under the load, colour, process and shade rules.'}</p>
        : <fieldset disabled={busy || change.loading} className="min-w-0"><legend className="mb-1.5 font-medium">Machine and batch</legend>
          <ul className="max-h-64 divide-y divide-border overflow-auto rounded-lg border border-border" aria-busy={change.loading}>{slots.map(slot => <li key={keyOf(slot)}><label className="flex min-h-10 items-start gap-2.5 px-3 py-2">
            <input type="radio" name="slot" className="mt-1" checked={chosen === keyOf(slot)} onChange={() => { setChosen(keyOf(slot)); setApproved(false); }}/>
            <span className="min-w-0 flex-1 break-words"><strong className="font-medium">{slot.mc} batch {slot.batch}</strong> · {slot.other ? 'Swap' : slot.override ? 'Free, needs an exception' : 'Free'}
              {slot.other && <span className="block text-xs text-muted-foreground">{[slot.other.ids, slot.other.colour, slot.other.fabric, kg(slot.other.kg)].filter(Boolean).join(' · ')}<LotTags labels={slot.other.labels}/></span>}</span>
            <span className="shrink-0">{percent(slot.load)}</span></label></li>)}</ul></fieldset>}
      {pick && <Exceptions rules={rules} agreed={agreed} onChange={setAgreed}/>}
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
// Plan the whole orders of a lot first, or give them a fixed dyeing date. The plan is calculated once, and nothing is issued.
function PriorityDialog({ lot, request, refresh, onClose }) {
  const [day, setDay] = useState(''), [mode, setMode] = useState('first'), [busy, setBusy] = useState(false), [error, setError] = useState(''), ids = lotOrders(lot);
  const save = async () => {
    if (mode === 'date' && !day) { setError('Choose the dyeing date.'); return; }
    setBusy(true); setError('');
    const list = await request('/api/plan/lines?limit=1&q=' + encodeURIComponent(ids[0]));
    const result = list.ok ? await request('/api/plan/orders/bulk', { action: mode === 'first' ? 'prioritize' : 'preplan', ids, revision: list.revision, ...(mode === 'date' ? { day, note: 'Machine Plan' } : {}) }) : list;
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    if (result.unchanged) { setError('These orders already have a priority or a fixed date. Change it on Pre-plan.'); return; }
    if (result.error) toast.error('Saved, but the plan was not updated: ' + result.error); else toast.success(result.n + (result.n === 1 ? ' order' : ' orders') + (mode === 'first' ? ' planned first.' : ' set to this dyeing date.'));
    onClose(); refresh?.();
  };
  return <Dialog open title="Priority and dyeing date" description={plural(ids.length, 'order') + ': ' + ids.slice(0, 6).join(', ') + (ids.length > 6 ? ' …' : '')} onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy} onClick={save}>{busy ? 'Updating the plan…' : 'Save'}</Button></>}>
    <div className="space-y-3 text-sm">
      <label className="flex items-center gap-2"><input type="radio" name="priority" checked={mode === 'first'} onChange={() => setMode('first')}/>Plan first, on the earliest possible date</label>
      <label className="flex flex-wrap items-center gap-2"><input type="radio" name="priority" checked={mode === 'date'} onChange={() => setMode('date')}/>Fixed dyeing date
        <Input type="date" className="w-44" aria-label="Fixed dyeing date" value={day} onChange={event => { setDay(event.target.value); setMode('date'); }}/></label>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>
  </Dialog>;
}

export default function LotSlotActions({ lot, planId, request, date, refresh }) {
  const [replacing, setReplacing] = useState(false), [priority, setPriority] = useState(false), tools = { request, date, refresh };
  return <>
    <LotHold lot={lot} plan={{ planId }} request={request} refresh={refresh}/>
    <MoveButton lot={lot} {...tools}/>
    {lot.ref && lot.mc && lot.batch > 0 && <button type="button" className="btn sm outline" aria-haspopup="dialog" onClick={() => setReplacing(true)}>Replace</button>}
    {!lot.isBk && lotOrders(lot).length > 0 && <button type="button" className="btn sm outline" aria-haspopup="dialog" onClick={() => setPriority(true)}>Priority</button>}
    {priority && <PriorityDialog lot={lot} request={request} refresh={refresh} onClose={() => setPriority(false)}/>}
    {replacing && <ReplaceLot lot={lot} {...tools} onClose={() => setReplacing(false)}/>}
  </>;
}

// Slots that a planner fixed by hand, and those the current plan could not keep.
export function ManualSlots({ useRead, request, date, refresh }) {
  const { data, reload } = useRead('/api/plan/slots'), [busy, setBusy] = useState('');
  const slots = (data?.slots || []).filter(slot => !slot.hold).sort((a, b) => (b.status === 'conflict') - (a.status === 'conflict'));
  if (!slots.length) return null;
  const conflicts = slots.filter(slot => slot.status === 'conflict').length;
  const remove = async slot => { if (busy) return; setBusy(slot.key);
    const result = await request('/api/plan/slots', { action: 'release', key: slot.key, planId: data.planId, note: 'Manual slot removed' });
    setBusy(''); if (!result.ok) { toast.error(result.error); reload(); return; }
    toast.success('Manual slot removed. The plan chooses the slot of this lot again.'); reload(); refresh?.(); };
  return <details className="card plan-fold mb12 noprint"><summary>Slots set by a planner ({slots.length}){conflicts > 0 && <strong className="warn"> · {conflicts} to review</strong>}</summary>
    <ul className="col gap8 mt8">{slots.map(slot => <li key={slot.key} className="row wrap gap8"><span className="grow"><strong>{date(slot.day, 'ddd dd-mmm')} · {slot.mc} batch {slot.batch}</strong> {slot.ids && ' · ' + slot.ids} · {slot.note}{slot.reason && <span className="small warn"> {slot.reason}</span>}</span>
      <button type="button" className="btn sm outline" disabled={!!busy} onClick={() => remove(slot)}>{busy === slot.key ? 'Removing…' : 'Remove'}</button></li>)}</ul></details>;
}

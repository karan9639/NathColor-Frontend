import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { errorMessage } from '@/services/http/client';
import { readOrderHoldEligibility, readOrderLines, requestOrderHold, saveOrderHold } from '@/services/order-holds.service';

export const HOLD_REASONS = ['Buyer / customer hold', 'Greige not ready', 'Lab dip / shade', 'Payment / credit hold', 'Quality issue', 'Other'];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const NAMES = { order: 'order', lot: 'lot', issued: 'lot' };

// What the action does to the record. Said the same way on every page.
const IMPACT = {
  order: {
    hold: 'Held orders leave the plan. A prepared lot that shares one of them waits as a whole.',
    release: 'The orders return to planning with the same priority. Stock and machine rules are checked again.',
    request: 'The planner receives the request and decides. Nothing changes until then.',
  },
  lot: {
    hold: 'The lot gives its machine slot to other work and is not split.',
    release: 'The lot returns to planning with the same priority. Stock and machine rules are checked again.',
    change: 'The lot stays on hold.',
  },
  issued: {
    hold: 'Production of this lot stops. Its lot number, issue record and stock reservation stay.',
    release: 'Production of this lot can continue. Its lot number, issue record and stock reservation do not change.',
  },
};
const WORDS = {
  hold: { title: 'Hold', button: 'Hold', busy: 'Holding' },
  release: { title: 'Release', button: 'Release', busy: 'Releasing' },
  change: { title: 'Change hold of', button: 'Save', busy: 'Saving' },
  request: { title: 'Ask to hold', button: 'Send request for', busy: 'Sending request for' },
};

const dayText = iso => iso.split('-').reverse().join('/');
// The first day a Release Date can have: tomorrow at the factory.
export const firstReleaseDate = () => new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export function holdResult(result, action, kind = 'order', until = '') {
  const held = until ? `on hold until ${dayText(until)}.` : 'on hold until released.';
  const done = action === 'change' ? `Hold saved: ${held}` : `${plural(result.n ?? 1, NAMES[kind])} ${{ hold: held, release: 'released. Planning eligibility restored.', request: 'sent to the planner.' }[action]}`;
  const kept = (result.kept || []).map(row => `${row.id} is still on hold: ${row.why}.`).join(' ');
  const skipped = result.skipped || [];
  const left = skipped.length ? `${skipped.length} not changed: ${skipped.slice(0, 5).map(row => row.id + ' · ' + row.reason).join(' ')}` : '';
  const plan = result.planError ? 'The plan was not updated: ' + result.planError : result.replanned ? 'Plan updated.' : '';
  return { text: [done, kept, left, plan].filter(Boolean).join(' '), warn: !!(left || kept || result.planError) };
}

// What usually holds an order at planning. A merchandiser asks for a buyer's reason first.
const USUAL_REASON = 'Greige not ready';
export const holdValue = ({ why = '', release = '', note = '' } = {}, usual = USUAL_REASON) => {
  const known = !why || HOLD_REASONS.includes(why);
  return { reason: why ? known ? why : 'Other' : usual, other: known ? '' : why, release, note };
};
export const holdWhy = value => value.reason === 'Other' ? value.other.trim() : value.reason;

export function HoldFields({ value, onChange, releaseDate = true, locked }) {
  const set = key => event => onChange({ ...value, [key]: event.target.value });
  return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Reason" required className={releaseDate ? '' : 'sm:col-span-2'}><Select disabled={locked} value={value.reason} onChange={set('reason')}>{HOLD_REASONS.map(reason => <option key={reason}>{reason}</option>)}</Select></Field>
    {releaseDate && <Field label="Release Date (optional)" hint={value.release ? 'Released automatically on this date.' : 'Without a date it waits until you release it.'}><Input type="date" min={firstReleaseDate()} value={value.release} onChange={set('release')}/></Field>}
    {value.reason === 'Other' && <Field label="What is the reason?" required className="sm:col-span-2"><Input maxLength={300} disabled={locked} value={value.other} onChange={set('other')}/></Field>}
    <Field label="Note (optional)" className="sm:col-span-2"><Input maxLength={300} value={value.note} onChange={set('note')}/></Field>
  </div>;
}

// The one Hold / Release form. records: [{id, name, detail, blocked}]. A blocked record is listed with its reason and is never sent.
// `save(ids, {why, release, note})` keeps the rules of its own endpoint; it throws, or returns {ok:false,error}, when nothing was saved.
// `scope`: {value, onChange, choices: [[value, label]]} when more than one part of the record can be held. `notes`: what else this hold means.
export function HoldDialog({ kind = 'order', action, records, loading, problem, retry, name = '', scope, notes = [], initial, save, onSaved, onClose }) {
  const [value, setValue] = useState(() => holdValue(initial, action === 'request' ? HOLD_REASONS[0] : undefined));
  const [left, setLeft] = useState(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const words = WORDS[action], holding = action !== 'release';
  const open = records.filter(row => !row.blocked), chosen = open.filter(row => !left.has(row.id)), releaseDate = action === 'hold' || action === 'change';
  const several = records.length > 1, count = several ? plural(chosen.length, NAMES[kind]) : NAMES[kind];
  const missing = holding && !holdWhy(value);
  const toggle = (id, on) => setLeft(old => { const next = new Set(old); if (on) next.delete(id); else next.add(id); return next; });
  const submit = async event => {
    event.preventDefault();
    if (busy || loading || problem || missing || !chosen.length) return;
    setBusy(true); setError('');
    try {
      const result = await save(chosen.map(row => row.id), { why: holding ? holdWhy(value) : '', release: releaseDate ? value.release : '', note: value.note.trim() });
      if (result?.ok === false) throw new Error(result.error || 'Nothing was changed. Refresh and try again.');
      const said = holdResult(result || {}, action, kind, releaseDate ? value.release : '');
      (said.warn ? toast.warning : toast.success)(said.text, { duration: said.warn ? 9000 : 4000 });
      onClose();
      await onSaved?.(result);
    } catch (failure) { setError(errorMessage(failure)); setBusy(false); }
  };
  const row = item => <><strong className="font-medium">{item.name || item.id}</strong>{item.detail && <span className="text-muted-foreground"> · {item.detail}</span>}{item.blocked && <span className="block text-xs text-danger">{item.blocked}</span>}</>;
  return <Dialog open title={name ? words.title + ' ' + name : several ? `${words.title} ${NAMES[kind]}s` : `${words.title} ${NAMES[kind]} ${records[0]?.name || records[0]?.id || ''}`} closeDisabled={busy} dismissOnOutside={false}
    onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
      <Button type="submit" form="hold-form" loading={busy} disabled={loading || !!problem || missing || !chosen.length}>{busy ? `${words.busy} ${action === 'change' ? 'hold' : count}…` : action === 'change' ? words.button : `${words.button} ${count}`}</Button></>}>
    <form id="hold-form" className="flex flex-col gap-3 text-sm" onSubmit={submit}>
      {scope && <fieldset disabled={busy} className="flex flex-wrap gap-x-5 gap-y-1"><legend className="mb-1 font-medium">What to hold</legend>
        {scope.choices.map(([key, label]) => <label key={key} className="flex min-h-10 items-center gap-2"><input type="radio" name="hold-scope" checked={scope.value === key} onChange={() => { setLeft(new Set()); setError(''); scope.onChange(key); }}/>{label}</label>)}</fieldset>}
      {several ? <fieldset disabled={busy} className="min-w-0">
        <legend className="mb-1.5 flex w-full flex-wrap items-center gap-x-3 gap-y-1"><span className="font-medium">{chosen.length} of {records.length} selected</span>
          <Button size="sm" variant="ghost" onClick={() => setLeft(new Set())}>All</Button><Button size="sm" variant="ghost" onClick={() => setLeft(new Set(records.map(item => item.id)))}>None</Button></legend>
        <ul className="max-h-60 divide-y divide-border overflow-auto rounded-lg border border-border">{records.map(item => <li key={item.id}>
          <label className="flex min-h-10 items-start gap-2.5 px-3 py-2"><input type="checkbox" className="mt-1" disabled={!!item.blocked} checked={!item.blocked && !left.has(item.id)} onChange={event => toggle(item.id, event.target.checked)}/>
            <span className="min-w-0 break-words">{row(item)}</span></label></li>)}</ul>
      </fieldset> : records.map(item => <p key={item.id} className="break-words">{row(item)}</p>)}
      {loading && <p role="status" className="text-muted-foreground">Checking {several ? 'the selected records' : 'this record'}…</p>}
      {problem && <p role="alert" className="text-danger">{problem} {retry && <Button size="sm" variant="outline" onClick={retry}>Try again</Button>}</p>}
      {holding && <HoldFields value={value} onChange={setValue} releaseDate={releaseDate}/>}
      <p className="text-muted-foreground">{[IMPACT[kind][action], ...notes].join(' ')}</p>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </form>
  </Dialog>;
}

export const HOLD_REFRESH = ['order-hold-eligibility', 'workspace-order', 'unified-orders', 'planning-overview', 'planning-exceptions', 'dashboard-overview'];

// Hold, release or request a hold for Order IDs. The server decides which orders allow it; its reason is shown beside each one.
export function OrderHold({ ids, action, why, onClose, onSaved }) {
  const cache = useQueryClient(), requesting = action === 'request';
  const lookup = useQuery({ queryKey: ['order-hold-eligibility', ids, requesting], staleTime: 0,
    queryFn: ({ signal }) => requesting ? readOrderLines(ids, signal) : readOrderHoldEligibility(ids, signal) });
  const found = new Map((lookup.data || []).map(row => [String(row.id).toUpperCase(), row]));
  const records = ids.map(id => { const row = found.get(String(id).toUpperCase()); return { id, name: row?.name, detail: row?.detail, blocked: requesting ? '' : row?.[action] || '' }; });
  const save = (chosen, form) => requesting ? requestOrderHold(chosen, form) : saveOrderHold(chosen, action, form);
  return <HoldDialog kind="order" action={action} records={records} loading={lookup.isPending} problem={!requesting && lookup.isError ? errorMessage(lookup.error) : ''} retry={() => lookup.refetch()}
    initial={{ why }} save={save} onClose={onClose} onSaved={result => { for (const key of HOLD_REFRESH) void cache.invalidateQueries({ queryKey: [key] }); return onSaved?.(result); }}/>;
}

// Takes issued lots back into the plan. The server decides per lot what is possible; this dialog shows it and sends the choice.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { lotHref, plannerHref } from './navigation.js';

const kg = value => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value || 0) + ' KG';
const lots = n => `${n} ${n === 1 ? 'lot' : 'lots'}`;
const whereTo = (day, row) => row.act === 'closing' ? plannerHref('closings/' + day) + '?q=' + encodeURIComponent(row.ref) : row.act === 'finishing' ? plannerHref('finishing') + '?q=' + encodeURIComponent(row.ref) : lotHref(day, row.ref);

export default function UndoIssue({ day, only = null, request, date, refresh, onClose }) {
  const [data, setData] = useState(null), [turn, setTurn] = useState(0), [picked, setPicked] = useState(null), [note, setNote] = useState(''), [search, setSearch] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { let live = true;
    request('/api/issue/lots?day=' + day).then(result => { if (!live) return; setData(result);
      const rows = result.rows || [], one = only && rows.find(row => row.ref === only);
      setPicked(new Set(one ? one.state === 'blocked' ? [] : [one.ref, ...one.linked] : rows.filter(row => row.state === 'free' && row.linked.every(ref => rows.find(x => x.ref.toUpperCase() === ref)?.state === 'free')).map(row => row.ref))); });
    return () => { live = false; }; }, [day, only, request, turn]);
  const rows = useMemo(() => (data?.rows || []).map(row => ({ ...row, linked: row.linked.map(ref => data.rows.find(x => x.ref.toUpperCase() === ref)?.ref || ref) })), [data]);
  const able = rows.filter(row => row.state !== 'blocked'), blocked = rows.filter(row => row.state === 'blocked' && (!only || row.ref === only)), chosen = able.filter(row => picked?.has(row.ref)), correct = chosen.filter(row => row.state === 'correct');
  const words = search.trim().toUpperCase().split(/\s+/).filter(Boolean), shown = able.filter(row => (!only || picked?.has(row.ref) || row.ref === only) && words.every(word => [row.ref, row.ids, row.cust, row.mc, row.colour, row.fabric].join(' ').toUpperCase().includes(word)));
  const toggle = row => setPicked(old => { const next = new Set(old), group = [row.ref, ...row.linked]; group.forEach(ref => old.has(row.ref) ? next.delete(ref) : next.add(ref)); return next; });
  const all = shown.length > 0 && shown.every(row => picked?.has(row.ref));
  async function save() {
    if (busy) return;
    setBusy(true); setError('');
    const result = await request('/api/issue/undo', { day, refs: chosen.map(row => row.ref), version: data.version, note: note.trim(), ...(correct.length ? { correct: true } : {}) });
    setBusy(false);
    if (!result.ok) { setError(result.error); if (result.status === 409 || result.code) setTurn(n => n + 1); return; }
    toast.success(`${lots(result.lots)} (${kg(result.kg)}) of ${date(day, 'ddd dd-mmm')} went back into the plan.`, { duration: 7000 });
    if (result.planError) toast.error(result.planError);
    onClose(); await refresh?.(result);
  }
  const whole = chosen.length > 0 && chosen.length === rows.length;
  return <Dialog open className="max-w-3xl" title={only ? 'Take back lot ' + only : 'Undo Issue'} description={date(day, 'dddd dd-mmm-yyyy')} closeDisabled={busy} dismissOnOutside={false} onOpenChange={next => !next && !busy && onClose()}
    footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="danger" loading={busy} disabled={!chosen.length || correct.length > 0 && note.trim().length < 3} onClick={save}>{busy ? 'Updating the plan…' : whole ? `Undo the whole issue (${lots(chosen.length)})` : `Take back ${lots(chosen.length)}`}</Button></>}>
    {!data ? <p role="status" className="text-sm">Checking the issued lots…</p> : !data.ok ? <p role="alert" className="text-sm text-danger">{data.error}</p> : <div className="space-y-3 text-sm">
      <p>Lots taken back return to the draft plan with their orders and priority. Their stock reservation, machine batch and pending work are released. Tell the departments that already have this plan.</p>
      {!only && able.length > 6 && <Input type="search" aria-label="Find an issued lot" placeholder="Order, lot, customer, machine, fabric or colour" value={search} onChange={event => setSearch(event.target.value)}/>}
      {able.length > 0 ? <div className="max-h-80 overflow-auto rounded-lg border border-border">
        {!only && <label className="sticky top-0 flex items-center gap-2.5 border-b border-border bg-surface px-3 py-2 font-medium"><input type="checkbox" checked={all} disabled={busy} onChange={() => setPicked(old => { const next = new Set(old); shown.forEach(row => [row.ref, ...row.linked].forEach(ref => all ? next.delete(ref) : next.add(ref))); return next; })}/>{words.length ? 'All found' : 'All'} ({shown.length})</label>}
        <ul className="divide-y divide-border">{shown.map(row => <li key={row.ref}><label className="flex items-start gap-2.5 px-3 py-2"><input type="checkbox" className="mt-1" disabled={busy} checked={!!picked?.has(row.ref)} onChange={() => toggle(row)}/>
          <span className="min-w-0 flex-1 break-words"><strong className="font-medium">{row.mc} batch {row.batch}</strong> · {row.colour} {row.fabric}<span className="block text-xs text-muted-foreground">{[row.ref, row.ids, row.cust].filter(Boolean).join(' · ')}</span>
            {row.linked.length > 0 && <span className="block text-xs">Shares an order line with {row.linked.join(', ')}. They go back together.</span>}{row.state === 'correct' && <span className="block text-xs text-accent">{row.text}</span>}</span><span className="shrink-0 tabular-nums">{kg(row.kg)}</span></label></li>)}</ul></div>
        : <p role="status">No lot of this date can go back.</p>}
      {correct.length > 0 && <Field label="Reason for the correction" required><Input maxLength={300} value={note} onChange={event => setNote(event.target.value)} placeholder="For example: greige returned to store"/></Field>}
      {blocked.length > 0 && <details open={!able.length || !!only}><summary className="cursor-pointer font-medium">{lots(blocked.length)} stay issued because work is recorded</summary>
        <ul className="mt-2 max-h-56 space-y-1.5 overflow-auto">{blocked.map(row => <li key={row.ref}><ContextLink className="font-medium text-primary hover:underline" to={whereTo(day, row)}>{row.ref}</ContextLink> · {row.text}</li>)}</ul></details>}
      {data.history?.length > 0 && <details><summary className="cursor-pointer">Taken back before ({data.history.length})</summary><ul className="mt-2 space-y-1 text-xs">{data.history.map(row => <li key={row.id}>{date(row.at, 'dd-mmm-yyyy')} · {row.by} · {row.refs ? row.refs.join(', ') : `whole issue, ${lots(row.lots)}`}{row.note && ' · ' + row.note}</li>)}</ul></details>}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </div>}
  </Dialog>;
}

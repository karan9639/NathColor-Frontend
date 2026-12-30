import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { HoldFields, holdValue, holdWhy } from '@/components/planning/hold-dialog';

const CLOSED = 'Customer short closed / cancelled';
// One row of the Holds list: a hold, a planning priority or an own swatch of an order.
export default function HoldRow({ row, request, isoDate, notify, onClose, onSaved }) {
  const held = row.hold === 'Y', closure = held && row.why === CLOSED;
  const [form, setForm] = useState({ oid: row.oid || '', so: row.so || '', hold: held || row.hold === true, pri: row.pri ?? '', own: row.own === 'Y', text: row.hold ? '' : row.why || '' });
  const [hold, setHold] = useState(() => holdValue({ why: closure ? '' : row.why || '', release: row.manual === 1 ? '' : isoDate(row.release), note: row.note || '' }));
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [removing, setRemoving] = useState(false);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
  const run = async (name, path, body, done) => {
    if (busy) return;
    setBusy(name); setError('');
    const result = await request(path, body);
    if (!result.ok) { setBusy(''); setError(result.error); return; }
    notify([done, ...(result.kept || []).map(kept => `${kept.id} is still on hold: ${kept.why}.`)].join(' ') + (result.planError ? ' The plan was not updated: ' + result.planError : result.replanned ? ' Plan updated.' : ''), result.planError ? 'warn' : 'ok');
    onSaved();
  };
  const missing = !form.oid.trim() && !form.so.trim() || form.hold && !closure && !holdWhy(hold);
  const save = event => { event.preventDefault(); if (!missing) run('save', '/api/holds/save', { id: row.id, oid: form.oid, so: form.oid.trim() ? '' : form.so, pri: form.pri, own: form.own, since: row.since, note: hold.note,
    hold: form.hold, why: closure ? row.why : form.hold ? holdWhy(hold) : held ? row.why : form.text, release: form.hold ? hold.release : '' }, 'Saved.'); };
  return <Dialog open title={closure ? 'Customer closure' : row.id ? 'Hold and priority' : 'Add a hold or priority'} closeDisabled={!!busy} dismissOnOutside={false} onOpenChange={next => !next && !busy && onClose()}
    footer={removing ? <><p className="mr-auto self-center text-sm">The order returns to normal planning.</p><Button variant="outline" disabled={!!busy} onClick={() => setRemoving(false)}>Keep</Button>
      <Button variant="danger" loading={busy === 'delete'} onClick={() => run('delete', '/api/holds/delete', { id: row.id }, 'Row deleted.')}>{busy === 'delete' ? 'Deleting…' : 'Delete row'}</Button></>
      : <>{row.id && !closure && <Button variant="ghost" className="mr-auto text-danger" disabled={!!busy} onClick={() => setRemoving(true)}>Delete</Button>}
        <Button variant="outline" disabled={!!busy} onClick={onClose}>Cancel</Button><Button type="submit" form="hold-row" loading={!!busy} disabled={missing}>{busy ? 'Saving and updating the plan…' : 'Save'}</Button></>}>
    <form id="hold-row" className="flex flex-col gap-3 text-sm" onSubmit={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Order ID" hint="One order line"><Input value={form.oid} disabled={held} onChange={event => set('oid', event.target.value)}/></Field>
        <Field label="or Order No." hint="Every line of the order"><Input value={form.so} disabled={held || !!form.oid.trim()} onChange={event => set('so', event.target.value)}/></Field>
      </div>
      <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={form.hold} onChange={event => set('hold', event.target.checked)}/>On hold</label>
      {closure ? <><p>{row.why}. To reopen the order, clear the hold and enter the reason below.</p><Field label="Note" required={!form.hold}><Input maxLength={500} value={hold.note} onChange={event => setHold({ ...hold, note: event.target.value })}/></Field></>
        : form.hold && <HoldFields value={hold} onChange={setHold}/>}
      {held && !closure && row.manual === 1 && row.release > 0 && !hold.release && <p className="text-muted-foreground">Old review date {isoDate(row.release).split('-').reverse().join('/')}. It was a reminder and does not release the order.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Priority" hint="1 is planned first"><Select value={form.pri} onChange={event => set('pri', event.target.value)}><option value="">Default</option>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</Select></Field>
        {!form.hold && !held && <Field label="Note"><Input maxLength={300} value={form.text} onChange={event => set('text', event.target.value)}/></Field>}
      </div>
      <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={form.own} onChange={event => set('own', event.target.checked)}/>Own swatch: always its own lot</label>
      {error && <p role="alert" className="text-danger">{error}</p>}
    </form>
  </Dialog>;
}

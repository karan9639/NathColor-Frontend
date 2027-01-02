import { useEntrySelection } from '../hooks/use-entry-state.js';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { useUrlSearch } from '../hooks/use-workspace-query.js';
import { exportRowsToXlsx } from '../utils/spreadsheet.js';
import { todayISO } from '../utils/plant-date.js';
import { OrderHold } from '@/components/planning/hold-dialog';
import { OrderReview } from './order-review.jsx';
import { plannerHref } from './navigation.js';
import { WorkExcel } from './work-excel.jsx';

const tones = { planned: 'good', moved: 'crit', production: 'info', booked: 'good', partial: 'warn', saved: 'info', failed: 'crit', jobcard: 'info', issued: 'info', closed: 'good', held: 'warn', lothold: 'warn', review: 'crit', missing: 'warn', unallocated: 'warn' };
const checks = { new: ['New', 'good'], update: ['Change', 'info'], unchanged: ['Already saved', ''], duplicate: ['Duplicate', ''], conflict: ['Conflict', 'crit'], invalid: ['Invalid', 'crit'],
  date_conflict: ['Fixed date', 'warn'], missing: ['Missing in ERP', 'warn'], closed: ['Closed', ''], issued: ['Issued', ''] };
const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;
const orderName = row => row.oid || (row.so ? 'SO ' + row.so : row.booking || row.cust ? 'Booking' : '—');
const VALID = /^[A-Z0-9][A-Z0-9/_.-]{0,59}$/i;
// One order per line, or separated by commas, spaces or semicolons: also a column copied from Excel.
export function splitOrders(text) {
  const all = String(text || '').split(/[\s,;]+/).filter(Boolean), seen = new Set(), valid = [], invalid = [];
  for (const id of all) {
    const key = id.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    (VALID.test(id) ? valid : invalid).push(id);
  }
  return { valid, invalid, duplicates: all.length - seen.size };
}
const kgText = value => Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 });

function Count({ label, value, tone }) {
  return <div className={'rounded-lg border p-2 ' + (tone === 'bad' && value ? 'border-danger/40 bg-danger/5' : 'border-border')}>
    <div className="text-lg font-semibold tabular-nums">{value.toLocaleString('en-IN')}</div><div className="text-xs text-muted-foreground">{label}</div>
  </div>;
}

// What the list would do, row by row. Nothing is saved until the planner confirms.
function CheckResult({ check, formatDate, fileName }) {
  const [state, setState] = useState(''), [page, setPage] = useState(0), size = 50;
  const c = check.counts, rows = state ? check.rows.filter(row => row.state === state) : check.rows;
  const last = Math.max(0, Math.ceil(rows.length / size) - 1), at = Math.min(page, last);
  const download = () => exportRowsToXlsx(check.rows.map(row => ({ ...row, order: orderName(row), result: checks[row.state]?.[0] || row.state, dyeOn: row.day ? formatDate(row.day, 'iso') : '',
    reason: [row.reason, ...row.warn].filter(Boolean).join(' '), details: row.order || '' })),
  [['row', 'Row'], ['order', 'Order'], ['result', 'Result'], ['reason', 'Reason'], ['dyeOn', 'DYE ON'], ['first', 'FIRST'], ['merch', 'Merchandiser'], ['note', 'Note'], ['details', 'Order in the ERP']].map(([key, label]) => ({ key, label, numeric: key === 'row' })),
  'Pre-plan check' + (fileName ? ' ' + fileName.replace(/\.[^.]+$/, '') : ''), 'Pre-plan check');
  return <div className="flex min-w-0 flex-col gap-3" data-testid="preplan-check">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      <Count label="Rows" value={c.rows}/><Count label="Different orders" value={c.unique}/><Count label="Found in ERP" value={c.matched}/>
      <Count label="New priorities" value={c.new}/><Count label="Changed" value={c.update}/><Count label="Already saved" value={c.unchanged}/>
      <Count label="Duplicates" value={c.duplicates}/><Count label="Conflicting duplicates" value={c.conflicts} tone="bad"/><Count label="Missing in ERP" value={c.missing} tone="bad"/>
      <Count label="Invalid dates" value={c.invalidDates} tone="bad"/><Count label="Invalid quantities" value={c.invalidQuantities} tone="bad"/><Count label="All invalid rows" value={c.invalid} tone="bad"/>
      <Count label="Closed" value={c.closed}/><Count label="Issued" value={c.issued}/><Count label="Existing Job Card" value={c.jobCard}/>
      <Count label="On hold" value={c.held}/><Count label="Already in Pre-plan" value={c.existing}/><Count label="Other fixed date" value={c.dateConflicts} tone="bad"/>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-sm">Show <Select className="w-auto" value={state} onChange={event => { setState(event.target.value); setPage(0); }}>
        <option value="">All rows ({check.rows.length})</option>
        {Object.entries(checks).map(([key, [label]]) => { const n = check.rows.filter(row => row.state === key).length; return n ? <option key={key} value={key}>{label} ({n})</option> : null; })}
      </Select></label>
      <Button variant="outline" size="sm" onClick={download}>Download results</Button>
    </div>
    <div className="max-h-72 overflow-auto rounded-lg border border-border">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="sticky top-0 bg-muted text-xs"><tr>{['Row', 'Order', 'Result', 'Priority', 'Details'].map(name => <th key={name} scope="col" className="px-3 py-2 font-medium">{name}</th>)}</tr></thead>
        <tbody>{rows.slice(at * size, (at + 1) * size).map(row => <tr key={row.n} className="border-t border-border align-top">
          <td className="px-3 py-2 tabular-nums text-muted-foreground">{row.row}</td><td className="px-3 py-2 font-medium">{orderName(row)}</td>
          <td className={'px-3 py-2 whitespace-nowrap ' + (checks[row.state]?.[1] === 'crit' ? 'text-danger' : '')}>{checks[row.state]?.[0] || row.state}</td>
          <td className="px-3 py-2 whitespace-nowrap">{[row.day && formatDate(row.day, 'ddd dd-mmm-yyyy'), row.first && 'FIRST'].filter(Boolean).join(' · ') || '—'}</td>
          <td className="px-3 py-2">{row.order && <div>{row.order}</div>}
            {row.details?.length>0 && <details><summary className="cursor-pointer">Order and stock details</summary>
              {row.details.map((x,i)=><div key={i} className="my-2 space-y-1 border-l-2 pl-2">
                {x.stale && <strong>Last saved plan · update pending</strong>}
                <div>{[x.order,x.brand,x.fabric,x.colour].filter(Boolean).join(' · ')}</div>
                <div>{[x.required!=null && (kgText(x.required)+' '+x.uom+' required'),x.plannedKg!=null && (kgText(x.plannedKg)+' KG planned'),x.delivery && ('Due '+x.delivery)].filter(Boolean).join(' · ')}</div>
                <div>{[x.status,x.cards && ('Job cards / lots '+x.cards),x.stock,x.priority].filter(Boolean).join(' · ')}</div>
              </div>)}
            </details>}<div className="text-muted-foreground">{[row.reason, ...row.warn].filter(Boolean).join(' ')}</div></td>
        </tr>)}</tbody>
      </table>
    </div>
    {last > 0 && <div className="flex items-center justify-end gap-2 text-sm"><Button size="sm" variant="outline" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</Button>{at + 1} / {last + 1}<Button size="sm" variant="outline" disabled={at === last} onClick={() => setPage(at + 1)}>Next</Button></div>}
  </div>;
}

// Typed, pasted and Excel lists share this: check on the server, show every row, then save once.
function useChecked(request, body) {
  const [state, setState] = useState({ check: null, error: '', loading: false }), sequence = useRef(0), key = body && JSON.stringify(body);
  useEffect(() => {
    const id = ++sequence.current;
    if (!key) { setState({ check: null, error: '', loading: false }); return undefined; }
    setState(old => ({ ...old, loading: true, error: '' }));
    const timer = setTimeout(async () => {
      const result = await request('/api/preplan/check', JSON.parse(key));
      if (id !== sequence.current) return;
      setState(result.ok ? { check: result, error: '', loading: false } : { check: null, error: result.error, loading: false });
    }, 250);
    return () => { clearTimeout(timer); sequence.current++; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
function useSave(request, onSaved) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), running = useRef(false);
  return { busy, error, async save(path, body) {
    if (running.current) return;
    running.current = true; setBusy(true); setError('');
    try {
      const result = await request(path, body);
      if (result.ok) onSaved(result); else setError(result.error || 'Could not save. Try again.');
    } finally { running.current = false; setBusy(false); }
  } };
}
const Problem = ({ children }) => children ? <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">{children}</p> : null;
const Tick = ({ checked, onChange, children, disabled }) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 size-4" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)}/><span>{children}</span></label>;
function DateInput({ label, value, onChange, hint, required }) {
  const id = useId();
  return <Field label={label} htmlFor={id} hint={hint} required={required}><div className="flex gap-2"><Input id={id} type="date" min={todayISO()} value={value} onChange={event => onChange(event.target.value)}/>
    <Button variant="outline" disabled={!value} onClick={() => onChange('')}>Clear date</Button></div></Field>;
}
function ImportDialog({ request, upload, onClose, onSaved, formatDate }) {
  const [file, setFile] = useState(null), [read, setRead] = useState(null), [problem, setProblem] = useState(''), [reading, setReading] = useState(false);
  const [mode, setMode] = useState(''), [day, setDay] = useState(''), [changeDates, setChangeDates] = useState(false), [keepMissing, setKeepMissing] = useState(true), sequence = useRef(0);
  const ready = read && mode && (mode !== 'common' || day);
  const body = ready ? { mode, rows: read.rows, ...(mode === 'common' ? { day } : {}), changeDates: mode !== 'first' && changeDates, keepMissing, source: 'Excel ' + file.name } : null;
  const { check, error, loading } = useChecked(request, body), saving = useSave(request, onSaved);
  async function choose(next) {
    const id = ++sequence.current;
    setFile(next); setRead(null); setProblem(''); setMode(''); setReading(true);
    const result = await upload('/api/preplan/read-file', next);
    if (id !== sequence.current) return;
    setReading(false);
    if (result.ok) setRead(result); else setProblem(result.error);
  }
  const dates = read ? read.rows.filter(row => row.day !== null && row.day !== '').length : 0;
  return <Dialog open title="Import Pre-plan from Excel" description="Every row is checked first. Nothing is saved until you confirm." className="max-w-5xl" closeDisabled={saving.busy} dismissOnOutside={false} onOpenChange={open => !open && onClose()}
    footer={<><Button variant="outline" disabled={saving.busy} onClick={onClose}>Cancel</Button>
      <Button loading={saving.busy} disabled={!check || loading || !check.counts.willSave} onClick={() => saving.save('/api/preplan/import', { ...body, token: check.token })}>{saving.busy ? 'Saving and updating the plan…' : check ? `Save ${plural(check.counts.willSave, 'order')}` : 'Save'}</Button></>}>
    <div className="flex flex-col gap-4">
      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-border px-4 py-5 text-center hover:border-primary focus-within:ring-2 focus-within:ring-primary"
        onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const next = event.dataTransfer.files?.[0]; if (next && !saving.busy) choose(next); }}>
        <span className="text-sm font-medium break-all">{file?.name || 'Choose an Excel file, or drop it here'}</span><span className="text-xs text-muted-foreground">.xlsx or .xls</span>
        <input type="file" aria-label="Pre-plan Excel file" accept=".xlsx,.xls" className="sr-only" disabled={saving.busy} onChange={event => { const next = event.target.files?.[0]; event.target.value = ''; if (next) choose(next); }}/>
      </label>
      <p className="text-sm"><a className="text-primary underline" href="/api/export/preplan-template.xlsx">Download the template</a></p>
      {reading && <p role="status" className="text-sm">Reading the file…</p>}
      <Problem>{problem}</Problem>
      {read && <>
        <p className="text-sm">{plural(read.rows.length, 'row')} on “{read.sheet}”. {dates ? `${plural(dates, 'row')} have a DYE ON value.` : 'No DYE ON dates.'}{read.ignored.length > 0 && ` Earlier plan results are not imported: ${read.ignored.join(', ')}.`}{read.unknown.length > 0 && ` Columns not used: ${read.unknown.join(', ')}.`}</p>
        <fieldset className="grid gap-2 sm:grid-cols-3"><legend className="mb-2 text-sm font-medium">How should the list be applied?</legend>
          {[['first', 'FIRST priority only', 'Earliest suitable slot. Dates in the file are ignored.'], ['excel', 'Use Excel dates and priority', 'DYE ON and FIRST exactly as in each row.'], ['common', 'One DYE ON date', 'The same fixed date for every order.']].map(([key, label, hint]) =>
            <label key={key} className={'flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ' + (mode === key ? 'border-primary bg-primary-soft/40' : 'border-border')}><input type="radio" name="preplan-mode" className="mt-0.5 size-4" value={key} checked={mode === key} disabled={saving.busy} onChange={() => setMode(key)}/><span><b className="font-medium">{label}</b><span className="block text-xs text-muted-foreground">{hint}</span></span></label>)}
        </fieldset>
        {mode === 'common' && <DateInput label="DYE ON date" required value={day} onChange={setDay}/>}
        {mode && <div className="flex flex-col gap-2">
          {mode !== 'first' && <Tick checked={changeDates} onChange={setChangeDates}>Change existing dates when the file has another date</Tick>}
          <Tick checked={keepMissing} onChange={setKeepMissing}>Keep the priority of orders missing in the ERP until they arrive. No space is booked for them.</Tick>
        </div>}
      </>}
      {loading && <p role="status" className="text-sm">Checking the list…</p>}
      <Problem>{error || saving.error}</Problem>
      {check && <CheckResult check={check} formatDate={formatDate} fileName={file?.name}/>}
    </div>
  </Dialog>;
}

function AddDialog({ request, onClose, onSaved, formatDate }) {
  const [kind, setKind] = useState('orders');
  const [form, setForm] = useState({ ids: '', sos: '', first: true, day: '', note: '', cust: '', fabric: '', colour: '', kg: '' }), [changeDates, setChangeDates] = useState(false);
  const set = key => value => setForm(old => ({ ...old, [key]: value })), typed = key => event => set(key)(event.target.value);
  const ids = useMemo(() => splitOrders(form.ids), [form.ids]), sos = useMemo(() => splitOrders(form.sos), [form.sos]), total = ids.valid.length + sos.valid.length;
  const booking = kind === 'booking', complete = booking ? form.cust && form.fabric && form.colour && Number(form.kg) > 0 && form.day : total && (form.first || form.day);
  const body = complete ? booking
    ? { mode: 'excel', source: 'booking', rows: [{ day: form.day, first: form.first ? 'Y' : '', cust: form.cust, fabric: form.fabric, colour: form.colour, kg: form.kg, note: form.note }] }
    : { mode: 'list', source: 'typed list', first: form.first, day: form.day, note: form.note, changeDates, rows: [...ids.valid.map(oid => ({ oid })), ...sos.valid.map(so => ({ so }))].map((row, n) => ({ ...row, row: n + 1 })) } : null;
  const { check, error, loading } = useChecked(request, body), saving = useSave(request, onSaved);
  const help = list => list.duplicates || list.invalid.length ? [list.duplicates && `${plural(list.duplicates, 'duplicate')} removed`, list.invalid.length && `Not valid: ${list.invalid.slice(0, 5).join(', ')}${list.invalid.length > 5 ? '…' : ''}`].filter(Boolean).join('. ') : 'Paste a column from Excel, or separate with commas, spaces or new lines.';
  return <Dialog open title="Add to Pre-plan" className="max-w-4xl" closeDisabled={saving.busy} dismissOnOutside={false} onOpenChange={open => !open && onClose()}
    footer={<><span className="mr-auto self-center text-sm" role="status">{booking ? '' : `${plural(total, 'valid order')}`}{loading ? ' · Checking…' : ''}</span><Button variant="outline" disabled={saving.busy} onClick={onClose}>Cancel</Button>
      <Button loading={saving.busy} disabled={!check || loading || !check.counts.willSave} onClick={() => saving.save('/api/preplan/import', { ...body, token: check.token })}>{saving.busy ? 'Saving and updating the plan…' : check ? booking ? 'Book space' : `Save ${plural(check.counts.willSave, 'order')}` : 'Save'}</Button></>}>
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="What to add" className="flex gap-2">{[['orders', 'Orders in the ERP'], ['booking', 'Book space for a new order']].map(([key, label]) => <Button key={key} size="sm" variant={kind === key ? 'secondary' : 'outline'} aria-pressed={kind === key} onClick={() => { setKind(key); if (key === 'booking') set('first')(false); }}>{label}</Button>)}</div>
      {booking ? <div className="grid gap-3 sm:grid-cols-2">
        {[['cust', 'Customer'], ['fabric', 'Fabric / quality'], ['colour', 'Colour']].map(([key, label]) => <Field key={key} label={label} required><Input maxLength={200} value={form[key]} onChange={typed(key)}/></Field>)}
        <Field label="KG" required><Input type="number" min="0.1" step="0.1" value={form.kg} onChange={typed('kg')}/></Field>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Order IDs (${ids.valid.length})`} hint={help(ids)}><Textarea rows={5} value={form.ids} onChange={typed('ids')} spellCheck={false}/></Field>
        <Field label={`Order numbers, all lines (${sos.valid.length})`} hint={help(sos)}><Textarea rows={5} value={form.sos} onChange={typed('sos')} spellCheck={false}/></Field>
      </div>}
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label={booking ? 'DYE ON date' : 'DYE ON date (optional)'} required={booking} value={form.day} onChange={set('day')} hint="A date fixes the dyeing day. Leave it blank for FIRST only."/>
        <div className="flex items-center"><Tick checked={form.first} onChange={set('first')}><b className="font-medium">FIRST</b> — earliest suitable slot, no fixed date. Compatible orders still share lots.</Tick></div>

        <Field label="Note"><Input maxLength={500} value={form.note} onChange={typed('note')}/></Field>
      </div>
      {!booking && total > 0 && !form.first && !form.day && <Problem>Choose FIRST or a DYE ON date.</Problem>}
      {!booking && form.day && <Tick checked={changeDates} onChange={setChangeDates}>Change existing dates when an order is already fixed for another day</Tick>}
      <Problem>{error || saving.error}</Problem>
      {check && <CheckResult check={check} formatDate={formatDate}/>}
    </div>
  </Dialog>;
}

function EditDialog({ row, request, onClose, onSaved, formatDate }) {
  const iso = day => day ? formatDate(day, 'iso') : '', booking = !row.oid && !row.so;
  const [form, setForm] = useState({ day: iso(row.day), first: row.first === 'Y', oid: row.oid || '', so: row.so || '', note: row.note || '', cust: row.cust || '', fabric: row.fabric || '', colour: row.colour || '', kg: row.kg ?? '' }), [reason, setReason] = useState('');
  const set = key => value => setForm(old => ({ ...old, [key]: value })), typed = key => event => set(key)(event.target.value), saving = useSave(request, onSaved);
  const moved = row.day && form.day !== iso(row.day);
  const save = () => booking ? saving.save('/api/preplan/save', { id: row.id, ...form, note: [form.note, moved && reason].filter(Boolean).join(' · ') })
    : saving.save('/api/preplan/bulk', { ids: [row.id], reason, set: { first: form.first, note: form.note, ...(form.day ? form.day !== iso(row.day) ? { day: form.day } : {} : { clearDay: true }) } });
  return <Dialog open title={booking ? 'Edit booking' : `Edit ${orderName(row)}`} description={row.order || undefined} className="max-w-2xl" closeDisabled={saving.busy} onOpenChange={open => !open && onClose()}
    footer={<><Button variant="outline" disabled={saving.busy} onClick={onClose}>Cancel</Button><Button loading={saving.busy} disabled={moved && !reason.trim() || !form.day && !form.first || booking && !form.day && !form.oid} onClick={save}>{saving.busy ? 'Saving and updating the plan…' : 'Save'}</Button></>}>
    <div className="grid gap-3 sm:grid-cols-2">
      {booking && <><Field label="Order ID" hint="Enter it when the order arrives in the ERP." className="sm:col-span-2"><Input value={form.oid} onChange={typed('oid')}/></Field>
        {[['cust', 'Customer'], ['fabric', 'Fabric / quality'], ['colour', 'Colour'], ['kg', 'KG']].map(([key, label]) => <Field key={key} label={label}><Input value={form[key]} onChange={typed(key)}/></Field>)}</>}
      <DateInput label="DYE ON date" value={form.day} onChange={set('day')}/>
      <div className="flex items-center"><Tick checked={form.first} onChange={set('first')}><b className="font-medium">FIRST</b> — earliest suitable slot</Tick></div>
      {moved && <Field label="Reason for changing the fixed date" required className="sm:col-span-2"><Input maxLength={300} value={reason} onChange={event => setReason(event.target.value)}/></Field>}
      <Field label="Note"><Input maxLength={500} value={form.note} onChange={typed('note')}/></Field>
      {!form.day && !form.first && <div className="sm:col-span-2"><Problem>Keep a date or FIRST. To drop the priority, remove the row.</Problem></div>}
      <div className="sm:col-span-2"><Problem>{saving.error}</Problem></div>
    </div>
  </Dialog>;
}

const openMove = row => !!row?.moved && !row.moved.approved && !row.moved.reviewed;
const unmapped = row => row.lots?.find(lot => lot.stock === 'Not mapped')?.fabric;
const picked = row => ({ name: row.oid || (row.so ? 'SO ' + row.so : ''), state: row.state, moved: row.moved, reason: row.reason });
const bulkTitles = { day: 'Set DYE ON date', clearDay: 'Clear DYE ON date', first: 'Mark FIRST', notFirst: 'Remove FIRST', details: 'Update note', approve: 'Approve new dates', review: 'Clear reviewed date changes', remove: 'Remove from Pre-plan' };
function BulkDialog({ action, selected, request, onClose, onSaved, formatDate, initialReason = '' }) {
  const [day, setDay] = useState(''), [reason, setReason] = useState(initialReason), [note, setNote] = useState('');
  const dated = action === 'approve' || action === 'review', open = [...selected].filter(([, row]) => openMove(row)), chosen = dated ? open : [...selected];
  const ids = chosen.map(([id]) => id);
  const run = async () => {
    if (action === 'remove') return request('/api/preplan/delete', { ids, orders:Object.fromEntries(chosen.map(([id, row]) => [id, row.name])), note: reason });
    if (action === 'approve') { const result = await request('/api/preplan/amend/bulk', { note: reason, items: open.map(([id, { moved }]) => ({ id, fixed: moved.fixed, day: moved.proposed })) }); return result.ok ? { ...result, message: `${plural(result.approved || 0, 'new date')} approved.` } : result; }
    if (action === 'review') { const result = await request('/api/preplan/review', { ids }); return result.ok ? { ...result, message: `${plural(result.n || 0, 'date change')} cleared.` } : result; }
    const set = action === 'day' ? { day } : action === 'clearDay' ? { clearDay: true } : action === 'first' ? { first: true } : action === 'notFirst' ? { first: false } : { ...(note ? { note } : {}) };
    return request('/api/preplan/bulk', { ids, set, reason });
  };
  const saving = useSave(() => run(), onSaved);
  const needsReason = ['clearDay', 'remove', 'day', 'approve'].includes(action), ready = action === 'day' ? day && reason.trim() : needsReason ? reason.trim() : action === 'details' ? note.trim() : true;
  return <Dialog open title={bulkTitles[action]} description={plural(ids.length, 'order') + ' selected'} closeDisabled={saving.busy} onOpenChange={open => !open && onClose()}
    footer={<><Button variant="outline" disabled={saving.busy} onClick={onClose}>Cancel</Button><Button variant={action === 'remove' ? 'danger' : 'primary'} loading={saving.busy} disabled={!ready} onClick={() => saving.save()}>{saving.busy ? 'Saving and updating the plan…' : bulkTitles[action]}</Button></>}>
    <div className="flex flex-col gap-3">
      {action === 'day' && <DateInput label="DYE ON date" required value={day} onChange={setDay}/>}
      {dated && <ul className="max-h-60 divide-y divide-border overflow-auto rounded-lg border border-border text-sm">{open.map(([id, row]) => <li key={id} className="px-3 py-2"><b className="font-medium">{row.name}</b> · {formatDate(row.moved.fixed, 'ddd dd-mmm')} → <b className="font-medium">{formatDate(row.moved.proposed, 'ddd dd-mmm')}</b><span className="block text-xs text-muted-foreground">{row.reason}</span></li>)}</ul>}
      {action === 'review' && <p className="text-sm">No new date is agreed. A cleared change returns only when the date gets later or the cause changes.</p>}
      {action === 'first' && <p className="text-sm">These orders get the earliest suitable slot. Fixed dates stay.</p>}
      {action === 'remove' && <p className="text-sm">Only the selected Pre-plan priorities will be removed. ERP orders, holds and production records stay in place.</p>}
      {action === 'details' && <><Field label="Note"><Input maxLength={500} value={note} onChange={event => setNote(event.target.value)}/></Field></>}
      {needsReason && <Field label={action === 'approve' ? 'Who agreed the new date' : 'Reason'} required><Input maxLength={300} value={reason} onChange={event => setReason(event.target.value)}/></Field>}
      <Problem>{saving.error}</Problem>
    </div>
  </Dialog>;
}

// Every lot of the order once. The day is named only when the order has more than one.
function Lots({ row, formatDate }) {
  const lots = row.lots || [], several = row.to > row.from;
  if (!lots.length) return row.erpLot ? <><b>{row.erpLot}</b><div className="muted">{row.committedQty > 0 && `${kgText(row.committedQty)} ${row.uom}`}</div></> : row.refs?.length ? row.refs.join(', ') : '—';
  const line = lot => <li key={(lot.ref || lot.k) + '|' + lot.date}><b>{lot.date ? [lot.mc, lot.batch > 0 && 'B' + lot.batch].filter(Boolean).join(' · ') : 'No batch yet'}</b>{several && lot.date > 0 && ' · ' + formatDate(lot.date, 'dd-mmm')} · {kgText(lot.kg)} KG{lot.qty > 0 && ` · ${kgText(lot.qty)} ${lot.uom}`}
    <div className="muted">{[lot.ref, lot.backer && 'Backer', lot.shared && 'Shared lot', lot.off && lot.stock === 'Short' && 'Greige short', lot.off && lot.stock === 'Not mapped' && 'Fabric not mapped', lot.status].filter(Boolean).join(' · ')}</div></li>;
  return <><ul className="preplan-lots">{lots.slice(0, 3).map(line)}</ul>{lots.length > 3 && <details><summary>{plural(lots.length - 3, 'more lot')}</summary><ul className="preplan-lots">{lots.slice(3).map(line)}</ul></details>}</>;
}

export function PrePlanPage({ user, request, upload, useRead, toast, refresh, formatDate, generate }) {
  const search = useUrlSearch(), { params, update } = search, state = params.get('state') || '', kind = params.get('kind') || '', size = [50, 100, 250].includes(Number(params.get('size'))) ? Number(params.get('size')) : 50;
  const query = new URLSearchParams({ owners:user.owners, ...(search.search ? { q: search.search } : {}), ...(state ? { state } : {}), ...(kind ? { kind } : {}), page: String(search.page), size: String(size) }).toString();
  const { data, error, loading, refreshing, reload } = useRead('/api/preplan/list?' + query);
  const [dialog, setDialog] = useState(null), [planning, setPlanning] = useState(false);
  const [ticked, setSelected] = useEntrySelection('preplan:picked', () => new Map(), [user.owners, search.search, state, kind].join('|'));
  // A row on the page may have changed since it was ticked.
  const selected = useMemo(() => new Map([...ticked].map(([id, row]) => { const now = data?.rows?.find(item => item.id === id); return [id, now ? picked(now) : row]; })), [ticked, data]);
  const canEdit = user.role === 'planner' && data?.canEdit;
  const done = result => {
    setDialog(null); setSelected(new Map());
    const n = result.saved ?? result.n ?? 0, skipped = result.skipped?.length || 0;
    const planned = result.planError ? ` The plan was not updated: ${result.planError}` : result.replanned ? ' Plan updated.' : '';
    toast((result.message || `${plural(n, 'order')} saved.`) + planned + (skipped ? ` ${plural(skipped, 'order')} not changed: ${result.skipped[0].reason || ''}` : ''), result.planError || skipped ? 'warn' : 'ok', 8000);
    refresh();
  };
  async function retryPlan() {
    if (planning) return;
    setPlanning(true);
    try { const result = await generate(); toast(result.ok ? 'Plan updated.' : result.error, result.ok ? 'ok' : 'err', 9000); refresh(); } finally { setPlanning(false); }
  }
  async function selectAll() {
    const result = await request(`/api/preplan/list?${query}&selection=1`);
    if (!result.ok) return toast(result.error, 'err');
    setSelected(new Map(result.selection.map(([id, name, more]) => [id, { name, ...more }])));
  }
  async function clearFinished() {
    const filter = new URLSearchParams(query); filter.set('state', 'finished'); filter.set('selection', '1');
    const result = await request('/api/preplan/list?' + filter);
    if (!result.ok) return toast(result.error, 'err');
    setSelected(new Map(result.selection.map(([id, name, more]) => [id, { name, ...more }])));
    setDialog({ type: 'bulk', action: 'remove', reason: 'Finished' });
  }
  const act = (row, action) => { setSelected(new Map([[row.id, picked(row)]])); setDialog({ type: 'bulk', action }); };
  const rows = data?.rows || [], onPage = rows.length > 0 && rows.every(row => selected.has(row.id));
  const toggle = list => setSelected(old => { const next = new Map(old), on = list.every(row => next.has(row.id)); for (const row of list) if (on) next.delete(row.id); else next.set(row.id, picked(row)); return next; });
  const moving = [...selected.values()].filter(openMove).length, orders = [...new Set([...selected.values()].map(row => row.name).filter(Boolean))];
  const empty = !search.search && !state && !kind;
  return <div className="col gap12 preplan-page">
    <div className="toolbar">
      <div className="grow"><p className="small muted">{data ? `${data.all.toLocaleString('en-IN')} ${data.all === 1 ? 'priority' : 'priorities'}${data.planAt ? ' · Plan from ' + formatDate(data.planStart, 'ddd dd-mmm-yyyy') : ''}` : ' '}{refreshing && ' · Refreshing…'}</p></div>
      <WorkExcel kind="preplan" filters={query} report={'/api/export/preplan.xlsx?' + query} canEdit={canEdit} upload={upload} onSaved={refresh} more="New orders">
        {canEdit && <div><button type="button" className="btn outline small" onClick={() => setDialog({ type: 'import' })}>Add orders from Excel</button></div>}</WorkExcel>
      {canEdit && <button type="button" className="btn primary" onClick={() => setDialog({ type: 'add' })}>Add</button>}
    </div>
    {data && (data.planError || data.stale) && <div className="clean-alert" role="status"><span>{data.planError ? `The plan could not be updated: ${data.planError} Your priorities are saved. The last valid plan is still shown.` : 'The plan is out of date. Update it to see the result of the latest priorities.'}</span>
      {canEdit && <button type="button" className="btn outline small" disabled={planning} onClick={retryPlan}>{planning ? 'Updating plan…' : 'Update plan'}</button>}</div>}
    <section className="card pad col gap8" aria-label="Find priorities">
      <div className="row wrap gap8">
        <input className="input grow" type="search" aria-label="Search Pre-plan" placeholder="Order, customer, fabric, colour, lot or machine" value={search.draft} onChange={event => search.setDraft(event.target.value)}/>
        <select className="input" aria-label="Priority type" value={kind} onChange={event => update({ kind: event.target.value, page: null })}><option value="">All priorities</option><option value="first">FIRST only</option><option value="date">DYE ON only</option><option value="both">FIRST and DYE ON</option><option value="booking">Bookings</option></select>

      </div>
      {data && <div className="row wrap gap8" role="group" aria-label="Result">
        {[['', 'All', data.matching], ['action', 'Needs action', data.groups.action], ...Object.entries(data.states).map(([key, label]) => [key, label, data.counts[key] || 0])].map(([key, label, n]) =>
          key && !n && key !== state ? null : <button type="button" key={key} className={'btn sm ' + (state === key ? 'primary' : 'outline')} aria-pressed={state === key} onClick={() => update({ state: key, page: null })}>{label} {n}</button>)}
        {canEdit && data.groups.finished > 0 && <button type="button" className="btn sm ghost" onClick={clearFinished}>Clear finished ({data.groups.finished})</button>}
      </div>}
    </section>
    {error && <div className="clean-alert" role="alert"><span>{error}{data ? ' The list below may be out of date.' : ''}</span><button type="button" className="btn outline small" onClick={reload}>Try again</button></div>}
    {loading && !data && <p role="status" className="card pad">Loading Pre-plan…</p>}
    {data && (rows.length ? <section className="card">
      <div className="tablewrap stack-table"><table className="t preplan-table">
        <thead><tr>{canEdit && <th scope="col" className="cb"><input type="checkbox" aria-label="Select this page" checked={onPage} onChange={() => toggle(rows)}/></th>}
          {['Order', 'Asked for', 'Status', 'Planned', 'Machine, batch and lot', 'Note'].map(name => <th scope="col" key={name}>{name}</th>)}{canEdit && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} className={selected.has(row.id) ? 'sel' : ''}>
          {canEdit && <td className="cb"><input type="checkbox" aria-label={'Select ' + orderName(row)} checked={selected.has(row.id)} onChange={() => toggle([row])}/></td>}
          <td className="small preplan-details stack-title">{row.oid ? <a className="linkbtn bold" href={'/orders/detail/' + encodeURIComponent(row.oid)}>{row.oid}</a> : <b>{orderName(row)}{row.so && ` · ${plural(row.lines, 'line')}`}</b>}
            <div>{row.order || [row.cust, row.fabric, row.colour].filter(Boolean).join(' | ') || '—'}</div>{row.pending > 0 ? <div className="muted">{kgText(row.pending)} {row.uom} · {kgText(row.pendKg)} KG</div> : row.kg > 0 && <div className="muted">{kgText(row.kg)} KG booked</div>}</td>
          <td className="nowrap" data-label="Asked for">{row.day ? <div className="bold">{formatDate(row.day, 'ddd dd-mmm')}</div> : null}{row.first === 'Y' && <span className="badge info">FIRST</span>}</td>
          <td className="small preplan-details" data-label="Status"><span className={'badge ' + (tones[row.state] || '')}>{data.states[row.state] || row.state}</span>{row.reason && <div className="muted">{row.reason}</div>}
            {row.moved?.approved && <div className="tiny muted">New date approved{row.moved.amendment?.by && ' by ' + row.moved.amendment.by}{row.moved.amendment?.note && ': ' + row.moved.amendment.note}</div>}
            {canEdit && openMove(row) && <div className="row wrap gap4 preplan-actions"><button type="button" className="btn primary sm" onClick={() => act(row, 'approve')}>Approve {formatDate(row.moved.proposed, 'dd-mmm')}</button><button type="button" className="btn outline sm" onClick={() => act(row, 'review')}>Clear</button>{unmapped(row) && <a className="btn outline sm" href={'/master-data/fabric-mapping?scope=issue&fabric=' + encodeURIComponent(unmapped(row))}>Map fabric</a>}</div>}
            {canEdit && row.state === 'held' && <div className="preplan-actions"><button type="button" className="btn outline sm" aria-haspopup="dialog" onClick={() => setDialog({ type: 'hold', action: 'release', ids: [orderName(row)] })}>Release</button></div>}
            {canEdit && row.state === 'lothold' && <div className="preplan-actions"><a className="btn outline sm" href={plannerHref('holds') + '?q=' + encodeURIComponent(row.oid || row.so)}>Open Holds</a></div>}
            {row.state === 'review' && row.oid && <div className="preplan-actions"><button type="button" className="btn outline sm" aria-haspopup="dialog" onClick={() => setDialog({ type: 'review', order: row.oid })}>Review</button></div>}</td>
          <td className="nowrap" data-label="Planned">{row.from ? <>{formatDate(row.from, 'ddd dd-mmm')}{row.to > row.from && <div className="tiny muted">to {formatDate(row.to, 'ddd dd-mmm')}</div>}{row.slipDay > 0 && <div className="tiny muted">Chemical slip</div>}</> : '—'}</td>
          <td className="small" data-label="Lots"><div><Lots row={row} formatDate={formatDate}/></div></td>
          <td className="small preplan-details" data-label="Note">{[row.merch, row.note].filter(Boolean).join(' · ')}<div className="tiny muted">{formatDate(row.entered, 'dd-mmm')}{row.by && ' · ' + row.by}</div></td>
          {canEdit && <td><button type="button" className="btn ghost sm" aria-label={'Edit ' + orderName(row)} onClick={() => setDialog({ type: 'edit', row })}>Edit</button></td>}
        </tr>)}</tbody></table></div>
      <div className="table-foot row wrap gap8"><span className="small muted">{(data.page - 1) * data.size + 1}–{Math.min(data.page * data.size, data.total)} of {data.total}</span><span className="grow"/>
        <select className="input" aria-label="Rows per page" value={size} onChange={event => update({ size: event.target.value, page: null })}>{[50, 100, 250].map(n => <option key={n} value={n}>{n} / page</option>)}</select>
        <button type="button" className="btn sm" disabled={data.page <= 1} onClick={() => search.setPage(data.page - 1)}>Previous</button><span>{data.page} / {data.pages}</span><button type="button" className="btn sm" disabled={data.page >= data.pages} onClick={() => search.setPage(data.page + 1)}>Next</button></div>
    </section> : <section className="card pad col gap8"><h3>{empty ? 'No Pre-plan priorities yet' : 'No priorities match'}</h3><p className="small muted">{empty ? canEdit ? 'Add Order IDs, or import an Excel list.' : 'Planning has not entered any priorities.' : 'Change or clear the filters.'}</p>
      {!empty && <div><button type="button" className="btn outline" onClick={() => { search.setDraft(''); update({ q: null, state: null, kind: null, page: null }); }}>Clear filters</button></div>}</section>)}
    {selected.size > 0 && <div className="selbar" role="region" aria-label="Selected orders"><span>{selected.size} selected</span>
      {selected.size < data?.total && <button type="button" className="btn sm ghost" onClick={selectAll}>Select all {data.total}</button>}
{[['approve', 'Approve dates', moving], ['review', 'Clear date changes', moving], ['hold', 'Hold', orders.length], ['release', 'Release', orders.length], ['details', 'Note'], ['remove', 'Remove']].map(([action, label, n]) => n === 0 ? null :
        <button type="button" key={action} className={'btn sm ' + (action === 'remove' ? 'danger' : action === 'approve' ? 'primary' : '')} onClick={() => setDialog(action === 'hold' || action === 'release' ? { type: 'hold', action, ids: orders } : { type: 'bulk', action })}>{label}{n && n !== selected.size ? ` (${n})` : ''}</button>)}
      <select className="input" aria-label="Change priority" value="" onChange={event => setDialog({ type: 'bulk', action: event.target.value })}><option value="" disabled>Change priority…</option><option value="day">Set DYE ON date</option><option value="clearDay">Clear DYE ON date</option><option value="first">FIRST on</option><option value="notFirst">FIRST off</option></select>
      <button type="button" className="btn sm ghost" onClick={() => setSelected(new Map())}>Clear selection</button></div>}
    {dialog?.type === 'import' && <ImportDialog request={request} upload={upload} formatDate={formatDate} onClose={() => setDialog(null)} onSaved={done}/>}
    {dialog?.type === 'add' && <AddDialog request={request} formatDate={formatDate} onClose={() => setDialog(null)} onSaved={done}/>}
    {dialog?.type === 'edit' && <EditDialog key={dialog.row.id} row={dialog.row} request={request} formatDate={formatDate} onClose={() => setDialog(null)} onSaved={done}/>}
    {dialog?.type === 'review' && <OrderReview order={dialog.order} canEdit={canEdit} onClose={() => setDialog(null)} onSaved={refresh}/>}
    {dialog?.type === 'hold' && <OrderHold ids={dialog.ids} action={dialog.action} onClose={() => setDialog(null)} onSaved={() => { setSelected(new Map()); refresh(); }}/>}
    {dialog?.type === 'bulk' && <BulkDialog action={dialog.action} initialReason={dialog.reason} formatDate={formatDate} selected={selected} request={request} onClose={() => setDialog(null)} onSaved={done}/>}
  </div>;
}

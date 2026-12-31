// Records the closing of one or of many lots, whatever their issued dates, in one step. Each lot keeps its own KG and date.
import { useId, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { firstReleaseDate } from '@/components/planning/hold-dialog';
import { todayISO } from '@/utils/format';

const WORDS = [['DONE', 'Done'], ['PART DONE', 'Part Done'], ['NOT DONE', 'Not Done'], ['HOLD', 'Hold']];
const WORD_OF = { done: 'DONE', part: 'PART DONE', notdone: 'NOT DONE', hold: 'HOLD' };
const dyed = status => status === 'DONE' || status === 'PART DONE';
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const keyOf = lot => lot.day + '|' + lot.ref;
const amount = value => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 });

export function sendResult(result) {
  const parts = [result.sent ? `${plural(result.sent, 'closing')} of ${plural(result.days, 'date')} sent to planning.` : 'No new closings to send.',
    result.carried ? `${plural(result.carried, 'lot')} with undyed KG planned again.` : '', result.held ? `${plural(result.held, 'lot')} on hold.` : '',
    result.blocked?.length ? 'Not sent: ' + result.blocked.slice(0, 3).map(row => row.refs.join(', ') + ' – ' + row.error).join(' ') : '', result.planError ? 'The plan was not updated: ' + result.planError : ''];
  return { text: parts.filter(Boolean).join(' '), warn: !!(result.blocked?.length || result.planError) };
}

export function ClosingSheet({ lots, reasons, date, request, notify, onClose, onSaved }) {
  const id = useId(), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  // What production or ERP has recorded is filled in. The planned KG and date are never used as actuals.
  const [rows, setRows] = useState(() => lots.map(lot => ({ lot, status: WORD_OF[lot.state] && lot.at ? WORD_OF[lot.state] : '', kg: lot.kgDone ?? lot.knownKg ?? '', on: lot.dyedOn || lot.knownOn ? date(lot.dyedOn || lot.knownOn, 'iso') : '',
    reason: lot.state === 'notdone' ? lot.reason : 'Greige not ready', releaseOn: lot.releaseOn ? date(lot.releaseOn, 'iso') : '', remarks: lot.remarks || '', error: '' })));
  const [saved, setSaved] = useState(0), several = lots.length > 1;
  const change = (lot, values) => { setProblem(''); setRows(old => old.map(row => row.lot === lot ? { ...row, ...values, error: '' } : row)); };
  const all = values => { setProblem(''); setRows(old => old.map(row => ({ ...row, ...values(row), error: '' }))); };
  const wrong = row => !row.status ? '' : dyed(row.status) ? !(Number(row.kg) > 0) ? 'Enter the actual dyed KG.' : !row.on ? 'Enter the dyeing date.' : '' : row.status === 'NOT DONE' && !row.reason ? 'Select a reason.' : '';
  const ready = rows.filter(row => row.status), close = () => { if (!busy) { if (saved) void onSaved(); onClose(); } };
  const save = async event => {
    event.preventDefault();
    if (busy) return;
    if (!ready.length) return setProblem('Select a status.');
    if (ready.some(wrong)) { setRows(old => old.map(row => ({ ...row, error: wrong(row) }))); return setProblem('Complete the marked lots.'); }
    setBusy(true); setProblem('');
    try {
      const result = await request('/api/closing/bulk', { lots: ready.map(({ lot, status, kg, on, reason, releaseOn, remarks }) => ({ day: lot.day, ref: lot.ref, expectedAt: lot.at, status, remarks, ...(dyed(status) ? { kg, on } : { reason, releaseOn }) })) });
      if (!result.ok) return setProblem(result.error);
      const said = [result.saved ? plural(result.saved, 'closing') + ' saved.' : '', result.unchanged ? `${result.unchanged} already saved.` : '', ...result.warnings.slice(0, 3), ...result.notes, result.planError ? 'The plan was not updated: ' + result.planError : ''].filter(Boolean).join(' ');
      if (said) notify(said, result.planError ? 'warn' : 'ok');
      if (!result.failed.length) { onClose(); await onSaved(); return; }
      // The saved lots leave the form; the others stay with their reason.
      const why = new Map(result.failed.map(row => [row.day + '|' + String(row.ref).toUpperCase(), row.error]));
      setSaved(count => count + result.saved);
      setRows(old => old.filter(row => !row.status || why.has(keyOf(row.lot).toUpperCase())).map(row => ({ ...row, error: why.get(keyOf(row.lot).toUpperCase()) || '' })));
      setProblem(plural(result.failed.length, 'lot') + ' not saved.');
    } catch { setProblem('Could not verify the save. Refresh the list before trying again.'); } finally { setBusy(false); }
  };
  return <Dialog open title={several ? `Close ${lots.length} lots` : 'Dye-house closing'} description={several ? undefined : [lots[0].ref, lots[0].fabric, lots[0].colour].filter(Boolean).join(' · ')} className={several ? 'max-w-4xl' : undefined} closeDisabled={busy} dismissOnOutside={false}
    onOpenChange={open => !open && close()} footer={<><Button variant="outline" disabled={busy} onClick={close}>{saved ? 'Close' : 'Cancel'}</Button><Button type="submit" form={id} loading={busy} disabled={!ready.length}>{busy ? 'Saving…' : several ? `Save ${plural(ready.length, 'lot')}` : 'Save closing'}</Button></>}>
    <form id={id} onSubmit={save} className="flex flex-col gap-3 text-sm" noValidate>
      {several && <fieldset disabled={busy} className="flex flex-wrap items-end gap-3 rounded-lg bg-accent-soft p-3">
        <Field label="Status of all lots"><Select value="" onChange={event => { const status = event.target.value; if (status) all(() => ({ status })); }}><option value="">Select</option>{WORDS.map(([word, label]) => <option key={word} value={word}>{label}</option>)}</Select></Field>
        {rows.some(row => dyed(row.status)) && <Field label="Dyeing date of all lots"><Input type="date" max={todayISO()} onChange={event => { const on = event.target.value; if (on) all(row => dyed(row.status) ? { on } : {}); }}/></Field>}
        {rows.some(row => row.status === 'NOT DONE') && <Field label="Reason of all lots"><Select value="" onChange={event => { const reason = event.target.value; if (reason) all(row => row.status === 'NOT DONE' ? { reason } : {}); }}><option value="">Select</option>{reasons.map(reason => <option key={reason}>{reason}</option>)}</Select></Field>}
      </fieldset>}
      <ul className={several ? 'divide-y divide-border rounded-lg border border-border' : ''}>{rows.map(row => { const { lot } = row, difference = dyed(row.status) && Number(row.kg) > 0 ? Number(row.kg) - lot.kg : 0;
        return <li key={keyOf(lot)} className={several ? 'grid gap-2 p-3' : 'grid gap-3'}>
          {several && <p className="break-words"><strong className="font-medium">{lot.manualLot ? lot.manualLot + ' · ' : ''}{lot.ref}</strong> <span className="text-muted-foreground">{[date(lot.day, 'dd-mmm'), lot.fabric, lot.colour, amount(lot.kg) + ' KG planned'].join(' · ')}</span></p>}
          <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-3">
            <Field label="Status" required><Select value={row.status} onChange={event => change(lot, { status: event.target.value })}><option value="">Select a status</option>{WORDS.map(([word, label]) => <option key={word} value={word}>{label}</option>)}</Select></Field>
            {dyed(row.status) && <><Field label="Actual dyed KG" required hint={several ? undefined : `${amount(lot.kg)} KG planned`}><Input type="number" inputMode="decimal" min="0" step="any" value={row.kg} onChange={event => change(lot, { kg: event.target.value })}/></Field>
              <Field label="Dyeing date" required><Input type="date" max={todayISO()} value={row.on} onChange={event => change(lot, { on: event.target.value })}/></Field></>}
            {row.status === 'NOT DONE' && <Field label="Reason" required><Select value={row.reason} onChange={event => change(lot, { reason: event.target.value })}>{[...new Set([row.reason, ...reasons])].filter(Boolean).map(reason => <option key={reason}>{reason}</option>)}</Select></Field>}
            {['NOT DONE', 'HOLD'].includes(row.status) && <Field label="Release Date (optional)"><Input type="date" min={firstReleaseDate()} value={row.releaseOn} onChange={event => change(lot, { releaseOn: event.target.value })}/></Field>}
            {row.status && !several && <Field label="Remarks (optional)" className="sm:col-span-3"><Input maxLength={300} value={row.remarks} onChange={event => change(lot, { remarks: event.target.value })}/></Field>}
          </fieldset>
          {row.status === 'DONE' && Math.abs(difference) >= 0.05 && <p className="text-muted-foreground">{amount(Math.abs(difference))} KG {difference > 0 ? 'more' : 'less'} than planned. Done closes the lot; nothing is planned again.</p>}
          {row.status === 'PART DONE' && difference < 0 && <p className="text-muted-foreground">{amount(-difference)} KG will be planned again.</p>}
          {row.error && <p role="alert" className="text-danger">{row.error}</p>}</li>; })}</ul>
      {problem && <p role="alert" className="text-danger">{problem}</p>}
    </form>
  </Dialog>;
}

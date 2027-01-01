import { closingDraft, blockedOutput } from './lot-defaults.js';
import { ClosingFields } from './closing-fields.jsx';
// Records the closing of one or of many lots, whatever their issued dates, in one step. Each lot keeps its own KG and date.
import { useId, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { todayISO } from '@/utils/format';
import { canWait, closingWord, isDyed as dyed, needsRemark } from '@/constants/closing-status';
import { ClosingStatusSelect } from './closing-status.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const keyOf = lot => lot.day + '|' + lot.ref;
const amount = value => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 });

export function sendResult(result) {
  const parts = [result.sent ? `${plural(result.sent, 'closing')} of ${plural(result.days, 'date')} sent to planning.` : 'No new closings to send.',
    result.carried ? `${plural(result.carried, 'lot')} with undyed KG planned again.` : '', result.held ? `${plural(result.held, 'lot')} on hold.` : '',
    result.blocked?.length ? 'Not sent: ' + result.blocked.slice(0, 3).map(row => row.refs.join(', ') + ' – ' + row.error).join(' ') : '', result.planError ? 'The plan was not updated: ' + result.planError : ''];
  return { text: parts.filter(Boolean).join(' '), warn: !!(result.blocked?.length || result.planError) };
}

export function ClosingSheet({ lots, date, request, notify, onClose, onSaved }) {
  const id = useId(), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  // What production or ERP has recorded is filled in. The planned KG and date are never used as actuals.
  const [rows, setRows] = useState(() => lots.map(lot => ({ lot, ...closingDraft(lot, lots.length > 1), error: '' })));
  const [saved, setSaved] = useState(0), several = lots.length > 1;
  const change = (lot, values) => { setProblem(''); setRows(old => old.map(row => row.lot === lot ? { ...row, ...values, touched:true, error: '' } : row)); };
  const all = values => { setProblem(''); setRows(old => old.map(row => {
    const patch = values(row);
    return Object.keys(patch).length ? {...row,...patch,touched:true,error:''} : row;
  })); };
  const wrong = row => !row.status ? '' : dyed(row.status) ? !(Number(row.kg) > 0) ? 'Enter the actual dyed KG.' : !row.dyedOn ? 'Enter the dyeing date.' : '' : needsRemark(row.status) && !row.remarks.trim() ? 'Enter the reason in Remarks.' : '';
  const ready = rows.filter(row => row.status && !row.lot.byLine && (!several || row.touched)), close = () => { if (!busy) { if (saved) void onSaved(); onClose(); } };
  const save = async event => {
    event.preventDefault();
    if (busy) return;
    if (!ready.length) return setProblem('Select a status.');
    if (ready.some(wrong)) { setRows(old => old.map(row => ({ ...row, error: ready.includes(row) ? wrong(row) : '' }))); return setProblem('Complete the marked lots.'); }
    setBusy(true); setProblem('');
    try {
      const result = await request('/api/closing/bulk', { lots: ready.map(({ lot, status, kg, dyedOn, lots, releaseOn, remarks }) => ({ day: lot.day, ref: lot.ref, expectedAt: lot.at, status: closingWord(status), remarks, lot: lots, ...(dyed(status) ? { kg, on: dyedOn } : { releaseOn: canWait(status) ? releaseOn : '' }) })) });
      if (!result.ok) return setProblem(result.error);
      const said = [result.saved ? plural(result.saved, 'closing') + ' saved.' : '', result.unchanged ? `${result.unchanged} already saved.` : '', ...result.warnings.slice(0, 3), ...result.notes, result.planError ? 'The plan was not updated: ' + result.planError : ''].filter(Boolean).join(' ');
      if (said) notify(said, result.planError ? 'warn' : 'ok');
      if (!result.failed.length) { onClose(); await onSaved(); return; }
      // The saved lots leave the form; the others stay with their reason.
      const why = new Map(result.failed.map(row => [row.day + '|' + String(row.ref).toUpperCase(), row.error]));
      setSaved(count => count + result.saved);
      setRows(old => old.filter(row => !row.touched || !row.status || why.has(keyOf(row.lot).toUpperCase())).map(row => ({ ...row, error: why.get(keyOf(row.lot).toUpperCase()) || '' })));
      setProblem(plural(result.failed.length, 'lot') + ' not saved.');
    } catch { setProblem('Could not verify the save. Refresh the list before trying again.'); } finally { setBusy(false); }
  };
  return <Dialog open title={several ? `Close ${lots.length} lots` : 'Dye-house closing'} description={several ? undefined : [lots[0].ref, lots[0].fabric, lots[0].colour].filter(Boolean).join(' · ')} className={several ? 'max-w-4xl' : undefined} closeDisabled={busy} dismissOnOutside={false}
    onOpenChange={open => !open && close()} footer={<><Button variant="outline" disabled={busy} onClick={close}>{saved ? 'Close' : 'Cancel'}</Button><Button type="submit" form={id} loading={busy} disabled={!ready.length}>{busy ? 'Saving…' : several ? `Save ${plural(ready.length, 'lot')}` : 'Save closing'}</Button></>}>
    <form id={id} onSubmit={save} className="flex flex-col gap-3 text-sm" noValidate>
      {several && <fieldset disabled={busy} className="flex flex-wrap items-end gap-3 rounded-lg bg-accent-soft p-3">
        <Field label="Fill missing statuses"><ClosingStatusSelect value="" empty="Select" onChange={status => { if (status) all(row => !row.status && !(dyed(status) && blockedOutput(row.lot)) ? { status } : {}); }}/></Field>
        {rows.some(row => dyed(row.status)) && <Field label="Fill missing dyeing dates"><Input type="date" max={todayISO()} onChange={event => { const on = event.target.value; if (on) all(row => dyed(row.status) && !row.dyedOn ? { dyedOn:on } : {}); }}/></Field>}
      </fieldset>}
      <ul className={several ? 'divide-y divide-border rounded-lg border border-border' : ''}>{rows.map(row => { const { lot } = row, difference = dyed(row.status) && Number(row.kg) > 0 ? Number(row.kg) - lot.kg : 0;
        return <li key={keyOf(lot)} className={several ? 'grid gap-2 p-3' : 'grid gap-3'}>
          {several && <p className="break-words"><strong className="font-medium">{lot.manualLot ? lot.manualLot + ' · ' : ''}{lot.ref}</strong> <span className="text-muted-foreground">{[date(lot.day, 'dd-mmm'), lot.fabric, lot.colour, amount(lot.kg) + ' KG planned'].join(' · ')}</span></p>}
          <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-3">
            <ClosingFields lot={lot} draft={row} bulk={several} change={(key,value)=>change(lot,{[key]:value})}/>
          </fieldset>
          {row.status === 'done' && Math.abs(difference) >= 0.05 && <p className="text-muted-foreground">{amount(Math.abs(difference))} KG {difference > 0 ? 'more' : 'less'} than planned. DONE closes the lot; nothing is planned again.</p>}
          {row.status === 'part' && difference < 0 && <p className="text-muted-foreground">{amount(-difference)} KG will be planned again.</p>}
          {row.error && <p role="alert" className="text-danger">{row.error}</p>}</li>; })}</ul>
      {problem && <p role="alert" className="text-danger">{problem}</p>}
    </form>
  </Dialog>;
}

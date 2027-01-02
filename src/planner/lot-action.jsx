import { closingDraft, lotNumber, onlyMatch, stationDraft } from './lot-defaults.js';
import { ClosingFields } from './closing-fields.jsx';
// Records the next step of one lot, wherever the lot is shown. The forms ask only for what the system cannot know; every save
// goes to the same address as the department's own screen, so the same rules apply.
import { useEffect, useId, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { useAuth } from '@/hooks/useAuth';
import { plannerRequest } from '@/services/http/http-errors';
import { productionService } from '@/services/production.service';
import { errorMessage } from '@/services/http/client';
import { STAGES } from '@/constants/production-stages';
import { canWait, closingWord, isDyed } from '@/constants/closing-status';
import { nowLocalDateTime } from '@/utils/format';
import { plannerHref } from './navigation.js';
import { FinishForm } from './finish-form.jsx';

const STATION = { dyes: 'dyes-issue', jet: 'jet-loading', rope: 'rope-opener', heat: 'heat-setting', finish: 'stenter-loading' };
const TITLE = { lotmaking: 'Lot Making', labdip: 'Lab dip', dyes: 'Chemical issue', jet: 'Jet loading', batch: 'Batch start and end', closing: 'Dye-house closing', rope: 'Rope opening', heat: 'Heat setting', finish: 'Stenter loading', finishing: 'Finished' };
const BUTTON = { lotmaking: 'Lot Making', labdip: 'Lab dip', dyes: 'Issue chemicals', jet: 'Load jet', batch: 'Batch times', closing: 'Record closing', finishing: 'Finish', rope: 'Rope', heat: 'Heat set', finish: 'Stenter', redye: 'Re-dye', holds: 'Hold' };
const q = lot => '?q=' + encodeURIComponent(lot.ref);
// The full screen of a step, with this lot already found
export const stepHref = (act, lot) => STATION[act] ? `/production/${STATION[act]}${q(lot)}` : act === 'lotmaking' ? plannerHref('greige/make/' + lot.day) + q(lot) : act === 'labdip' ? plannerHref('labdip') + q(lot)
  : act === 'batch' ? plannerHref('mes') + `?day=${lot.day}&ref=${encodeURIComponent(lot.ref)}` : act === 'closing' ? plannerHref('closings/' + lot.day) + q(lot) : plannerHref(act) + q(lot);
const post = async (url, body) => { const result = await plannerRequest(url, { method: 'POST', headers: { 'x-jki': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!result.ok) throw Object.assign(Error(result.error || 'Could not save. Try again.'), { status: result.status }); return result; };

// Who may record a station is decided by the account; the planner departments come with the lot.
export function useMayRecord() {
  const { user } = useAuth();
  return step => STATION[step.act] ? !!user?.stations?.includes(step.act) : step.can;
}
export const hasForm = (act, lot) => !!TITLE[act] && !(act === 'closing' && (lot.entry || lot.closing?.state && lot.closing.state !== 'blank'));

const Choices = ({ value, onChange, options, disabled }) => <div className="flex flex-wrap gap-2" role="group">{options.map(([key, label]) => <button key={key} type="button" disabled={disabled} aria-pressed={value === key} onClick={() => onChange(key)}
  className={'min-h-10 rounded-lg border px-3 text-sm font-medium ' + (value === key ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:border-primary')}>{label}</button>)}</div>;

export function LotActionForm({ lot, act, id, busy, onSave }) {
  const match = act === 'lotmaking' && onlyMatch(lot);
  // Live reads can update props while a draft is open. Compare against the
  // evidence the user started editing, including an originally blank entry.
  const original=useRef({day:lot.day,ref:lot.ref,greige:lot.greige||'',at:lot.entry?.at||0,
    lab:{status:lot.lab||'',note:lot.labNote||''},batch:{start:lot.batchStart||'',end:lot.batchEnd||''}}).current;
  const [v, setV] = useState(() => act === 'closing' ? closingDraft(lot) : {
    lot: lotNumber(lot) || match?.lot || '', time: nowLocalDateTime(), start: lot.batchStart || (act === 'batch' ? nowLocalDateTime() : ''),
    end: lot.batchEnd || '', running: !!lot.batchStart, status: act === 'lotmaking' ? lot.greige || 'MADE' : act === 'labdip' && ['OK','NOTOK'].includes(lot.lab) ? lot.lab : '',
    note: act === 'labdip' ? lot.labNote || '' : '',
  });
  const [machines, setMachines] = useState(null), set = (key, value) => setV(old => ({ ...old, [key]: value })), stage = STAGES.find(s => s.slug === STATION[act]);
  useEffect(() => {
    if (!['jet', 'batch'].includes(act)) return undefined;
    let live = true;
    productionService.searchJobCard(lot.ref).then(({ lots }) => {
      const found = lots.find(l => l.ref === lot.ref && l.day === lot.day);
      if (!live) return;
      setMachines(found?.machines || []);
      const initializeRun=found?.batchStart&&!original.batch.start;
      if(initializeRun)original.batch={start:found.batchStart,end:found.batchEnd||''};
      const planned = stage && stationDraft(stage,found,null,'')[stage.fields[1]?.name];
      setV(old => ({ ...old, machine: old.machine || planned || '', ...(initializeRun ? { start: found.batchStart, end: old.end || found.batchEnd || '', running: true } : {}) }));
    }).catch(() => live && setMachines([]));
    return () => { live = false; };
  }, [act, lot.ref, lot.day]);
  const submit = event => {
    event.preventDefault();
    if(original.ref!==lot.ref||original.day!==lot.day)return onSave(()=>{throw Error('The selected lot changed. Open it again.');});
    const at = { day: lot.day, ref: lot.ref };
    if (['labdip', 'closing'].includes(act) && !v.status) return onSave(() => { throw new Error('Select the result of this lot first.'); });
    if (act === 'lotmaking') return onSave(() => post('/api/stages/greige', { ...at, status: v.status || 'MADE', manualLot: v.lot, expectedGreige: original.greige,
      ...(v.status !== 'SHORT' && match && match.lot === v.lot ? {jobCards:match.jobCards} : {}) }));
    if (act === 'labdip') return onSave(() => post('/api/stages/lab', { ...at, expectedLab:original.lab, status: v.status, note: v.note || '' }));
    if (act === 'batch') return onSave(() => post('/api/mes/batch', { ...at, expectedBatch:original.batch, start: v.start, end: v.end, reason: v.reason || '' }));
    if (act === 'closing') {
      return onSave(() => post('/api/closing/entry', { ...at, expectedAt: original.at, remarks: v.remarks, lots: v.lots, closingStatus: closingWord(v.status), ...(isDyed(v.status) ? { kgDone: v.kg, dyedOn: v.dyedOn } : { releaseOn: canWait(v.status) ? v.releaseOn || '' : '' }) }));
    }
    return onSave(async () => {
      const [when, machine] = stage.fields, result = await productionService.submitStage({ endpoint: stage.endpoint, payload: { jobcardno: lot.ref, lotRef: lot.ref, lotDay: lot.day, remarks: v.note || '', [when.name]: v.time, ...(machine ? { [machine.name]: v.machine } : {}) } });
      return { ok: true, unchanged: result?.data?.unchanged, warnings: [result?.data?.note].filter(Boolean) };
    });
  };
  const note = (label, required) => <Field label={label} htmlFor={id + 'n'} required={required}><Textarea id={id + 'n'} rows={2} required={required} value={v.note || ''} onChange={e => set('note', e.target.value)}/></Field>;
  const lotNo = <Field label="Manual Lot No. (optional)" htmlFor={id + 'l'} hint={match && match.lot === v.lot ? 'ERP Job Card ' + match.jobCards.join(', ') : undefined}><Input id={id + 'l'} autoComplete="off" value={v.lot} onChange={e => set('lot', e.target.value)}/></Field>;
  return <form id={id} className="space-y-4" onSubmit={submit}><fieldset disabled={busy} className="space-y-4">
    {act === 'lotmaking' && <><Choices value={v.status || 'MADE'} onChange={value => set('status', value)} options={[['MADE', 'Made'], ['SHORT', 'Greige short']]}/>{v.status === 'SHORT' ? <p className="text-sm text-muted-foreground">The lot is closed as GREIGE NOT READY and its orders wait for the greige.</p> : lotNo}</>}
    {act === 'labdip' && <><Choices value={v.status} onChange={value => set('status', value)} options={[['OK', 'OK'], ['NOTOK', 'Not OK']]}/>{note('Note (optional)')}</>}
    {act === 'closing' && <div className="grid gap-3 sm:grid-cols-2"><ClosingFields lot={lot} draft={v} change={set}/></div>}
    {act === 'batch' && <><div className="grid gap-4 sm:grid-cols-2"><Field label="Batch start" htmlFor={id + 's'} required><Input id={id + 's'} type="datetime-local" required max={nowLocalDateTime()} value={v.start} onChange={e => set('start', e.target.value)}/></Field>
      <Field label="Batch end" htmlFor={id + 'e'} required={!!v.running} hint={v.running ? undefined : 'Leave it empty while the batch is running.'}><Input id={id + 'e'} type="datetime-local" required={!!v.running} min={v.start} max={nowLocalDateTime()} value={v.end} onChange={e => set('end', e.target.value)}/></Field></div></>}
    {stage && <><div className="grid gap-4 sm:grid-cols-2"><Field label={stage.fields[0].label} htmlFor={id + 't'} required><Input id={id + 't'} type="datetime-local" required max={nowLocalDateTime()} value={v.time} onChange={e => set('time', e.target.value)}/></Field>
      {stage.fields[1] && <Field label={stage.fields[1].label} htmlFor={id + 'm'} required><Select id={id + 'm'} required value={v.machine || ''} onChange={e => set('machine', e.target.value)}><option value="">{act === 'jet' && !machines ? 'Loading…' : 'Select…'}</option>
        {act === 'jet' ? (machines || []).map(m => <option key={m.name} value={m.name} disabled={!m.free} title={m.note}>{m.name}{m.planned ? ' · planned' : ''}{m.free ? '' : ' · ' + m.why}</option>) : stage.fields[1].options.map(m => <option key={m}>{m}</option>)}</Select></Field>}</div>{note('Remarks (optional)')}</>}
  </fieldset></form>;
}

// Saves one step once, then reads the lot again: what comes next is always the server's answer.
export function useStepSave(lot, onSaved) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), working = useRef(false), qc = useQueryClient();
  async function save(run) {
    if (working.current) return;
    working.current = true; setBusy(true); setError('');
    try {
      const result = await run();
      (result.warnings || []).forEach(text => toast.info(text));
      if (result.message) toast.info(result.message);
      if (result.planError) toast.error('Saved. The plan was not changed: ' + result.planError);
      const fresh = await plannerRequest('/api/lot?' + new URLSearchParams({ day: lot.day, ref: lot.ref }));
      void qc.invalidateQueries({ predicate: item => ['work-queue', 'production-stages', 'tracker', 'records', 'dashboard-insights', 'production-live', 'planning-overview', 'dashboard-overview', 'unified-orders'].includes(item.queryKey[0]) });
      if(!fresh.ok) toast.warning('Saved. The latest lot could not be loaded. Refresh to see it.');
      try {onSaved?.(fresh.ok ? fresh.lot : null, result);}
      catch {toast.warning('Saved. Refresh to see the latest list.');}
    } catch (problem) { setError(problem.response ? errorMessage(problem) : problem.message); } finally { working.current = false; setBusy(false); }
  }
  return { busy, error, save };
}

// One dialog: the lot, the form, and after saving what comes next.
export function LotAction({ lot: initialLot, act: first, onClose, onSaved, onByOrder }) {
  const [lot, setLot] = useState(initialLot);
  const [act, setAct] = useState(first), [saved, setSaved] = useState(null), [form, setForm] = useState({ ready: first !== 'finishing' }), id = useId(), may = useMayRecord();
  const { busy, error, save } = useStepSave(lot, (fresh, result) => { setSaved(fresh || { steps: [] }); onSaved?.(fresh, result); });
  const next = saved?.steps?.find(step => step.act !== act && may(step)) || null;
  return <Dialog open title={TITLE[act]} description={[lot.ref, lot.colour, lot.fabric, lot.kg && lot.kg + ' KG'].filter(Boolean).join(' · ')} closeDisabled={busy} onOpenChange={open => !open && !busy && onClose()}
    footer={saved ? <><Button variant="outline" onClick={onClose}>Close</Button>{next && (hasForm(next.act, saved) ? <Button onClick={() => { setLot(saved); setSaved(null); setAct(next.act); }}>{next.text}</Button> : <ContextLink className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white" to={stepHref(next.act, lot)}>{next.text}</ContextLink>)}</>
      : <><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>{(act !== 'finishing' || form.ready) && <Button type="submit" form={id} loading={busy}>Save</Button>}{act === 'finishing' && form.missing && <Button onClick={() => setAct('closing')}>Record closing</Button>}</>}>
    {saved ? <div role="status" className="space-y-1 text-sm"><p className="font-medium text-success">Saved.</p><p>This lot is now: <strong>{saved.status?.label || 'updated'}</strong></p>{next && <p className="text-muted-foreground">Next: {next.text}</p>}</div>
      : <>{act === 'finishing' ? <FinishForm lot={lot} id={id} busy={busy} onSave={save} onState={setForm} onByOrder={onByOrder}/> : <LotActionForm key={act} lot={lot} act={act} id={id} busy={busy} onSave={save}/>}{error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
        <p className="mt-4 text-sm"><ContextLink className="text-primary hover:underline" to={stepHref(act, lot)}>Open the full {TITLE[act]} screen</ContextLink></p></>}
  </Dialog>;
}

// The buttons of a lot: the recommended step first. The other steps stay one click away.
// onAct: a list holds the dialog itself, because a saved lot leaves the list and its row.
export function StepButtons({ lot, steps, queue = '', onSaved, onAct, all = false }) {
  const may = useMayRecord(), [open, setOpen] = useState(''), allowed = steps.filter(may), lead = queue && allowed.find(step => step.queue === queue) || allowed[0], rest = allowed.filter(step => step !== lead);
  if (!lead && !open) return null; // the next step is named beside it
  const look = main => 'inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium ' + (main ? 'bg-primary text-white hover:opacity-90' : 'border border-border hover:border-primary');
  const one = (step, main) => hasForm(step.act, lot) ? <button key={step.act} type="button" title={step.text} className={look(main)} onClick={() => onAct ? onAct(lot, step.act) : setOpen(step.act)}>{BUTTON[step.act]}</button>
    : <ContextLink key={step.act} title={step.text} className={look(main)} to={stepHref(step.act, lot)}>{BUTTON[step.act]}</ContextLink>;
  return <div className="flex flex-wrap items-center gap-2">{lead && one(lead, true)}{all ? rest.map(step => one(step, false)) : rest.length > 0 && <Dropdown closeOnPick label="⋯" aria-label={'Other steps of ' + lot.ref} className="inline-flex min-h-9 items-center rounded-lg border border-border px-2.5 text-sm hover:border-primary"
      panel="flex min-w-40 flex-col gap-1 rounded-lg border border-border bg-surface p-2 shadow-lg">{rest.map(step => one(step, false))}</Dropdown>}
    {open && <LotAction lot={lot} act={open} onSaved={onSaved} onClose={() => setOpen('')}/>}</div>;
}

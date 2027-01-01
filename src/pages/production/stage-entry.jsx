import { ProductionResults } from '@/planner/production-results.jsx';
import '@/planner/production-results.css';
import { useAuth } from '@/hooks/useAuth';
import { mayCorrect } from '@/constants/access';
import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { rememberStation, stationsOf } from '@/constants/production-stages';
import { FinishForm } from '@/planner/finish-form';
import { LotAction, LotActionForm, useStepSave } from '@/planner/lot-action';
import { LotScanner, ScanHistory } from '@/components/production/lot-scanner';
import { WorkExcel, sendWorkbook } from '@/planner/work-excel';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import { JobCardQrScanner, prepareScanner } from '@/components/production/job-card-qr-scanner';
import { productionService } from '@/services/production.service';
import { errorMessage } from '@/services/http/client';
import { formatDate, formatNumber, nowLocalDateTime, pickString } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { DataTable } from '@/components/ui/data-table';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { Badge, Panel, PanelHeader } from '@/components/ui/panel';
const ALLOCATION_COLUMNS = [
    { key: 'ORDERID', label: 'Order ID' },
    { key: 'ITEMNAME', label: 'Fabric' },
    { key: 'COLOR', label: 'Colour' },
    { key: 'MANUALLOTNO', label: 'Manual lot' },
    { key: 'KGS', label: 'Weight (kg)', align: 'right' },
];
const ORDER_COLUMNS = [
    { key: 'orderId', label: 'Order ID' },
    { key: 'customer', label: 'Customer' },
    { key: 'kg', label: 'KG in this lot', align: 'right', render: (r) => formatNumber(r.kg, 2) },
];
// dyes are issued once and a lot is in one jet; the other stations may run the same lot again
const REPEATS = new Set(['rope', 'heat', 'finish']);
const AGAIN_MINUTES = 30; // a second scan this soon after the last one is asked about: another pass, or the same lot twice
const minutesBetween = (a, b) => Math.abs(new Date(a) - new Date(b)) / 60000;
const FILE_OF = { lotmaking: 'lotmaking', labdip: 'labdip', dyes: 'chemicals', jet: 'jet', batch: 'jet', closing: 'closing', finishing: 'finishing' };
const SESSION = 'nathcolor:scanned', REFRESH = ['production-stages', 'tracker', 'records', 'work-queue', 'dashboard-insights', 'dashboard-overview', 'order-tracker', 'production-live'];
// What this person saved in this browser tab. It is a list to look back at; the record itself is on the lot.
function useSession(user) {
    const key = SESSION + ':' + (user || '');
    const [list, setList] = useState(() => {
        try {
            const saved = JSON.parse(sessionStorage.getItem(key));
            return Array.isArray(saved) ? saved : [];
        } catch { return []; }
    });
    return [list, (entry) => setList((old) => { const next = [entry, ...old]; try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* private window: the list lasts as long as the page */ } return next; })];
}
// Lot Making, Lab dip, batch times and closing: the department's own form, opened by the scan.
function EntryStation({ lot, act, onSaved, onCancel, onBusy }) {
    const { user } = useAuth(), id = useId(), { busy, error, save } = useStepSave(lot, (fresh, result) => onSaved(result));
    useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy, onBusy]);
    const ordered = act === 'closing' && lot.entry?.byLine;
    if (act === 'closing' && lot.entry && !mayCorrect(user, act)) return <p role="status" className="border-t border-border pt-4 text-sm text-muted-foreground">This lot is already recorded. Your role does not include corrections here.</p>;
    return <div className="flex flex-col gap-3 border-t border-border pt-3">
      {ordered ? <p role="status" className="text-sm">This lot was closed order by order. It is corrected on the Dye-house Closing page.</p> : <LotActionForm lot={lot} act={act} id={id} busy={busy} onSave={save}/>}
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div className="scan-actions flex flex-wrap justify-end gap-2"><Button variant="outline" size="lg" disabled={busy} onClick={onCancel}>Cancel</Button>
        {!ordered && <Button type="submit" form={id} size="lg" loading={busy}>{act === 'closing' && lot.entry ? 'Save correction' : 'Save entry'}</Button>}</div>
    </div>;
}
// Finished is recorded for the whole lot, also before its closing: the entry then waits for the dyed KG.
function FinishStation({ lot, canClose, onSaved, onCancel, onBusy }) {
    const id = useId(), [form, setForm] = useState({}), [closing, setClosing] = useState(false), [turn, setTurn] = useState(0);
    const { busy, error, save } = useStepSave(lot, (fresh, result) => onSaved(result));
    useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy, onBusy]);
    return <div className="flex flex-col gap-3 border-t border-border pt-3">
      <FinishForm key={turn} lot={lot} id={id} busy={busy} onSave={save} onState={setForm}/>
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <div className="scan-actions flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
        {canClose && (form.missing || form.lot?.waiting) && <Button variant="outline" size="lg" disabled={busy} onClick={() => setClosing(true)}>Record closing</Button>}
        {form.ready && <Button type="submit" form={id} size="lg" loading={busy}>Save entry</Button>}</div>
      {closing && <LotAction lot={lot} act="closing" onSaved={() => setTurn((n) => n + 1)} onClose={() => setClosing(false)}/>}
    </div>;
}
const LAB = { OK: 'OK', NOTOK: 'Not OK', SENT: 'Sent' };
const GREIGE = { MADE: 'Made', SHORT: 'Greige short' };

function Facts({ items }) {
    return <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
      {items.map(([label, value]) => (<div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="break-words font-medium">{value || 'Not available'}</dd>
        </div>))}
    </dl>;
}
function LotDetails({ lot, operator }) {
    return <>
      <Facts items={[
        ['Colour', lot.colour], ['Fabric', lot.fabric], ...(operator ? [] : [['Customer', lot.customer]]), ['Manual Lot No.', lot.manualLot],
        ['Job Card', [...lot.jobCards, lot.manualCard].filter(Boolean).join(', ')], ...(operator ? [] : [['Brand', lot.brand]]), ['GSM', lot.gsm], ['UOM', lot.uom], ['Reported KG', lot.reportedKg],
        ['Planned jet', lot.plannedMachine && `${lot.plannedMachine}${lot.planBatch ? ` · Batch ${lot.planBatch}` : ''}`],
        ['Loaded in', lot.loadedMachine || 'Not loaded'],
        ['Lot Making', GREIGE[lot.greige] || 'Pending'],
        ['Lab Dip', lot.labNeeded ? `Needed${lot.lab ? ` · ${LAB[lot.lab] || lot.lab}` : ''}` : LAB[lot.lab] || 'Not needed'],
      ]}/>
      {lot.orders.length > 1 && <DataTable title="Orders in this lot" description={`${formatNumber(lot.kg, 2)} KG in all. One record covers the whole lot.`} rows={lot.orders} columns={ORDER_COLUMNS} searchable={false}/>}
      {lot.events.length > 0 && <div className="text-sm">
        <h3 className="mb-1 font-medium">Recorded so far</h3>
        <ul className="divide-y divide-border">
          {lot.events.map((event) => <li key={event.id} className="flex flex-wrap gap-x-3 py-1.5">
            <span className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-success" aria-hidden="true"/>{event.label}{event.pass > 1 ? ` · pass ${event.pass}` : ''}</span>
            <span className="tabular text-muted-foreground">{formatDate(event.at, true)}</span>
            {event.machine && <span>{event.machine}</span>}
            {event.remarks && <span className="break-words text-muted-foreground">{event.remarks}</span>}
          </li>)}
        </ul>
      </div>}
    </>;
}
function initialValues(stage) {
    return Object.fromEntries(stage.fields.map((f) => [f.name, f.type === 'datetime' ? nowLocalDateTime() : '']));
}
export default function StageEntryPage({ stage }) {
    const { user } = useAuth(), operator = !!user?.operator, finishing = stage.act === 'finishing', ownForm = !stage.endpoint;
    const mine = stationsOf(user), canUpdate = mine.includes(stage);
    useEffect(() => { if (canUpdate) rememberStation(stage.slug); }, [stage.slug, canUpdate]);
    useEffect(() => { const timer = setTimeout(prepareScanner, 1500); return () => clearTimeout(timer); }, []);
    const qc = useQueryClient();
    const inputRef = useRef(null), foundRef = useRef(null);
    const currentLookup = useRef(null);
    const saving = useRef(false);
    const [saveError, setSaveError] = useState('');
    const [jobNo, setJobNo] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [formBusy, setFormBusy] = useState(false);
    const [scannerOpen, setScannerOpen] = useState(false);
    const [found, setFound] = useState(null);
    const [lotKey, setLotKey] = useState('');
    const [correct, setCorrect] = useState(false);
    const [another, setAnother] = useState(false);
    // On a phone the form of the scanned lot comes into view; the number stays selected for the next scan.
    useEffect(() => { if (found && window.innerWidth < 1024) foundRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [found]);
    const cards = found?.cards ?? [];
    const card = cards[0];
    const lots = (found?.lots ?? []).filter((l) => !l.movedTo);
    const moved = (found?.lots ?? []).filter((l) => l.movedTo);
    const keyOf = (l) => `${l.day}|${l.ref}`;
    const lot = lots.length === 1 ? lots[0] : lots.find((l) => keyOf(l) === lotKey) || null;
    const stageKey = stage.act;
    const last = lot?.events.filter((e) => e.stage === stageKey).at(-1) || null;
    const jets = stageKey === 'jet' && lot ? lot.machines : null;
    const clear = () => { setFound(null); setLotKey(''); setCorrect(false); setAnother(false); };
    const correctionOf = l => l && mayCorrect(user, stageKey) && !REPEATS.has(stageKey)
        ? l.events.findLast(event => event.stage === stageKey) : null;
    const valuesFor = (l, event = correctionOf(l)) => {
        const next = initialValues(stage);
        const planned = stageKey === 'jet' && l?.machines.find((m) => m.planned && m.free);
        if (planned) next.jetno = planned.name;
        if (event && stage.fields.length) {
            next[stage.fields[0].name] = event.at.slice(0,16);
            if (event.machine && stage.fields[1]) next[stage.fields[1].name] = event.machine;
        }
        return next;
    };
    function chooseLot(l) {
        setLotKey(l ? keyOf(l) : '');
        setCorrect(!!correctionOf(l));
        setValues(valuesFor(l));
        setRemarks(correctionOf(l)?.remarks || '');
        setAnother(false);
        setSaveError('');
    }
    const [values, setValues] = useState(() => initialValues(stage));
    const [remarks, setRemarks] = useState('');
    const [recent, addRecent] = useSession(user?.id || user?.loginId || user?.name);
    const previous = lot && recent.find(r=>r.day===lot.day && r.ref===lot.ref && r.station===stage.title);
    // The camera opens again after each saved lot, until the person closes it.
    const byCamera = useRef(false), lastCode = useRef('');
    const [pendingOverwrite, setPendingOverwrite] = useState(null);
    const [shownStage, setShownStage] = useState(stage.slug);
    if (shownStage !== stage.slug) {
        setShownStage(stage.slug);
        setValues(valuesFor(lot));
        setCorrect(!!correctionOf(lot));
        setRemarks(correctionOf(lot)?.remarks || ''); setSaveError(''); setPendingOverwrite(null); setFeedback(null);
    }
    function done(number, message) {
        setFeedback({text:message});
        toast.success(message);
        addRecent({ no: number, day: lot?.day, ref: lot?.ref, station: stage.title, at: nowLocalDateTime().slice(11, 16) });
        for (const key of REFRESH) void qc.invalidateQueries({ queryKey: [key] });
        next();
    }
    function unchanged(message='Already recorded. Nothing changed.') {
        setFeedback({text:message});
        toast.info(message);
        next();
    }
    function next() {
        setPendingOverwrite(null);
        clear();
        currentLookup.current=null;
        setJobNo('');
        if (byCamera.current) setScannerOpen(true); else inputRef.current?.focus();
    }
    const lookup = useMutation({
        mutationFn: ({ number, scanned }) => scanned ? productionService.searchScanned(scanned) : productionService.searchJobCard(number),
        onSuccess: (data, request) => {
            if (currentLookup.current !== request) return;
            if (!data.cards.length && !data.lots.length) {
                setFeedback({error:true,text:'No job card or lot found for '+request.number+'. Check the number or scan again.'});
                inputRef.current?.select();
                clear();
                return;
            }
            if (data.value) { request.number = data.value; setJobNo(data.value); }
            setFound(data);
            const open = data.lots.filter((l) => !l.movedTo);
            const selected=request.target && open.find(l=>keyOf(l)===keyOf(request.target));
            if (request.target && !selected) {
                clear();
                setFeedback({error:true,text:'This lot has moved or changed. Check its latest record.'});
                return;
            }
            chooseLot(selected || (open.length === 1 ? open[0] : null));
            // The next code of a USB reader replaces this one.
            if (document.activeElement === inputRef.current) inputRef.current.select();
        },
        onError: (e, request) => {
            if (currentLookup.current !== request) return;
            clear();
            setFeedback({error:true,text:errorMessage(e)});
        },
    });
    const submit = useMutation({
        mutationFn: (payload) => productionService.submitStage({ endpoint: stage.endpoint, payload }),
        onSuccess: (res, { jobcardno: no }) => {
            const text = [res?.message ?? `${no} updated`, res?.data?.note].filter(Boolean).join(' · ');
            if (res?.data?.unchanged) { unchanged(res.message || 'Already recorded. Nothing changed.'); } else done(no, text);
        },
        onError: (e) => {
            setPendingOverwrite(null);
            setSaveError(errorMessage(e));
        },
        onSettled: () => { saving.current=false; },
    });
    // a card that is in no issued lot keeps one record per stage
    const alreadyDone = lots.length ? '' : card ? pickString(card, stage.doneKey) : '';
    const missingRequired = stage.fields.some((f) => f.required && !values[f.name]);

    function write(payload) {
        if (saving.current) return;
        saving.current=true;
        setSaveError('');
        submit.mutate(payload);
    }
    function findJobCard(number,target,scanned) {
        if (!number || saving.current || formBusy || (lookup.isPending && currentLookup.current?.number===number)) return;
        if (found && currentLookup.current?.number===number && (!target || lot && keyOf(target)===keyOf(lot))) {
            setFeedback({text:'Already open. Review the existing entry below.'});
            return;
        }
        setFeedback(null);
        setSaveError('');
        const request = { number,target,scanned };
        currentLookup.current = request;
        clear();
        lookup.mutate(request);
    }

    // A link from another screen or station names its lot.
    const [params] = useSearchParams(), linked = params.get('q') || '';
    useEffect(() => { if (linked) { setJobNo(linked); findJobCard(linked); } }, [linked]);
    const soon = !!last && REPEATS.has(stageKey) && !correct && !another && minutesBetween(values[stage.fields[0].name], last.at) < AGAIN_MINUTES;
    function saveEntry(event) {
        event.preventDefault();
        if (soon) return setSaveError(`This lot was already recorded here at ${formatDate(last.at, true)}. Choose whether this is another pass or a correction.`);
        if (!found || submit.isPending || missingRequired || (lots.length && !lot)) return;
        const jobcardno = (card && pickString(card, 'JOBCARDNO')) || currentLookup.current?.number;
        if (!jobcardno) return;
        const payload = { jobcardno, remarks, ...(lot ? { lotRef: lot.ref, lotDay: lot.day } : {}), ...(lot && correct && last ? { replaces: last.id } : {}) };
        for (const field of stage.fields) {
            payload[field.name] = values[field.name];
        }
        if (alreadyDone) setPendingOverwrite(payload);
        else write(payload);
    }

    const busy = formBusy || submit.isPending;
    function editNumber(value) {
        byCamera.current = false;
        currentLookup.current = null;
        lookup.reset();
        setJobNo(value);
        setFeedback(null);
        clear();
    }
    const excel = !operator && <WorkExcel key={stage.slug} kind={FILE_OF[stageKey] || 'processing'} dates from={nowLocalDateTime().slice(0, 10)} report canEdit={canUpdate} upload={sendWorkbook} onSaved={() => REFRESH.forEach((key) => void qc.invalidateQueries({ queryKey: [key] }))}
        button="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:border-primary"/>;
    return (<div className="scan-workspace mx-auto flex w-full max-w-3xl flex-col gap-3">
        <LotScanner stage={stage} stations={mine} actions={excel} value={jobNo} inputRef={inputRef}
          onChange={editNumber} busy={busy} searching={lookup.isPending} found={!!found} feedback={feedback}
          cameraOpen={scannerOpen} find={findJobCard} scan={()=>{byCamera.current=true;lastCode.current='';setFeedback(null);setScannerOpen(true);}}/>
        {!found && !lookup.isPending && !feedback?.error && !scannerOpen && <ProductionResults scope="floor" query={jobNo} renderLot={hit=>
            <Button type="button" disabled={busy} onClick={()=>findJobCard(hit.ref,hit)}>Open lot</Button>}/>}
          {found && (<div ref={foundRef} className="scan-result scroll-mt-14 [overflow-wrap:anywhere]"><Panel>
              <PanelHeader title={lot ? `Lot ${lot.ref}` : card ? `Job card ${pickString(card, 'JOBCARDNO')}` : 'Choose the lot'}
                description={lot ? `${formatNumber(lot.kg, 2)} KG · planned ${formatDate(lot.date)}` : cards.length > 1 ? `${cards.length} order lines` : card ? `${formatNumber(card.KGS)} KG` : undefined}
                actions={lot?.state ? <Badge tone={lot.state.phase === 'open' ? 'neutral' : lot.state.phase === 'finished' ? 'success' : 'primary'}>{lot.state.label}</Badge>
                  : alreadyDone ? <Badge tone="warning">Already recorded {formatDate(alreadyDone, true)}</Badge> : undefined}/>
              <div className="flex flex-col gap-3 p-3">
                {lots.length > 1 && <Field label="This number has several lots. Choose the one at the machine." htmlFor="lot" required>
                  <Select id="lot" value={lotKey} disabled={busy} onChange={(e) => chooseLot(lots.find((l) => keyOf(l) === e.target.value) || null)}>
                    <option value="">Select the lot…</option>
                    {lots.map((l) => <option key={keyOf(l)} value={keyOf(l)}>{l.ref} · {l.colour} · {formatNumber(l.kg, 2)} KG · {l.state?.label}</option>)}
                  </Select>
                </Field>}
                {!lots.length && moved.length > 0 && <p role="alert" className="text-sm">This lot moved to {moved.map((l) => formatDate(l.movedTo)).join(', ')} and is not issued there yet.</p>}
                {lot ? <p className="text-base font-medium">{[lot.colour, lot.fabric, lot.loadedMachine || lot.plannedMachine].filter(Boolean).join(' · ')}{lot.manualLot && <span className="block text-sm font-normal text-muted-foreground">Manual Lot No. {lot.manualLot}</span>}</p> : !lots.length && card && <>
                  <p className="text-sm text-muted-foreground">This Job Card is not in any issued lot. {ownForm ? 'This entry belongs to an issued lot: search it by lot, colour or Manual Lot No.' : 'The entry is kept on the Job Card only.'}</p>
                  {cards.length > 1 && !operator ? <DataTable title="Orders of this Job Card" description="One record covers the whole Job Card." rows={cards} columns={ALLOCATION_COLUMNS} searchable={false}/>
                    : <Facts items={[...(operator ? [] : [['Customer', pickString(card, 'CUSTOMERNAME')]]), ['Fabric', pickString(card, 'ITEMNAME')], ['Colour', pickString(card, 'COLOR')], ['Manual Lot No.', pickString(card, 'MANUALLOTNO')], ['Job Card date', formatDate(card.JOBCARDDATE)], ['Jet', pickString(card, 'JETLOADING_MACHINE', 'JETNO')]]}/>}
                </>}

                {previous && <p role="status" className="rounded-lg bg-accent-soft px-3 py-2 text-sm">
                  Already saved here at {previous.at}. Check the entry before saving again.
                </p>}
                {!canUpdate && lot && <p className="border-t border-border pt-4 text-sm text-muted-foreground">Your account can see this lot. {stage.title} is recorded by its own department.</p>}
                {canUpdate && ownForm && !finishing && lot && <EntryStation onBusy={setFormBusy} key={keyOf(lot) + stage.slug} lot={lot} act={stageKey} onCancel={() => { clear(); inputRef.current?.focus(); }} onSaved={(result) => result?.unchanged ? unchanged() : done(currentLookup.current?.number || lot.ref, `${stage.title} saved.`)}/>}
                {canUpdate && finishing && lot && <FinishStation onBusy={setFormBusy} key={keyOf(lot)} lot={lot} canClose={mine.some((s) => s.act === 'closing')} onCancel={() => { clear(); inputRef.current?.focus(); }} onSaved={(result) => result?.unchanged ? unchanged(result.message) : done(currentLookup.current?.number || lot.ref, result?.message || 'Finishing saved.')}/>}
                {canUpdate && !ownForm && (lot || !lots.length && !moved.length) && <form className="flex flex-col gap-3 border-t border-border pt-3" onSubmit={saveEntry}>
                  {last && mayCorrect(user, stageKey) && <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={correct} disabled={stageKey === 'dyes' || submit.isPending} onChange={(e) => {
                      const prior = e.target.checked ? last : null;
                      setCorrect(!!prior); setAnother(false);
                      setValues(valuesFor(lot, prior)); setRemarks(prior?.remarks || '');
                    }}/>
                    <span>Correct the entry of {formatDate(last.at, true)}{last.machine ? ` (${last.machine})` : ''}{REPEATS.has(stageKey) ? '. Leave clear to record another pass.' : stageKey === 'jet' ? '. Leave clear if the lot was moved to another jet.' : '.'}</span>
                  </label>}
                  {last && REPEATS.has(stageKey) && !correct && minutesBetween(values[stage.fields[0].name], last.at) < AGAIN_MINUTES && <label className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm">
                    <input type="checkbox" className="mt-0.5 size-5 shrink-0" checked={another} disabled={submit.isPending} onChange={(e) => { setAnother(e.target.checked); setSaveError(''); }}/>
                    <span>This is another pass of the same lot. It was already recorded here at {formatDate(last.at, true)}.</span></label>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    {stage.fields.map((f) => (<Field key={f.name} label={f.label} htmlFor={f.name} required={f.required}>
                        {f.type === 'select' ? (<Select id={f.name} required={f.required} disabled={submit.isPending} value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}>
                            <option value="">Select…</option>
                            {jets && f.name === 'jetno' ? jets.map((m) => (<option key={m.name} value={m.name} disabled={!m.free && !correct}>
                                {m.name}{m.planned ? ' · planned' : ''}{m.capacity ? ` · ${formatNumber(m.capacity)} KG` : ''}{m.free ? '' : ` · ${m.why}`}
                              </option>)) : f.options?.map((o) => (<option key={o} value={o}>
                                {o}
                              </option>))}
                          </Select>) : (<Input id={f.name} type={f.type === 'datetime' ? 'datetime-local' : 'text'} max={f.type === 'datetime' ? nowLocalDateTime() : undefined} required={f.required} readOnly={submit.isPending} value={values[f.name]} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}/>)}
                      </Field>))}
                  </div>
                  {jets?.find((m) => m.name === values.jetno)?.note && <p role="status" className="text-sm text-muted-foreground">{jets.find((m) => m.name === values.jetno).note}</p>}
                  <Field label={stageKey === 'jet' && last && !correct ? 'Why the lot moved' : 'Remarks (optional)'} htmlFor="remarks">
                    <Textarea id="remarks" rows={2} value={remarks} readOnly={submit.isPending} onChange={(e) => setRemarks(e.target.value)}/>
                  </Field>
                  {saveError&&<p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{saveError}</p>}
                  <div className="scan-actions flex flex-wrap justify-end gap-2">
                    <Button variant="outline" disabled={submit.isPending} onClick={() => { clear(); setSaveError(''); inputRef.current?.focus(); }}>
                      Cancel
                    </Button>
                    <Button type="submit" size="lg" disabled={missingRequired} loading={submit.isPending}>
                      {alreadyDone ? 'Overwrite entry' : correct && last ? 'Save correction' : 'Save entry'}
                    </Button>
                  </div>
                </form>}
                {lot && <details className="border-t border-border pt-3"><summary className="cursor-pointer text-sm font-medium text-primary">Lot details and history</summary><div className="mt-3 flex flex-col gap-4"><LotDetails lot={lot} operator={operator}/></div></details>}
              </div>
            </Panel></div>)}
        <ScanHistory recent={recent} operator={operator} disabled={busy || lookup.isPending} reopen={r=>{
          byCamera.current=false;
          setJobNo(r.ref || r.no);
          findJobCard(r.ref || r.no,r.ref ? r : undefined);
        }}/>
        <JobCardQrScanner
          open={scannerOpen}
          skip={lastCode.current}
          feedback={feedback?.text}
          onManual={()=>{byCamera.current=false;setScannerOpen(false);requestAnimationFrame(()=>inputRef.current?.focus());}}
          onOpenChange={(open) => { setScannerOpen(open); if (!open) byCamera.current = false; }}
          onDetected={(number, scanned) => {
            setScannerOpen(false);
            lastCode.current = number;
            setJobNo(number);
            findJobCard(number, undefined, scanned);
          }}
        />
        <Dialog open={!!pendingOverwrite} closeDisabled={submit.isPending} onOpenChange={(open) => !open && !submit.isPending && setPendingOverwrite(null)}
          title="Overwrite production entry?"
          description={pendingOverwrite ? `Replace the current ${stage.title.toLowerCase()} entry for job card ${pendingOverwrite.jobcardno}?` : undefined}
          footer={<>
            <Button variant="outline" disabled={submit.isPending} onClick={() => setPendingOverwrite(null)}>Cancel</Button>
            <Button loading={submit.isPending} onClick={() => { if (pendingOverwrite) write(pendingOverwrite); }}>Overwrite entry</Button>
          </>}/>
    </div>);
}

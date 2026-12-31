import ShadeRecords from './shade-records.jsx';
import { rollNumbers } from './mes-roll-handoffs.jsx';
import { todayISO } from '../utils/plant-date.js';
import { useEffect, useRef, useState, useId } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { formatDate } from '@/utils/format';
import { LotNumbers } from './lot-detail.jsx';
import { plannerHref } from './navigation.js';

const dateSources = {
  FIFO: 'Received greige stock', EXTERNAL_DATE: 'Date verified by operator',
  ERP_ROLLS: 'Issued roll records', CARRY: 'Carried from earlier production',
  JOBWORK: 'Customer material receipt', STORE_RECEIPT: 'Store receipt of this order',
  LOT_RECORD: 'Earlier Lot Making record of this lot',
};
const lotSources = {
  entered: 'Recorded in Lot Making', jobcard: 'Matched to a Job Card', 'open lot': 'From the Open Job Cards report',
  erp: 'Made in the ERP for this lot', 'party lot': 'Party lot number',
};
// The one lot the ERP can mean: same order, customer, fabric, colour and Job Card. Several are left to the operator.
export const onlyMatch = lot => {
  const [option,...others]=lot.manualLotOptions || [];
  return !lot.greige && option && !others.length && lot.manualSrc!=='entered' && (!lot.manualLot || lot.manualLot===option.lot) ? option : null;
};

function labStatus(lot) {
  if (lot.lab === 'NOTOK') return ['Lab Dip rejected','crit'];
  if (lot.lab === 'OK' || lot.labdip === 'DONE') return ['Lab Dip approved','good'];
  if (lot.labdip === '-') return ['Lab Dip exempt',''];
  return ['Lab Dip pending','info'];
}

export default function LotMakingCard({lot,day,canEdit,overdue,save,confirm,notify=()=>{},onSaved,formatKg,formatAudit,stockBadge}) {
  const match = onlyMatch(lot), evidence = lot.greigeDateEvidence;
  const lotDate = lot.greigeDate || evidence?.date || '';
  const [manual,setManual] = useState(lot.manualLot || match?.lot || '');
  const [cards,setCards] = useState(match?.jobCards || lot.selectedJobCards || []);
  const [date,setDate] = useState(lotDate);
  const [rolls,setRolls] = useState('');
  const [editing,setEditing] = useState(false);
  const [dialog,setDialog] = useState('');
  // The action being saved: '', 'MADE', 'SHORT', 'REOPEN' or 'LINK'.
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const active = useRef(null), touched = useRef(false);
  const id = useId();
  const done = lot.greige === 'MADE', short = lot.greige === 'SHORT';
  const carried = lot.kind === 'carry' && !lot.requiresLotMaking;
  const editable = canEdit && !carried && !lot.lotMakingLocked;
  const showForm = editable && dialog === 'edit';
  // Only strict receipt booking insists on the date. An older lot without a dated receipt is completed without one.
  const dateNeeded = !!lot.greigeTraceMissing;
  const jobCardDates = (lot.jobCardDates || []).map(card=>`${card.jobCard} · ${formatDate(card.date)}`).join(', ');
  const options = lot.manualLotOptions || [];
  const cardKey = cards.join(',');
  const selected = options.find(option=>option.lot===manual && option.jobCards.join(',')===cardKey);
  const savedCards = (lot.selectedJobCards || []).join(',');
  const savedMatch = options.some(option=>option.lot===lot.manualLot && option.jobCards.join(',')===savedCards);
  const showChoices = !done && options.length>0 && (!savedMatch || editing);
  const suggestedDate = !lot.greigeDate && !!date && date===evidence?.date;
  // Mixed bath: the existing lot stays; Lot Making records one new lot for the fresh orders.
  const mixedPending = lot.mixedFresh?.length>0 && !done;
  const identityFixed = !mixedPending && !!lot.manualLot &&
    (lot.kind==='combined' || lot.kind==='carry' && lot.jobCards?.length>0 || done && !!savedCards);
  const canSaveLink = !lot.greige && !identityFixed && selected &&
    (manual!==lot.manualLot || cardKey!==savedCards);
  const [lab,tone] = labStatus(lot);
  const state = done ? carried ? 'Made · carried' : 'Made' : short ? 'Greige short' : 'Pending';

  function reset() {
    touched.current=false;
    setManual(mixedPending ? '' : lot.manualLot || match?.lot || '');
    setCards(match?.jobCards || lot.selectedJobCards || []);
    setDate(lotDate);
    setRolls('');
    setError('');
  }

  function restore() {
    reset();
    setEditing(false);
    setDialog('');
  }

  // Another user or an import can change the lot while this form is open. A new status ends the form: its actions no
  // longer apply. New reference details fill the form only while nothing has been typed.
  const shown = useRef(lot.greige+'|'+!!lot.lotMakingLocked);
  useEffect(()=>{
    const next=lot.greige+'|'+!!lot.lotMakingLocked, changed=shown.current!==next;
    shown.current=next;
    if (dialog!=='edit') reset();
    else if (changed) {
      // Its own save can show up here before the answer does: the lot is saved, so the form does not wait for it.
      if (!active.current) notify(`Lot ${lot.ref} was updated in another session.`);
      active.current=null;
      setBusy('');
      restore();
    } else if (!touched.current) reset();
  },[lot.manualLot,lot.greige,lotDate,savedCards,lot.lotMakingLocked,match?.id]);

  async function change(status) {
    if (active.current || !showForm) return;
    setError('');
    if (status==='MADE' && dateNeeded && !date) {
      setError('Enter the Greige In-house Date.');
      return;
    }
    // Asked before anything is locked: an unanswered question leaves the form usable.
    if ((status==='SHORT' || status==='') && !await confirm({
      title: status==='SHORT' ? 'Mark greige short?' : 'Reopen lot making?',
      text: status==='SHORT'
        ? 'This holds the affected order lines for stock review and records the shortage in production.'
        : 'This clears the current mark and releases any recorded greige allocation for this lot.',
      danger:true, yes:status==='SHORT'?'Mark greige short':'Reopen lot',
    })) return;
    if (active.current) return;
    const request={}, current=()=>active.current===request;
    active.current=request;
    setBusy(status || 'REOPEN');
    try {
      const result=await save(status==='LINK'?'/api/stages/greige/link':'/api/stages/greige',{
        day,ref:lot.ref,status,manualLot:status ? manual.trim() : lot.manualLot,
        expectedGreige:lot.greige || '',
        greigeDate:status==='MADE' && date && (dateNeeded || date!==lotDate) ? date : undefined,
        jobCards:status ? cards : lot.selectedJobCards,
        rollNos:status==='MADE' && lot.stockRolls>0 ? rollNumbers(rolls) : undefined,
      });
      if (!current()) {
        if (result.ok) refresh(result);
        return;
      }
      if (result.ok) {
        setEditing(false);
        setDialog('');
        refresh(result);
      } else if (result.offline || result.status>=502) await recover(status,current);
      else {
        setError(result.error);
        // The server knows a newer state of this lot.
        if (result.status===409) refresh(result);
      }
    } catch {
      if (current()) setError('Could not confirm the save. Refresh the lot before trying again.');
    } finally {
      if (current()) {
        active.current=null;
        setBusy('');
      }
    }
  }

  // The save is done: a refresh that fails or takes long says so on the page and never holds the form.
  function refresh(result) {
    result?.warnings?.forEach(text=>notify(text));
    Promise.resolve(onSaved(result)).catch(()=>notify('Saved. Refresh the page to see the latest lots.'));
  }

  // The answer was lost, so the save may have reached the server. The lot itself tells.
  async function recover(status,current) {
    const fresh=await onSaved(null);
    if (!current()) return;
    const now=fresh?.lots?.find(item=>item.ref===lot.ref);
    if (!now) {
      setError('No answer from NathColor. Check your connection, then try again. A repeated save is recorded once.');
      return;
    }
    const saved=status==='LINK'
      ? now.manualLot===manual.trim() && (now.selectedJobCards || []).join(',')===cardKey
      : (now.greige || '')===status && (status!=='MADE' || (!manual.trim() || now.manualLot===manual.trim()) && (!date || now.greigeDate===date));
    if (saved) {
      notify(`Lot ${lot.ref} was saved.`,'ok');
      restore();
    } else setError('The answer was lost and this lot is not saved yet. Try again.');
  }

  function choose(event) {
    const option=options.find(item=>item.id===event.target.value);
    if (!option) return;
    touched.current=true;
    setManual(option.lot);
    setCards(option.jobCards);
    setError('');
  }

  function openEdit() {
    setError('');
    setEditing(true);
    setDialog('edit');
  }

  const dateLabel = lotDate ? formatDate(lotDate) : 'Not recorded';
  const detailRows = [
    ['Job Cards',savedCards || lot.jobCards?.join(', ') || '—'],
    ['Lot source',lotSources[lot.manualSrc] || '—'],
    ...(lot.shade ? [['Shade group',lot.shade]] : []),
    ...(jobCardDates ? [['Job Card date (reference)',jobCardDates]] : []),
    ['Date source',dateSources[lot.greigeDate ? lot.greigeDateSource : evidence?.source] || (lot.greigeDate ? 'Saved production record' : 'No dated receipt recorded')],
    ...(lot.gBy ? [['Last saved',lot.gBy + (lot.gAt ? ' · '+formatAudit(lot.gAt) : '')]] : []),
    ...(lot.greigeKg > 0 && lot.greigeKg < lot.kg - 0.05 ? [['New greige',formatKg(lot.greigeKg)+' kg']] : []),
    ...(lot.swatch ? [['Swatch',lot.swatch]] : []),
  ];
  const dialogActions = dialog === 'details' ? <>
    {editable && <Button size="sm" onClick={openEdit}>{done?'Correct Lot':short?'Review Shortage':'Complete Lot Making'}</Button>}
    <Button size="sm" variant="outline" onClick={()=>setDialog('')}>Close</Button>
  </> : <>
    <Button size="sm" disabled={!!busy} loading={busy==='MADE'} onClick={()=>change('MADE')}>
      {done?'Save correction':lot.verifyExistingMaterial?'Verify material':'Mark made'}
    </Button>
    {!lot.greige && <Button size="sm" variant="outline" disabled={!!busy} loading={busy==='SHORT'} onClick={()=>change('SHORT')}>Mark short</Button>}
    {canSaveLink && <Button size="sm" variant="outline" disabled={!!busy} loading={busy==='LINK'} onClick={()=>change('LINK')}>Save Job Card link</Button>}
    {editing && !!lot.greige && <Button size="sm" variant="outline" disabled={!!busy} loading={busy==='REOPEN'} onClick={()=>change('')}>Reopen lot</Button>}
    <Button size="sm" variant="outline" disabled={!!busy} onClick={restore}>Cancel</Button>
  </>;

  return <>
    <article className={`card lotcard lot-making-card ${done?'st-made':short?'st-short':''}`}>
      <header className="lot-making-heading">
        <div className="lot-making-machine"><strong>{lot.mc}</strong><span>Batch {lot.batch}</span></div>
        <strong className="lot-making-weight">{formatKg(lot.kg)} kg</strong>
      </header>
      <div className="lot-making-fabric">
        <strong>{lot.fabric}</strong><span>{lot.colour}</span>
      </div>
      <div className="lot-making-tags">
        <span className={`lot-making-status ${done?'good':short?'crit':''}`}>{state}</span>
        <span className={`lot-making-status ${tone}`}>{lab}</span>
        {!done && !short && stockBadge}
        {overdue && !lot.greige && <span className="lot-making-status crit">Overdue</span>}
      </div>
      <div className="lot-making-facts">
        <div><span className="small muted">Lot No.</span><strong>{lot.manualLot || 'N/A'}</strong></div>
        <div><span className="small muted">Greige In-house Date</span><strong>{dateLabel}</strong></div>
        {!lotDate && jobCardDates && <div><span className="small muted">Job Card Date (reference)</span><strong>{jobCardDates}</strong></div>}
      </div>
      {(lot.cust || lot.ids || lot.ref) && <p className="lot-making-reference">
        {[lot.cust,lot.ids,lot.ref].filter(Boolean).join(' · ')}
      </p>}
      {dateNeeded && done && <p className="lot-making-warning">Greige date needs verification.</p>}
      <footer className="lot-making-actions">
        <button type="button" className="btn outline sm" onClick={()=>setDialog('details')}>Details</button>
        {editable && <button type="button" className={"btn sm "+(done?"outline":"primary")} onClick={openEdit}>
          {done ? 'Correct Lot' : short ? 'Review Shortage' : 'Complete Lot Making'}
        </button>}
      </footer>
    </article>

    <Dialog open={!!dialog} onOpenChange={open=>{if(!open){if(busy)return;restore();}}}
      title={dialog==='edit' ? done ? 'Correct Lot' : short ? 'Review Greige Shortage' : 'Complete Lot Making' : 'Lot Details'}
      description={`${lot.ref} · ${lot.mc} · Batch ${lot.batch}`}
      className="sm:max-w-2xl lot-making-dialog" closeDisabled={!!busy} footer={dialogActions}>
      <div className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="font-semibold">{lot.fabric}</p>
          <p className="text-sm text-muted-foreground">{lot.colour}{lot.cust ? ` · ${lot.cust}` : ''}</p>
          <p className="mt-1 text-sm">{formatKg(lot.kg)} kg · Manual Lot No. {lot.manualLot || 'N/A'} · {dateLabel}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <span className={`lot-making-status ${done?'good':short?'crit':''}`}>{state}</span>
            <span className={`lot-making-status ${tone}`}>{lab}</span>
            {overdue && !lot.greige && <span className="lot-making-status crit">Overdue</span>}
          </div>
        </div>
        {dialog==='details' ? <>
          <dl className="lot-making-detail-list">
            {detailRows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            {lot.ids&&<div><dt>Order IDs</dt><dd>{lot.ids}</dd></div>}
            <div><dt>Lot reference</dt><dd>{lot.ref}</dd></div>
          </dl>
          <ShadeRecords standards={lot.standards}/>
          {canEdit && (done || lot.lotMakingLocked) && <LotNumbers lot={{day,ref:lot.ref,manualLot:lot.manualLot,manualCard:lot.manualCard,canEditNumbers:true}} onSaved={()=>onSaved(null)}/>}
          {lot.lotMakingLocked && <p className="text-sm text-muted-foreground">
            Production has recorded work for this lot. <a className="font-medium text-primary underline" href={plannerHref('closings/'+day)}>Review closing</a>.
          </p>}
        </> : showForm && <>
          <div className="lot-making-edit-grid">
            <Field label={mixedPending ? 'New lot No. (fresh orders)' : 'Manual Lot No. (optional)'} htmlFor={`${id}-lot`}
              hint={mixedPending ? `Existing lot ${lot.existingLots || lot.openLots} stays. New lot for ${lot.mixedFresh.map(m=>m.oid).join(', ')}.` : 'Leave it empty if the lot has no number yet. It can be entered later.'}>
              <Input id={`${id}-lot`} disabled={!!busy || identityFixed} value={manual}
                onChange={event=>{touched.current=true;setManual(event.target.value);setCards([]);setError('');}}/>
            </Field>
            {(dateNeeded || lot.verifyExistingMaterial || editing && done) && <Field label={'Greige In-house Date'+(dateNeeded?'':' (optional)')} htmlFor={`${id}-date`}
              hint={suggestedDate ? `From: ${dateSources[evidence.source]}.`
                : !lotDate && !dateNeeded ? 'No dated receipt is recorded. Leave it empty if the date is not known.' : undefined}>
              <Input id={`${id}-date`} type="date" max={todayISO()} disabled={!!busy} value={date}
                onChange={event=>{touched.current=true;setDate(event.target.value);}}/>
            </Field>}
            {lot.stockRolls>0 && !short && <Field label={`Reserved roll numbers (${lot.stockRolls})`} htmlFor={`${id}-rolls`} hint="Separate the numbers with commas. They must be the rolls issued for this lot.">
              <Input id={`${id}-rolls`} disabled={!!busy} value={rolls} onChange={event=>{touched.current=true;setRolls(event.target.value);setError('');}}/>
            </Field>}
          </div>
          {showChoices && <Field label={options.length>1?'Choose the matching Job Card':'Use the matching Job Card'} htmlFor={`${id}-job-card`}>
            <Select id={`${id}-job-card`} value={selected?.id || ''} onChange={choose} disabled={!!busy}>
              <option value="">Select Job Card / lot</option>
              {options.map(option=><option key={option.id} value={option.id}>{option.lot} · {option.jobCards.join(', ')}</option>)}
            </Select>
          </Field>}
          {dateNeeded && <p className="text-sm text-accent">Greige date needs verification.</p>}
          {!lotDate && jobCardDates && <p className="text-xs text-muted-foreground">For reference, Job Card date: {jobCardDates}. This is not a receipt date.</p>}
          {identityFixed && <p className="text-xs text-muted-foreground">The physical lot identity is fixed by its production history.</p>}
          {error && <p className="clean-alert small" role="alert">{error}</p>}
        </>}
      </div>
    </Dialog>
  </>;
}

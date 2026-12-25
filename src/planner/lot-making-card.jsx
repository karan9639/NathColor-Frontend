import { todayISO } from '../utils/plant-date.js';
import { useEffect, useRef, useState, useId } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { formatDate } from '@/utils/format';
import { plannerHref } from './navigation.js';

const dateSources = {
  FIFO: 'Received greige stock', EXTERNAL_DATE: 'Date verified by operator',
  ERP_ROLLS: 'Issued roll records', CARRY: 'Carried from earlier production',
};
const lotSources = {
  entered: 'Recorded in Lot Making', jobcard: 'Matched to a Job Card', 'open lot': 'From the Open Job Cards report',
};

function labStatus(lot) {
  if (lot.lab === 'NOTOK') return ['Lab Dip rejected','crit'];
  if (lot.lab === 'OK' || lot.labdip === 'DONE') return ['Lab Dip approved','good'];
  if (lot.labdip === '-') return ['Lab Dip exempt',''];
  return ['Lab Dip pending','info'];
}

export default function LotMakingCard({lot,day,canEdit,overdue,save,confirm,onSaved,formatKg,formatAudit,stockBadge}) {
  const [manual,setManual] = useState(lot.manualLot || '');
  const [cards,setCards] = useState(lot.selectedJobCards || []);
  const [date,setDate] = useState(lot.greigeDate || '');
  const [editing,setEditing] = useState(false);
  const [dialog,setDialog] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const active = useRef(false);
  const id = useId();
  const done = lot.greige === 'MADE', short = lot.greige === 'SHORT';
  const carried = lot.kind === 'carry' && !lot.requiresLotMaking;
  const editable = canEdit && !carried && !lot.lotMakingLocked;
  const showForm = editable && dialog === 'edit';
  const dateNeeded = lot.verifyExistingMaterial && !done || lot.greigeTraceMissing;
  const options = lot.manualLotOptions || [];
  const cardKey = cards.join(',');
  const selected = options.find(option=>option.lot===manual && option.jobCards.join(',')===cardKey);
  const savedCards = (lot.selectedJobCards || []).join(',');
  const savedMatch = options.some(option=>option.lot===lot.manualLot && option.jobCards.join(',')===savedCards);
  const showChoices = !done && options.length>0 && (!savedMatch || editing);
  // Mixed bath: the existing lot stays; Lot Making records one new lot for the fresh orders.
  const mixedPending = lot.mixedFresh?.length>0 && !done;
  const identityFixed = !mixedPending && !!lot.manualLot &&
    (lot.kind==='combined' || lot.kind==='carry' && lot.jobCards?.length>0 || done && !!savedCards);
  const canSaveLink = !lot.greige && !identityFixed && selected &&
    (manual!==lot.manualLot || cardKey!==savedCards);
  const [lab,tone] = labStatus(lot);
  const state = done ? carried ? 'Made · carried' : 'Made' : short ? 'Greige short' : 'Pending';

  function restore() {
    setManual(mixedPending ? '' : lot.manualLot || '');
    setCards(lot.selectedJobCards || []);
    setDate(lot.greigeDate || '');
    setEditing(false);
    setDialog('');
    setError('');
  }

  useEffect(()=>{
    restore();
  },[lot.manualLot,lot.greige,lot.greigeDate,savedCards,lot.lotMakingLocked]);

  async function change(status) {
    if (active.current || !showForm) return;
    setError('');
    if (status==='MADE' && (!manual.trim() || dateNeeded && !date)) {
      setError(!manual.trim() ? 'Enter the physical Lot No. or choose its Job Card.' : 'Enter the Greige In-house Date.');
      return;
    }
    active.current=true;
    setBusy(true);
    try {
      if ((status==='SHORT' || status==='') && !await confirm({
        title: status==='SHORT' ? 'Mark greige short?' : 'Reopen lot making?',
        text: status==='SHORT'
          ? 'This holds the affected order lines for stock review and records the shortage in production.'
          : 'This clears the current mark and releases any recorded greige allocation for this lot.',
        danger:true, yes:status==='SHORT'?'Mark greige short':'Reopen lot',
      })) return;
      const result=await save(status==='LINK'?'/api/stages/greige/link':'/api/stages/greige',{
        day,ref:lot.ref,status,manualLot:status ? manual.trim() : lot.manualLot,
        expectedGreige:lot.greige || '',
        greigeDate:status==='MADE' && (dateNeeded || date!==lot.greigeDate) ? date : undefined,
        jobCards:status ? cards : lot.selectedJobCards,
      });
      if (!result.ok) {setError(result.error);return;}
      setEditing(false);
      setDialog('');
      await onSaved(result);
    } catch {
      setError('Could not confirm the save. Refresh the lot before trying again.');
    } finally {
      active.current=false;
      setBusy(false);
    }
  }

  function choose(event) {
    const option=options.find(item=>item.id===event.target.value);
    if (!option) return;
    setManual(option.lot);
    setCards(option.jobCards);
    setError('');
  }

  function openEdit() {
    setError('');
    setEditing(true);
    setDialog('edit');
  }

  const dateLabel = lot.greigeDate ? formatDate(lot.greigeDate) : 'Not recorded';
  const detailRows = [
    ['Job Cards',savedCards || lot.jobCards?.join(', ') || '—'],
    ['Lot source',lotSources[lot.manualSrc] || '—'],
    ...(lot.shade ? [['Shade group',lot.shade]] : []),
    ['Date source',dateSources[lot.greigeDateSource] || (lot.greigeDate ? 'Saved production record' : 'No dated receipt recorded')],
    ...(lot.gBy ? [['Last saved',lot.gBy + (lot.gAt ? ' · '+formatAudit(lot.gAt) : '')]] : []),
    ...(lot.greigeKg > 0 && lot.greigeKg < lot.kg - 0.05 ? [['New greige',formatKg(lot.greigeKg)+' kg']] : []),
    ...(lot.swatch ? [['Swatch',lot.swatch]] : []),
  ];
  const dialogActions = dialog === 'details' ? <>
    {editable && <Button size="sm" onClick={openEdit}>{done?'Correct Lot':short?'Review Shortage':'Complete Lot Making'}</Button>}
    <Button size="sm" variant="outline" onClick={()=>setDialog('')}>Close</Button>
  </> : <>
    <Button size="sm" disabled={busy} loading={busy} onClick={()=>change('MADE')}>
      {done?'Save correction':lot.verifyExistingMaterial?'Verify material':'Mark made'}
    </Button>
    {!lot.greige && <Button size="sm" variant="outline" disabled={busy} onClick={()=>change('SHORT')}>Mark short</Button>}
    {canSaveLink && <Button size="sm" variant="outline" disabled={busy} onClick={()=>change('LINK')}>Save Job Card link</Button>}
    {editing && !!lot.greige && <Button size="sm" variant="outline" disabled={busy} onClick={()=>change('')}>Reopen lot</Button>}
    <Button size="sm" variant="outline" disabled={busy} onClick={restore}>Cancel</Button>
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
        <div><span className="small muted">Lot No.</span><strong>{lot.manualLot || 'Unassigned'}</strong></div>
        <div><span className="small muted">Greige In-house Date</span><strong>{dateLabel}</strong></div>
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
      className="sm:max-w-2xl lot-making-dialog" closeDisabled={busy} footer={dialogActions}>
      <div className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <p className="font-semibold">{lot.fabric}</p>
          <p className="text-sm text-muted-foreground">{lot.colour}{lot.cust ? ` · ${lot.cust}` : ''}</p>
          <p className="mt-1 text-sm">{formatKg(lot.kg)} kg · {lot.manualLot || 'Lot unassigned'} · {dateLabel}</p>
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
          {lot.lotMakingLocked && <p className="text-sm text-muted-foreground">
            Production has recorded work for this lot. <a className="font-medium text-primary underline" href={plannerHref('closings/'+day)}>Review closing</a>.
          </p>}
        </> : showForm && <>
          <div className="lot-making-edit-grid">
            <Field label={mixedPending ? 'New lot No. (fresh orders)' : 'Lot No.'} htmlFor={`${id}-lot`}
              hint={mixedPending ? `Existing lot ${lot.existingLots || lot.openLots} stays. New lot for ${lot.mixedFresh.map(m=>m.oid).join(', ')}.` : undefined}>
              <Input id={`${id}-lot`} disabled={busy || identityFixed} value={manual}
                onChange={event=>{setManual(event.target.value);setCards([]);setError('');}}/>
            </Field>
            {(dateNeeded || editing && done) && <Field label="Greige In-house Date" htmlFor={`${id}-date`}>
              <Input id={`${id}-date`} type="date" max={todayISO()} disabled={busy} value={date} onChange={event=>setDate(event.target.value)}/>
            </Field>}
          </div>
          {showChoices && <Field label={options.length>1?'Choose the matching Job Card':'Use the matching Job Card'} htmlFor={`${id}-job-card`}>
            <Select id={`${id}-job-card`} value={selected?.id || ''} onChange={choose} disabled={busy}>
              <option value="">Select Job Card / lot</option>
              {options.map(option=><option key={option.id} value={option.id}>{option.lot} · {option.jobCards.join(', ')}</option>)}
            </Select>
          </Field>}
          {dateNeeded && <p className="text-sm text-accent">{done?'Greige date needs verification.':'Existing lot. Verify the in-house date.'}</p>}
          {identityFixed && <p className="text-xs text-muted-foreground">The physical lot identity is fixed by its production history.</p>}
          {error && <p className="clean-alert small" role="alert">{error}</p>}
        </>}
      </div>
    </Dialog>
  </>;
}

import { LotHold } from './lot-hold.jsx';
import { firstReleaseDate } from '@/components/planning/hold-dialog';
import { nowLocalDateTime, todayISO } from '../utils/plant-date.js';
import { useId, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { plannerHref } from './navigation.js';
import { compactIds } from './issue-plan.jsx';

const batchStatuses = [['Done','Done'], ['Part done','Part'], ['Not done','Not Done']];
const lineStatuses = [...batchStatuses, ['Hold','Hold'], ['Closed','Closed']];
const nameOf = line => line.oid || line.order || line.id;
const value = number => number == null ? '—' : Number(number).toLocaleString('en-IN', { maximumFractionDigits: 4 });
const labelOf = status => batchStatuses.find(([key])=>key===status)?.[1] || status;
// The STATUS list of the DYEING HOUSE CLOSING FORMAT, and what each word is saved as
const FACTORY = [
  ['DONE',{status:'Done'},'Goes to Finishing.'],
  ['GREIGE NOT READY',{status:'Not done',reason:'Greige not ready'},'Goes to the Plan Hold List until the greige is ready or the release date.'],
  ['LAB DIP NOT OK',{status:'Not done',reason:'Lab dip not OK'},'Goes to the Plan Hold List until the lab dip is OK or the release date.'],
  ['SHADE NOT OK-RE DYE',{status:'Not done',reason:'Shade not OK - re-dye'},'The same lot is planned again first, with its own fabric.'],
  ['HOLD',{status:'Not done',reason:'Hold'},'Stays on the Plan Hold List until the Release Date or until it is released.'],
];
const MORE = [['PART DONE',{status:'Part done'},'The dyed KG goes to Finishing. The balance is planned again.'],
  ['OTHER REASON',{status:'Not done',reason:''},'The lot is planned again.']];
const CHOICES = [...FACTORY,...MORE];
const isFactory = word => FACTORY.some(([key])=>key===word);
const HELD = new Set(['GREIGE NOT READY','LAB DIP NOT OK','HOLD']);
// a saved closing -> the word it was recorded with
const wordOf = entry => !entry?.status ? '' : entry.status==='Not done'
  ? FACTORY.find(([,saved])=>saved.reason && saved.reason.toLowerCase()===String(entry.reason||'').toLowerCase())?.[0] || 'OTHER REASON'
  : entry.status==='Done' ? 'DONE' : 'PART DONE';
const statusOf = word => CHOICES.find(([key])=>key===word)?.[1].status || '';
function StatusOptions({blocked}) {
  const list = items => items.map(([word,saved])=><option key={word} value={word} disabled={blocked&&hasOutput(saved.status)}>{word}</option>);
  return <>{list(FACTORY)}<optgroup label="Other">{list(MORE)}</optgroup></>;
}
const hasOutput = status => status==='Done' || status==='Part done';
const numberObject = json => {
  try { return JSON.parse(json || '{}') || {}; }
  catch { return {}; }
};

function Reason({reasons, current, onChange}) {
  const options = current && !reasons.includes(current) ? [current,...reasons] : reasons;
  return <Field label="Reason" required><Select value={current} onChange={event=>onChange(event.target.value)}>
    <option value="">Select a reason</option>
    {options.map(reason=><option key={reason}>{reason}</option>)}
  </Select></Field>;
}

// Ref PO No. is shown in Batch details and exported to Excel; the cards do not repeat it.
const CARD_FACTS = [['Brand','brand'],['GSM','gsm'],['UOM','uom']];
const FACTS = [...CARD_FACTS,['Ref PO No.','refPo']];
const factText = text => text || 'Not available';
const erpNote = erp => !erp ? '' : [erp.linked<erp.orders?erp.linked+' of '+erp.orders+' orders have an ERP card':'',erp.possible?.length?(erp.linked?'Other ERP lots of these orders: ':'ERP lots of this order, batch not stated: ')+compactIds(erp.possible.join(', '),4):'',erp.closedKg>0?'ERP closed '+value(erp.closedKg)+' KG':''].filter(Boolean).join(' · ');

// Each order with its own values. KG is recorded once for the batch, so it is not repeated here.
function OrderDetails({orders}) {
  if (!orders?.length) return null;
  return <div className="mt-4 overflow-x-auto">
    <table className="w-full text-left text-sm">
      <caption className="pb-2 text-left font-medium">Orders in this batch</caption>
      <thead><tr className="border-b border-border">{['Order ID',...FACTS.map(([label])=>label)].map(label=><th key={label} scope="col" className="py-1 pr-3 font-medium whitespace-nowrap">{label}</th>)}</tr></thead>
      <tbody>{orders.map((order,index)=><tr key={order.oid+':'+index} className="border-b border-border align-top">
        <th scope="row" className="py-1 pr-3 font-normal">{order.oid}</th>
        {FACTS.map(([label,key])=><td key={key} className={'py-1 pr-3 break-words'+(order[key]?'':' text-muted-foreground')}>{factText(order[key])}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function BatchDetails({lot, formatDate, onClose}) {
  const entry = lot.entry;
  const values = [
    ['Manual Lot No.',lot.unverifiedLot?lot.unverifiedLot+' (unverified)':entry?.lots||lot.openLots],['Job Card No.',(lot.jobCards || []).join(', ')],['Order IDs',lot.ids],
    ...FACTS.map(([label,key])=>[label,factText(lot.facts?.[key])]),
    ['Planned metres',lot.planMtr>0?value(lot.planMtr):''],
    ['Shade reference',lot.swatch],['Dyeing date',formatDate(entry?.dyed_on)],['Dyeing time',entry?.dyed_time],
    ['Actual machine',entry?.actual_mc],['Handed to',entry?.bunch_to],['Handover date',formatDate(entry?.bunch_on)],
    ['Finishing date',formatDate(lot.finishedOn)],['Saved by',entry?.by],
  ].filter(([,detail])=>detail);
  return <Dialog open title="Batch details" description={lot.ref}
    onOpenChange={open=>!open&&onClose()} footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
    {values.length ? <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
      {values.map(([label,detail])=><div key={label} className="contents">
        <dt className="font-medium">{label}</dt><dd className="break-words text-muted-foreground">{detail}</dd>
      </div>)}
    </dl>:<p className="text-sm">No additional details recorded.</p>}
    <OrderDetails orders={lot.orderDetails}/>
  </Dialog>;
}

function ActualDetails({draft, change, machines, lot}) {
  const eligible = Array.isArray(lot.eligibleMachines) ? machines.filter(machine=>lot.eligibleMachines.includes(machine)) : machines;
  const options = [...new Set([...(draft.actualMachine?[draft.actualMachine]:[]),...eligible])];
  return <details className="rounded-lg border border-border p-3">
    <summary className="cursor-pointer text-sm font-medium">Machine, time and handover</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <Field label="Actual machine"><Select value={draft.actualMachine} onChange={e=>change('actualMachine',e.target.value)}>
        <option value="">Use planned machine</option>
        {options.map(machine=><option key={machine}>{machine}</option>)}
      </Select></Field>
      <Field label="Dyeing time"><Input type="time" max={draft.dyedOn===todayISO() ? nowLocalDateTime().slice(11) : undefined} value={draft.dyedTime} onChange={e=>change('dyedTime',e.target.value)}/></Field>
      <Field label="Handover date"><Input type="date" min={draft.dyedOn || undefined} max={todayISO()} value={draft.bunchOn} onChange={e=>change('bunchOn',e.target.value)}/></Field>
      <Field label="Handed to"><Input value={draft.bunchTo} onChange={e=>change('bunchTo',e.target.value)}/></Field>
    </div>
  </details>;
}

function ClosingForm({lot, day, mode, canEdit, reasons, machines, request, refresh, notify, onClose, formatDate, today, preparation}) {
  const id = useId();
  const saving = useRef(false);
  // Keep the revision and editable data from the same snapshot. A background
  // refresh must not move an open edit onto somebody else's saved revision.
  const [original] = useState(lot);
  const entry = original.entry || {};
  const lines = original.lines || [];
  const shares = original.allocations || [];
  const byLine = mode==='lines';
  const clear = mode==='clear';
  const [word,setWord] = useState(byLine || clear || mode==='NOT DONE' ? '' : mode);
  const status = statusOf(word);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [draft,setDraft] = useState(()=>({
    kg:entry.kg_done ?? original.erpLot?.closedKg ?? '', reason:wordOf(entry)==='OTHER REASON' ? entry.reason || '' : '', remarks:entry.remarks || '', releaseOn:formatDate(entry.release_on)>=firstReleaseDate() ? formatDate(entry.release_on) : '',
    lots:original.unverifiedLot || entry.lots || original.openLots || '', dyedOn:formatDate(entry.dyed_on) || String(original.batchEnd||'').slice(0,10) || formatDate(original.erpLot?.closedOn) || '',
    actualMachine:entry.actual_mc || original.loadedMachine || '', dyedTime:entry.dyed_time || (entry.dyed_on ? '' : String(original.batchEnd||'').slice(11,16)),
    bunchOn:formatDate(entry.bunch_on), bunchTo:entry.bunch_to || '',
    weights:numberObject(entry.allocation_kg), quantities:numberObject(entry.order_quantities),
    measurementRef:entry.measurement_ref || '',
  }));
  const [edits,setEdits] = useState(()=>Object.fromEntries(lines.map(line=>[line.id,{
    status:line.dyeStatus || '', kg:line.dyeStatus==='Not done' ? '' : line.kgDone ?? '',
    reason:line.dyeReason || '', qty:line.actualOrderQty ?? '', measurementRef:line.measurementRef || '',
  }])));

  const sharedPart = status==='Part done' && shares.length>1;
  const sharedKg = Number(shares.reduce((sum,share)=>sum+(Number(draft.weights[share.id])||0),0).toFixed(4));
  const difference = hasOutput(status) && Number(sharedPart ? sharedKg || draft.kg : draft.kg)>0 ? Number((Number(sharedPart ? sharedKg || draft.kg : draft.kg)-original.kg).toFixed(2)) : 0;
  const positive = hasOutput(status) || byLine && lines.some(line=>Number(edits[line.id].kg)>0 && edits[line.id].status!=='Not done');
  const changed = Number(lot.entry?.at || 0)!==Number(entry.at || 0);
  const close = () => { if (!saving.current) onClose(); };
  function change(key, next) { setError('');setDraft(previous=>({...previous,[key]:next})); }
  function edit(line, field, next) {
    setError('');
    setEdits(previous=>({...previous,[line]:{...previous[line],[field]:next}}));
  }
  async function submit(event) {
    event.preventDefault();
    if (!canEdit || saving.current || changed || !byLine && !clear && !status) return;
    const base = {day,ref:original.ref,expectedAt:entry.at||0,remarks:draft.remarks,
      lots:draft.lots,dyedOn:positive?draft.dyedOn:'',dyedTime:positive?draft.dyedTime:'',
      actualMachine:positive?draft.actualMachine:'',bunchOn:positive?draft.bunchOn:'',bunchTo:positive?draft.bunchTo:''};
    let payload = {...base,status:clear?'':status};
    if (!byLine && !clear && isFactory(word)) payload.factoryStatus=word;
    if (byLine) {
      if (lines.some(line=>!edits[line.id].status)) return setError('Choose a status for every order.');
      if (preparation && lines.some(line=>hasOutput(edits[line.id].status))) return setError(preparation);
      const invalid = lines.find(line=>hasOutput(edits[line.id].status) && !(Number(edits[line.id].kg)>0));
      if (invalid) return setError('Enter actual dyed KG for order ' + nameOf(invalid) + '.');
      payload.lines = lines.map(line=>{
        const row=edits[line.id];
        return {id:line.id,status:row.status,kg:row.status==='Not done'?'':row.kg,
          reason:row.status==='Done'||row.status==='Part done'?'':row.reason,
          qty:row.status==='Done'?row.qty:'',measurementRef:row.status==='Done'?row.measurementRef:''};
      });
    } else if (!clear && status==='Not done') {
      if (word==='OTHER REASON' && !draft.reason) return setError('Select a reason.');
      payload.reason=word==='OTHER REASON'?draft.reason:FACTORY.find(([key])=>key===word)[1].reason;
      if (HELD.has(word)) payload.releaseOn=draft.releaseOn;
    } else if (!clear) {
      if (preparation) return setError(preparation);
      const typed = shares.filter(share=>String(draft.weights[share.id] ?? '').trim()!=='').length, byOrder = sharedPart && typed>0;
      if (byOrder && typed<shares.length) return setError('Enter the KG of every order (0 for an order that was not dyed), or leave all of them blank.');
      payload.kgDone=byOrder?sharedKg:draft.kg;
      if (!(Number(payload.kgDone)>0)) return setError('Enter the actual dyed KG.');
      if (byOrder) payload.allocationKg=draft.weights;
      if (status==='Done') {
        payload.allocationOrderQty=draft.quantities;
        payload.measurementRef=draft.measurementRef;
      }
      payload.clearReference=!!original.unverifiedLot && !draft.lots.trim();
    }
    if (positive && !clear && !draft.dyedOn) return setError('Enter the actual dyeing date.');
    saving.current=true;
    setBusy(true);
    setError('');
    try {
      const result=await request(byLine?'/api/closing/lines':'/api/closing/entry',payload);
      if (!result.ok) {
        setError(result.error || 'Could not save. Try again.');
        if (result.status===409) await refresh();
        return;
      }
      notify(result.planError?'Closing saved. The plan was not changed: '+result.planError:result.autoSent||result.applied?'Closing saved and sent to Planning.':[result.message,...(result.warnings||[])].filter(Boolean).join(' ') || (clear?'Unsent closing cleared.':result.unchanged?'Closing already saved.':'Closing saved.'),'ok');
      await refresh();
      onClose();
    } catch {
      setError('Could not verify the save. Check the saved closing before trying again.');
    } finally {
      saving.current=false;
      setBusy(false);
    }
  }

  return <Dialog open title={byLine?'Order lines':clear?'Clear unsent closing':'Record batch closing'}
    description={original.mc+' · Batch '+original.batch+' · '+original.ref}
    onOpenChange={open=>!open&&close()} closeDisabled={busy} dismissOnOutside={false} className={byLine?'max-w-3xl':undefined}
    footer={<>
      <Button variant="outline" disabled={busy} onClick={close}>{canEdit?'Cancel':'Close'}</Button>
      {canEdit && <Button type="submit" form={id} variant={clear?'danger':'primary'} disabled={changed || (!byLine&&!clear&&!status)} loading={busy}>
        {busy?'Saving…':clear?'Clear entry':byLine?'Save order lines':'Save closing'}
      </Button>}
    </>}>
    <form id={id} onSubmit={submit}>
      <fieldset disabled={busy||!canEdit||changed} className="grid min-w-0 gap-4">
        {clear && <p className="text-sm">Clear the saved {labelOf(entry.status)} status for this batch?</p>}
        {!byLine && !clear && <>
          <Field label="Status" required hint={CHOICES.find(([key])=>key===word)?.[2]}>
            <Select value={word} onChange={e=>{setWord(e.target.value);setError('');}}>
              <option value="">Select a status</option><StatusOptions blocked={!!preparation}/>
            </Select>
          </Field>
          {HELD.has(word) && <Field label="Release Date (optional)" hint={draft.releaseOn ? 'Released automatically on this date.' : 'Without a date it waits until it is released.'}>
            <Input type="date" min={firstReleaseDate()} value={draft.releaseOn} onChange={e=>change('releaseOn',e.target.value)}/>
          </Field>}
          {word==='OTHER REASON' && <Reason reasons={reasons} current={draft.reason} onChange={next=>change('reason',next)}/>}
          {hasOutput(status) && <>
            <Field label="Actual dyed KG" hint={value(original.kg)+' KG planned'+(difference?' · '+(difference>0?'+':'−')+value(Math.abs(difference))+' KG':'')+(original.erpLot?.closedKg>0?' · '+value(original.erpLot.closedKg)+' KG closed in the ERP':'')} required>
              <Input type="number" min="0" step="any" value={sharedPart&&sharedKg>0?sharedKg:draft.kg} readOnly={sharedPart&&sharedKg>0} onChange={e=>change('kg',e.target.value)}/>
            </Field>
            {status==='Done' && difference<0 && <p className="text-xs text-muted-foreground">The batch is complete. If fabric is still undyed, select PART DONE.</p>}
            {sharedPart&&<details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">KG of each order (optional)</summary><div className="mt-3 grid gap-3">
              <p className="text-xs text-muted-foreground">Left blank, the dyed KG and the balance follow the planned share of each order.</p>
              {shares.map(share=><Field key={share.id} label={'Actual KG · Order '+(share.orderId || share.order || share.id)} hint={value(share.kg)+' KG planned'}>
                <Input type="number" step="any" min="0" max={share.kg} value={draft.weights[share.id] ?? ''}
                  onChange={e=>change('weights',{...draft.weights,[share.id]:e.target.value})}/>
              </Field>)}
            </div></details>}
            {status==='Done' && shares.length>0 && <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Measured quantity of each order (optional)</summary><div className="mt-3 grid gap-3">
              <p className="text-xs text-muted-foreground">Leave blank what was not measured. Finishing records the metres.</p>
              {shares.map(share=><Field key={share.id} label={'Order '+(share.orderId||share.order||share.id)+' · '+(share.uom||'quantity')}>
                <Input type="number" min="0" step="any" value={draft.quantities[share.id] ?? ''}
                  onChange={e=>change('quantities',{...draft.quantities,[share.id]:e.target.value})}/>
              </Field>)}
              <Field label="Measurement reference"><Input maxLength={500} value={draft.measurementRef} onChange={e=>change('measurementRef',e.target.value)}/></Field>
            </div></details>}
          </>}
        </>}
        {byLine && <div className="grid gap-3">{lines.map(line=>{
          const row=edits[line.id];
          const measured=row.status==='Done';
          return <section key={line.id} className="grid gap-3 rounded-lg border border-border p-3">
            <div>
              <h3 className="text-sm font-semibold break-words">Order {nameOf(line)}</h3>
              <p className="text-sm break-words">{[line.cust,line.colour].filter(Boolean).join(' · ')}</p>
              <p className="text-xs break-words text-muted-foreground">{CARD_FACTS.map(([label,key])=>label+': '+factText(line[key==='uom'?'orderUom':key])).join(' · ')}</p>
              <p className="text-xs text-muted-foreground">{line.planQty!=null?value(line.planQty)+' '+line.uom+' · ':''}{value(line.planKg)} KG planned</p>
            </div>
            {canEdit ? <div className="grid gap-3 sm:grid-cols-2">
              <Field label={'Status · Order '+nameOf(line)}><Select value={row.status} onChange={e=>edit(line.id,'status',e.target.value)}>
                <option value="">Select a status</option>
                {lineStatuses.map(([key,label])=><option key={key} value={key} disabled={!!preparation&&hasOutput(key)}>{label}</option>)}
              </Select></Field>
              {row.status && row.status!=='Not done' && <Field label="Actual dyed KG"><Input type="number" min="0" step="any" value={row.kg}
                onChange={e=>edit(line.id,'kg',e.target.value)}/></Field>}
              {row.status==='Not done' && <Reason reasons={reasons} current={row.reason} onChange={next=>edit(line.id,'reason',next)}/>}
              {['Hold','Closed'].includes(row.status) && <Field label="Remarks (optional)"><Input value={row.reason} onChange={e=>edit(line.id,'reason',e.target.value)}/></Field>}
              {measured && <>
                <Field label={'Measured quantity (optional) · '+(line.uom||'order unit')}><Input type="number" min="0" step="any" value={row.qty} onChange={e=>edit(line.id,'qty',e.target.value)}/></Field>
                <Field label="Measurement reference (optional)"><Input maxLength={500} value={row.measurementRef} onChange={e=>edit(line.id,'measurementRef',e.target.value)}/></Field>
              </>}
            </div>:<p className="text-sm">{row.status ? [labelOf(row.status),row.kg!==''?value(row.kg)+' KG':'',row.reason].filter(Boolean).join(' · ') : entry.status?'Recorded at batch level':'Open'}</p>}
          </section>;
        })}</div>}
        {canEdit && positive && !clear && <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Actual dyeing date" required hint={entry.dyed_on?undefined:original.batchEnd?'From the recorded batch end':original.erpLot?.closedOn?'ERP closing date. Correct it if the lot was dyed on another day.':undefined}><Input type="date" max={today} value={draft.dyedOn} onChange={e=>change('dyedOn',e.target.value)}/></Field>
            <Field label="Manual Lot No. (optional)" hint={!draft.lots.trim()?"Shown as N/A until it is known.":draft.lots===original.unverifiedLot?"Unverified: "+original.unverifiedWhy:undefined}><Input value={draft.lots} onChange={e=>change('lots',e.target.value)}/></Field>
          </div>
          <ActualDetails draft={draft} change={change} machines={machines} lot={original}/>
        </>}
        {canEdit && !clear && (byLine||status) && <Field label={word==='HOLD'?'Remarks of the hold (optional)':'Batch remarks (optional)'}><Textarea rows={2} value={draft.remarks} onChange={e=>change('remarks',e.target.value)}/></Field>}
      </fieldset>
      {(changed||error) && <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger">
        {changed?'This batch changed. Close and reopen it to see the latest saved details.':error}
      </p>}
    </form>
  </Dialog>;
}

export default function ClosingBatch({ lot, day, canEdit, canHold, formatDate, ...editor }) {
  const [mode,setMode] = useState(null);
  const entry=lot.entry;
  const editable=canEdit && !lot.correctionLocked;
  const manualLot=lot.unverifiedLot?lot.unverifiedLot+' (unverified)':entry?.lots||lot.openLots;
  const preparation=lot.greige==='SHORT'?'Resolve the greige shortage in Lot Making.':
    !lot.excelLot && lot.lab==='NOTOK'?'The Lab Dip is NOT OK. Record the approved recheck first.':'';
  const lines=lot.lines || [];
  const clearable=editable && entry?.status && !lot.sent && !(entry.reason==='Greige not ready' && entry.remarks==='Greige short at lot making');
  return <article className="card pad closing-batch">
    <header className="row wrap closing-batch-head">
      <div className="closing-batch-title"><span className="closing-batch-label">Manual Lot No.</span>
        <h3 title={manualLot||undefined}>{manualLot?compactIds(manualLot,4):hasOutput(entry?.status)?'N/A':'Not recorded'}</h3>
        <span className="small">{lot.mc} · Batch {lot.batch}</span>{' '}
        <button type="button" className="closing-batch-ref" title="Batch details" aria-label={'Batch details '+lot.ref} onClick={()=>setMode('details')}>{lot.ref}</button>
      </div>
      <span className={'badge '+(entry?.status==='Done'?'good':entry?'warn':'')}>{entry?.status?wordOf(entry)==='OTHER REASON'?'NOT DONE':wordOf(entry):'Open'}</span>
    </header>
    <div className="closing-batch-facts">
      <strong>{lot.colour}</strong>
      <span>{lot.fabric}</span>
      <span className="small muted">{lot.cust}</span>
      <dl className="closing-batch-order">
        {[['Job Card No.',(lot.jobCards||[]).join(', ')],['Order ID',lot.ids]].map(([label,text])=><div key={label} title={text||undefined}><dt>{label}</dt><dd className={text?'':'muted'}>{text?compactIds(text):'Not available'}</dd></div>)}
        {CARD_FACTS.map(([label,key])=><div key={key}><dt>{label}</dt><dd className={lot.facts?.[key]?'':'muted'}>{factText(lot.facts?.[key])}</dd></div>)}</dl>
      <div className="row wrap small"><strong>{value(lot.kg)} KG planned</strong>{lot.loadedMachine&&lot.loadedMachine!==lot.mc&&<span>Loaded in {lot.loadedMachine}</span>}{entry?.kg_done!=null&&<span>{value(entry.kg_done)} KG dyed</span>}
        {lot.kgBal>0&&entry?.status!=='Done'&&<span>{value(lot.kgBal)} KG remaining</span>}</div>
      {!entry?.status&&erpNote(lot.erpLot)&&<p className="small muted">{erpNote(lot.erpLot)}</p>}
      {entry?.reason&&wordOf(entry)==='OTHER REASON'&&<p className="small">{entry.reason}</p>}
      {HELD.has(wordOf(entry))&&<a className="small" href={plannerHref('/holds')}>Plan Hold list</a>}
      {entry?.release_on>0&&<p className="small">Release Date {formatDate(entry.release_on)}</p>}
      {lot.planningHold && <p className="small warn">On hold · {lot.planningHold}</p>}
      {entry?.remarks&&<p className="small muted">{entry.remarks}</p>}
      {lot.correctionLocked&&<p className="small muted">{lot.carryForward?.to_day?
        <a href={plannerHref('/closings/'+lot.carryForward.to_day)}>Open carried batch</a>:'Finishing has started. Review its record before correcting dyeing.'}</p>}
      {editable&&preparation&&<p className="small muted">{preparation}</p>}
    </div>
    <footer className="col gap8">
      {editable&&<div className="closing-batch-statuses" aria-label="Batch actions">
        {batchStatuses.map(([key,label])=><button type="button" className="btn outline sm" key={key} disabled={!!preparation&&hasOutput(key)}
          onClick={()=>setMode(key.toUpperCase())}>{label}</button>)}
      </div>}
      <div className="row wrap gap4">
        {canHold && (lot.planningHold || (!lot.correctionLocked && entry?.status!=='Done')) &&
          <LotHold issuedDay={day} lot={lot} action={lot.planningHold?'release':'hold'} request={editor.request}
            refresh={editor.refresh}/>}
        {editable&&entry?.status&&<button type="button" className="btn ghost sm" onClick={()=>setMode(wordOf(entry))}>Edit</button>}
        {lines.length>0&&<button type="button" className="btn ghost sm" onClick={()=>setMode('lines')}>Order Lines ({lines.length})</button>}
        {clearable&&<button type="button" className="btn ghost sm" onClick={()=>setMode('clear')}>Clear unsent entry</button>}
      </div>
    </footer>
    {mode==='details' && <BatchDetails lot={lot} formatDate={formatDate} onClose={()=>setMode(null)}/>}
    {mode&&mode!=='details'&&<ClosingForm {...editor} mode={mode} lot={lot} day={day} preparation={preparation} formatDate={formatDate}
      canEdit={editable} onClose={()=>setMode(null)}/>}
  </article>;
}

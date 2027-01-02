import { Field, Input, Textarea } from '@/components/ui/field';
import { firstReleaseDate } from '@/components/planning/hold-dialog';
import { todayISO } from '../utils/plant-date.js';
import { canWait, closingEffect, isDyed, needsRemark } from '@/constants/closing-status';
import { ClosingStatusSelect } from './closing-status.jsx';
import { blockedOutput } from './lot-defaults.js';

export function DyeDetails({lot, draft, change}) {
  return <>
    <Field label="Dyeing date" required hint={draft.dyedOn && draft.dyedOn === lot.batchEnd?.slice(0,10) ? 'Recorded batch end' : undefined}>
      <Input type="date" max={todayISO()} value={draft.dyedOn} onChange={e=>change('dyedOn', e.target.value)}/>
    </Field>
    <Field label="Manual Lot No. (optional)" hint={draft.lots && draft.lots === lot.unverifiedLot ? lot.unverifiedWhy || 'Unverified reference' : undefined}>
      <Input value={draft.lots} onChange={e=>change('lots',e.target.value)}/>
    </Field>
  </>;
}

export function ClosingFields({lot, draft, change, sharedKg, bulk = false}) {
  const {status, kg} = draft;
  const plan = lot.kg ?? lot.quantity?.planned;
  const suggested = lot.reportedKg || plan;
  const cards = [...new Set([...(lot.jobCards || []), lot.manualCard].filter(Boolean))];
  const facts = lot.facts || lot;
  const info = [lot.cust || lot.customer, cards.length && 'Job Card ' + cards.join(', '), lot.ids && 'Order ' + lot.ids, (lot.poNumber || facts.refPo) && 'PO ' + (lot.poNumber || facts.refPo), facts.gsm && facts.gsm + ' GSM', facts.uom].filter(Boolean);
  return <>
    {info.length > 0 && <p className="col-span-full break-words text-sm text-muted-foreground">{info.join(' · ')}</p>}
    <Field label="Closing Status" required={!bulk} hint={blockedOutput(lot) ? 'Resolve the greige shortage or failed lab dip before recording output.' : closingEffect(status)}>
      <ClosingStatusSelect value={status} noOutput={blockedOutput(lot)} onChange={v=>change('status',v)}/>
    </Field>
    {isDyed(status) && <>
      <Field label="Actual dyed KG" required hint={[plan > 0 && plan+' KG planned', lot.reportedKg > 0 && lot.reportedKg+' KG reported', lot.erpLot?.closedKg > 0 && lot.erpLot.closedKg+' KG closed in ERP'].filter(Boolean).join(' · ')}>
        <Input type="number" inputMode="decimal" min="0" step="any" value={sharedKg || kg} readOnly={!!sharedKg} onChange={e=>change('kg',e.target.value)}/>
        {!sharedKg && !kg && suggested > 0 && <button type="button" className="min-h-10 text-left text-sm font-medium text-primary" onClick={()=>change('kg', suggested)}>Use {lot.reportedKg ? 'reported' : 'planned'} {suggested} KG as actual</button>}
      </Field>
      <DyeDetails lot={lot} draft={draft} change={change}/>
    </>}
    {canWait(status) && <Field label="Release date (optional)"><Input type="date" min={firstReleaseDate()} value={draft.releaseOn} onChange={e=>change('releaseOn',e.target.value)}/></Field>}
    {status && (!bulk || needsRemark(status)) && <Field className="col-span-full" label={needsRemark(status) ? 'Remarks' : 'Remarks (optional)'} required={needsRemark(status)}>
      <Textarea rows={2} value={draft.remarks} onChange={e=>change('remarks',e.target.value)}/>
    </Field>}
  </>;
}

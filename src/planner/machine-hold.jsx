import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';

export function MachineHold({ batch, plan, release=false, issuedDay, request, refresh, notify }) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const label=(release?'Release':'Hold')+(issuedDay?' lot':'');
  const identity=batch.ref || batch.orders?.join(', ') || batch.ids;
  const save=async event=>{
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const action=release?'release':'hold';
      const reason=note.trim() || (release?'Released in Machine Plan':'Held in Machine Plan');
      const result=issuedDay
        ? await request('/api/holds/'+action,{ids:['LOT:'+issuedDay+':'+batch.ref],why:reason})
        : await request('/api/plan/slots',{action,key:batch.slotKey || batch.key,note:reason,
            planId:plan.planId,draft:!!plan.draftOnly,revision:plan.revision});
      if (!result.ok) throw new Error(result.error || 'Refresh the machine schedule.');
      setOpen(false);
      setNote('');
      notify(result.planError);
      await refresh();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  };
  return <>
    <button type="button" className="btn sm outline noprint" aria-label={label+' batch '+identity}
      disabled={busy} onClick={()=>{setError('');setOpen(true);}}>{label}</button>
    {open && <Dialog open title={(issuedDay?label:label+' batch')+' '+identity} closeDisabled={busy}
      onOpenChange={value=>!busy && setOpen(value)}>
      <form onSubmit={save} className="grid gap-3">
        <p>{[batch.mc,batch.ids || batch.orders?.join(', '),batch.fabric,batch.kg && batch.kg+' KG'].filter(Boolean).join(' · ')}</p>
        <p className="text-sm">{release?'The planner will check this batch again using current stock and factory rules.':
          'This batch will stay out of automatic planning until you release it.'}
          {issuedDay?' Issued records and stock reservations stay in place.':''}</p>
        {!release && <Field label="Reason (optional)"><Input maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></Field>}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={()=>setOpen(false)}>Cancel</Button>
          <Button type="submit" loading={busy}>{issuedDay?label:label+' batch'}</Button>
        </div>
      </form>
    </Dialog>}
  </>;
}

export function HeldBatches({plan,...actions}) {
  if (!plan?.machineHolds?.length) return null;
  return <section className="card pad mb12 col gap8 noprint" aria-label="Held batches">
    <h3>Held batches ({plan.machineHolds.length})</h3>
    {plan.machineHolds.map(batch=><div key={batch.key} className="row wrap gap8">
      <div className="grow"><strong>{batch.ref || 'Batch'}</strong> · {batch.orders?.join(', ')} {batch.kg && '· '+batch.kg+' KG'}
        <div className="small muted">{batch.note}</div></div>
      <MachineHold {...actions} batch={batch} plan={plan} release/>
    </div>)}
  </section>;
}

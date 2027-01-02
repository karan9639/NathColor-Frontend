import {useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/field';
import {ContextLink} from '@/components/ui/workspace-navigation';
import {plannerRequest} from '@/services/http/http-errors';
import {refreshNow} from '@/services/live-connection';
import {toast} from 'sonner';

export function LotCorrections({lot,href,onSaved}){
  const [selected,select]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pending=useRef(false);
  if(!lot.changes?.length)return null;
  function choose(id){select(id);setReason('');setError('');}
  async function undo(event,item){
    event.preventDefault();
    if(pending.current||!reason.trim())return;
    pending.current=true;setBusy(true);setError('');
    try{
      const r=await plannerRequest('/api/lot/reverse',{method:'POST',headers:{'x-jki':'1','content-type':'application/json'},
        body:JSON.stringify({day:lot.day,ref:lot.ref,act:item.act,id:item.id,reason:reason.trim()})});
      if(!r.ok){setError(r.error||'Could not reverse this change. Refresh the lot.');return;}
      choose('');toast.success(r.message);refreshNow();onSaved?.();
    }catch{setError('Could not verify the result. Reload this lot before trying again.');}
    finally{pending.current=false;setBusy(false);}
  }
  return <details className="rounded-lg border border-border px-3 py-2 text-sm">
    <summary className="cursor-pointer font-medium">Updates and corrections</summary>
    {lot.changes.map(item=><section className="mt-3 space-y-2 border-t border-border pt-3" key={item.id}>
      <div className="flex flex-wrap items-center gap-2">
        <strong className="grow">{item.title}</strong>
        {item.act!=='numbers'&&<ContextLink className="text-primary" to={href(item.act==='receipt'?'finishing':item.act,lot)}>Review or update</ContextLink>}
        {!item.blocked&&selected!==item.id&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>choose(item.id)}>Undo</Button>}
      </div>
      <p className="break-words">{item.from} → {item.to}</p>
      <p className="text-xs text-muted-foreground">{item.by} · {new Date(item.at).toLocaleString()}</p>
      {item.blocked?<p>{item.blocked}</p>:selected===item.id&&<form onSubmit={event=>undo(event,item)} className="space-y-2">
        <label>Reason for restoring {item.from}<Input required maxLength={500} value={reason} disabled={busy} onChange={event=>setReason(event.target.value)}/></label>
        <Button type="submit" size="sm" disabled={!reason.trim()} loading={busy}>Restore previous value</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={()=>choose('')}>Cancel</Button>
        {error&&<p role="alert" className="text-danger">{error}</p>}
      </form>}
    </section>)}
  </details>;
}

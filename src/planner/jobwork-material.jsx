import {useEffect, useRef, useState} from 'react';
import {nowLocalDateTime} from '../utils/plant-date.js';

const path='/api/nath/jobwork-material';
const movements={
  receive:'Receive greige',transfer:'Send transfer',receiveTransfer:'Receive transfer',
  issue:'Issue to production',process:'Record finished material',loss:'Record loss',
  reprocess:'Return to production',returnGreige:'Return greige to party',returnFinished:'Return finished fabric to party',
};
const dyeActions=['process','loss','reprocess'];
const dateLabel=day=>new Date((day-25569)*86400000).toISOString().slice(0,10);

export function JobworkMaterial({item,request,onClose,onSaved}){
  const dialog=useRef(null), lock=useRef(false);
  const [data,setData]=useState(null), [notice,notify]=useState(''), [error,fail]=useState('');
  const [action,choose]=useState(''), [saving,setSaving]=useState(false);
  const load=async()=>{
    fail('');
    const value=await request(path+'?id='+encodeURIComponent(item.id));
    if(!value.ok){fail(value.error);return;}
    setData(value);
    choose(current=>current||(value.store?'receive':value.dye?'process':''));
  };
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    load();
    return ()=>el.close();
  },[]);
  const transfer=action==='transfer'||action==='receiveTransfer';
  const production=action==='issue'||dyeActions.includes(action);
  const save=async e=>{
    e.preventDefault();
    if(lock.current)return;
    const form=e.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    const batch=data.batches.find(b=>b.day+'|'+b.ref===fields.batch);
    delete fields.batch;
    lock.current=true;
    setSaving(true);
    fail('');notify('');
    try{
      const result=await request(path,{...fields,...batch,action,id:item.id,owner:item.party,
        kg:Number(fields.kg),at:fields.at+':00+05:30',confirmed:true});
      if(!result.ok){fail(result.error);return;}
      notify((result.unchanged?'Already recorded.':'Movement saved.')+
        (result.planError?' Plan needs attention. '+result.planError:result.replanned?' Plan refreshed.':''));
      form.reset();
      await load();
      onSaved();
    }finally{lock.current=false;setSaving(false);}
  };
  const input=(label,name,props={})=><label className="col gap4">{label}
    <input required className="input" name={name} maxLength={120} {...props}/></label>;
  return <dialog ref={dialog} aria-labelledby="jw-title" className="card" style={{width:'min(740px,94vw)',maxHeight:'90dvh',overflow:'auto',margin:'auto',padding:0,color:'inherit'}}
    onCancel={e=>{e.preventDefault();if(!lock.current)onClose();}}>
    <div className="hd row wrap"><h3 className="grow" id="jw-title">Customer material · {item.id}</h3>
      <button className="btn outline small" disabled={saving} onClick={onClose}>Close</button></div>
    <div className="bd col gap12">
      <strong>{item.party} · {item.fabric} · {item.colour}</strong>
      {notice&&<div role="status">{notice}</div>}
      {error&&<div role="alert">{error} <button className="btn outline small" disabled={saving} onClick={load}>Refresh balances</button></div>}
      {!data&&!error&&<div role="status">Loading material history…</div>}
      {data&&<>
        {!data.lots.length&&<div>No measured customer receipts recorded.</div>}
        {data.lots.map(lot=><div key={lot.lot} className="card bd">
          <strong>Lot {lot.lot} · {lot.state.store} KG in store</strong>
          <div>{Object.entries(lot.locations).map(([name,kg])=>name+' '+kg+' KG').join(' · ')}</div>
          <div className="small">In transit {lot.state.transit} · Issued {lot.state.issued} · Finished {lot.state.finished} · Loss {lot.state.loss} · Returned {lot.state.returned} KG</div>
        </div>)}
        {action&&<form onSubmit={save} className="col gap12">
          <label className="col gap4">Movement
            <select className="input" disabled={saving} value={action} onChange={e=>{choose(e.target.value);notify('');fail('');}}>
              {Object.entries(movements).filter(([k])=>dyeActions.includes(k)?data.dye:data.store)
                .map(([k,label])=><option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <div key={action} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,205px),1fr))',gap:12}}>
            {input('Physical lot','lot',{defaultValue:item.lot,readOnly:!!item.lot})}
            {input('Measured KG','kg',{type:'number',step:'0.0001',min:'0.0001'})}
            {input('Movement time (IST)','at',{type:'datetime-local',defaultValue:nowLocalDateTime()})}
            {input('Movement document','document')}
            {(transfer||action==='issue'||action==='returnGreige')&&input('From store','from')}
            {(transfer||action==='receive')&&input('To store','to')}
            {transfer&&input('Transfer document','transferRef')}
            {['reprocess','returnFinished'].includes(action)&&input('Original process document','parentDocument')}
            {production&&<label className="col gap4">Issued batch
              <select className="input" required name="batch" defaultValue="">
                <option value="">{data.batches.length?'Choose batch':'No issued batch'}</option>
                {data.batches.map(({day,ref})=><option key={day+'|'+ref} value={day+'|'+ref}>{dateLabel(day)} · {ref}</option>)}
              </select></label>}
            {input('Measurement evidence','evidence',{minLength:8,maxLength:500})}
          </div>
          <button type="submit" className="btn primary" disabled={saving||production&&!data.batches.length}>{saving?'Saving…':'Confirm measured movement'}</button>
        </form>}
        {!!data.events.length&&<div className="col gap8"><strong>Movement history</strong>
          {[...data.events].reverse().map(({id,document,actor,payload:p})=><div key={id} style={{overflowWrap:'anywhere'}}>
            {document} · {movements[p.action]} · {p.kg} KG · Lot {p.lot} {p.ref}
            <div className="small muted">{nowLocalDateTime(new Date(p.at)).replace('T',' ')} IST · {actor} · {[p.from,p.to].filter(Boolean).join(' → ')} {p.transferRef||p.parentDocument} · {p.evidence}</div>
          </div>)}
        </div>}
      </>}
    </div>
  </dialog>;
}

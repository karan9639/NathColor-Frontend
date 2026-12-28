import { ProductionResults } from "./production-results.jsx";
import { useRef, useState, useEffect } from 'react';
import { todayISO } from '../utils/plant-date.js';

const number = value => value == null || value === '' ? '' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 4 });
const signed = value => value == null ? '' : (value > 0 ? '+' : '') + number(value);
const round1 = value => Math.round(value * 10) / 10;

function Receipt({ lot, remarks, formatDate, request, notify, reload, onByOrder, onClose, Modal, Button }) {
  const [receivedOn, setReceivedOn] = useState(lot.finishedOn ? formatDate(lot.finishedOn, 'iso') : todayISO());
  const [recd, setRecd] = useState(lot.recd == null ? '' : String(lot.recd));
  const [remark, setRemark] = useState(lot.remark || '');
  const [orders, setOrders] = useState(() => Object.fromEntries((lot.lines || []).map(line => [line.id, line.finMtr ?? ''])));
  const [note, setNote] = useState(lot.finNote || '');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const saving = useRef(false);
  const planned = lot.plannedMtr > 0 ? lot.plannedMtr : 0;
  const diff = planned && recd !== '' ? Math.round((Number(recd) - planned) * 10000) / 10000 : null;
  const metreLines = (lot.lines || []).filter(line => line.plannedMtr > 0);
  const rejected = remark === 'SHADE NOT OK-REDYE';
  const split = metreLines.length > 1 && (remark === 'SHORT QUANTITY' || rejected && Number(recd) > 0 && Number(recd) < planned);
  const changed = split && metreLines.some(line => String(orders[line.id] ?? '') !== String(line.finMtr ?? '')) || recd !== (lot.recd == null ? '' : String(lot.recd)) || remark !== (lot.remark || '') || note !== (lot.finNote || '');
  const label = name => `${name} of lot ${lot.manualLot || lot.ref}`;
  async function save() {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError('');
    try {
      const result = await request('/api/finishing/report', { day: lot.day, ref: lot.ref, rev: lot.rev, recd, remark, note, receivedOn,
        orders: split ? metreLines.map(line => ({ id: line.id, mtr: orders[line.id] ?? '' })) : [] });
      if (!result.ok) return setError(result.error || 'Could not save.');
      const done = result.remark === 'CLOSED' ? 'Lot finished.' : result.remark === 'SHORT QUANTITY'
        ? result.redyes?.length ? 'Lot finished. The short metres are in the next plan.' : 'Lot finished. Nothing more is planned.'
        : result.remark ? 'The lot is first in the next plan for re-dye.' : 'Received metres saved.';
      notify([done, ...(result.covered || []), result.customerShort ? `${number(result.customerShort)} m short on customer fabric: not planned from our stock.` : '', result.planError ? 'The plan was not changed: ' + result.planError : ''].filter(Boolean).join(' '), result.planError ? 'warn' : 'ok');
      onClose();
      await reload();
    } catch { setError('Could not check the save. Refresh before trying again.'); }
    finally { saving.current = false; setBusy(false); }
  }
  const byOrder = !lot.remark && lot.recd == null && lot.lines?.length > 0 && (lot.lines.length > 1 || !planned);
  return <Modal title={'Finished · ' + (lot.manualLot || lot.ref)} onClose={() => !saving.current && onClose()}
    footer={<>
      <Button disabled={busy} onClick={onClose}>Cancel</Button>
      <Button kind="primary" icon="check" disabled={busy || !changed} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
    </>}>
    <div className="col gap12 finish-receipt">
      <div><b>{lot.colour} · {lot.fabric}</b><div className="small muted">{lot.cust} · {lot.ids} · {number(lot.kg)} kg dyed</div></div>
      <div className="row wrap gap12">
        <label className="field grow">Received on<input className="input" type="date" min={formatDate(lot.dyedOn,'iso')} max={todayISO()} value={receivedOn} disabled={busy} onChange={e=>setReceivedOn(e.target.value)}/></label>
        <label className="field grow">Received metres{!planned && " (optional)"}<input className="input" type="number" min="0" step="any" inputMode="decimal" aria-label={label('Received metres')} value={recd} disabled={busy}
          onChange={event => { setError(''); setRecd(event.target.value); }}/></label>
      </div>
      {planned > 0 && <div>Planned {number(planned)} m{diff != null && <> · Short / extra <output className={diff < 0 ? 'badge crit' : 'badge good'}>{signed(diff)} m</output></>}</div>}
      <label className="field">Remarks<select className="input" aria-label={label('Remarks')} value={remark} disabled={busy} onChange={event => { setError(''); setRemark(event.target.value); }}>
        <option value="">{lot.remark ? 'Reopen (pending)' : 'Receipt only'}</option>
        {remarks.filter(word => planned || word !== 'SHORT QUANTITY').map(word => <option key={word}>{word}</option>)}
      </select></label>
      {rejected && planned > 0 && <span className="small">Enter the rejected metres for a partial rejection. A full or blank receipt rejects the entire lot.</span>}
      {split && metreLines.map(line => <label key={line.id} className="field small">Order {line.oid || line.order} · {rejected ? 'rejected' : 'received'} of {number(line.plannedMtr)} m
        <input className="input" type="number" min="0" step="any" inputMode="decimal" value={orders[line.id] ?? ''} disabled={busy}
          onChange={event => { const value = event.target.value; setError(''); setOrders(old => ({ ...old, [line.id]: value })); }}/></label>)}
      <label className="field">Note (optional)<input className="input" value={note} maxLength={500} disabled={busy} onChange={event => setNote(event.target.value)}/></label>
      {byOrder && <Button size="sm" disabled={busy || changed} onClick={() => { onClose(); onByOrder(lot); }}>By order</Button>}
      {error && <div role="alert" className="badge crit" style={{whiteSpace:'normal'}}>{error}</div>}
    </div>
  </Modal>;
}

const lotKey = lot => lot.day + '|' + lot.ref;
const kg = rows => number(round1(rows.reduce((sum, lot) => sum + lot.kg, 0)));
function EarlierReceipt({hit,request,action}) {
  const [result,setResult]=useState(null);
  useEffect(()=>{
    let active=true;
    request('/api/finishing?'+new URLSearchParams({day:hit.day,ref:hit.ref}))
      .then(value=>{if(active)setResult(value);})
      .catch(error=>{if(active)setResult({error:error.message});});
    return ()=>{active=false;};
  },[hit.day,hit.ref,request]);
  if (!result) return <span role="status">Checking the closing…</span>;
  if (result.error) return <span role="alert">{result.error}</span>;
  return result.lot ? action(result.lot) : <span>{result.reason}</span>;
}

export default function FinishingReport(props) {
  const { data, canEdit, find, onFind, tab, onTab, onByOrder, onTakeBack, formatDate, today, Shade, Tabs, Table, Button, Excel } = props;
  const term = find.trim().toUpperCase(), done = tab === 'done';
  const [limit, setLimit] = useState(100), [editing, setEditing] = useState(null);
  const rows = done ? data.done : data.ready;
  const visible = rows.slice(0, limit);
  const [explicitTab,setExplicitTab]=useState(false);
  const late = data.ready.filter(lot => lot.late).length;
  const finished = data.done.filter(lot => lot.finishedOn === today && lot.remark !== 'SHADE NOT OK-REDYE');
  const short = data.done.filter(lot => (!lot.remark || lot.remark === 'SHORT QUANTITY') && lot.plannedMtr > 0 && lot.recd != null && lot.recd < lot.plannedMtr * (1 - data.shortTol));
  const empty = term ? 'No matching lots.' : done ? 'Nothing finished in the last 14 days.' : 'No lots waiting for finishing.';
  const action = lot => {
    if (!canEdit) return null;
    if (lot.byLine) return <Button size="sm" onClick={() => onByOrder(lot)}>By order</Button>;
    if (lot.finishedOn && !lot.remark) return <Button size="sm" onClick={() => onTakeBack(lot)}>Take back</Button>;
    return <Button kind={lot.finishedOn ? '' : 'primary'} size="sm" icon={lot.finishedOn ? undefined : 'check'} onClick={() => setEditing(lot)}>{lot.finishedOn ? 'Edit' : 'Finished'}</Button>;
  };
  const date = day => formatDate(day, 'dd-mmm');
  const target = lot => <span className={lot.late ? 'badge crit' : ''}>{date(lot.target)}</span>;
  const lotNo = lot => <><b>{lot.manualLot || '–'}</b><div className="small muted">{lot.ref}</div></>;
  const colour = lot => <div className="row wrap gap4"><Shade name={lot.shade} seq={lot.seq}/><span>{lot.colour}</span></div>;
  const weight = lot => <>{number(lot.kg)} {lot.status === 'Part done' && <span className="badge warn">Part</span>}</>;
  const planned = lot => lot.plannedMtr > 0 ? number(lot.plannedMtr) : '–';
  const diff = lot => <span className={lot.shortExtra < 0 ? 'badge crit' : ''}>{signed(lot.shortExtra)}</span>;
  const common = [
    {h:'Lot no.',r:lotNo}, {h:done?'Colour':'Colour / customer',r:lot=><>{colour(lot)}{!done && <div className="small muted">{lot.cust}</div>}</>},
    {h:'Fabric',cls:'wrap',r:lot=>lot.fabric}, {h:'Kg',n:true,r:weight},
    {h:'Planned m',n:true,r:lot=><>{planned(lot)}{!done && lot.recd != null && <div className="small muted">{number(lot.recd)} received</div>}</>},
  ];
  const columns = done ? [
    {h:'Finished',r:lot=><>{date(lot.finishedOn)}<div className="small muted">Dyed {date(lot.dyedOn)}</div></>}, ...common,
    {h:'Got m',n:true,r:lot=>number(lot.recd)}, {h:'Diff',n:true,r:diff},
    {h:'Note',r:lot=><span className="small">{[lot.remark,lot.finNote].filter(Boolean).join(' · ')}</span>},
    {h:'By',r:lot=><span className="small muted">{lot.fBy}</span>}, {h:'',r:action}
  ] : [
    {h:'',cls:'finish-action',r:action}, ...common,
    {h:'Dyed on',cls:'nowrap',r:lot=><>{date(lot.dyedOn)}<div className="small muted">{lot.waiting} days</div></>}, {h:'Target',r:target}
  ];
  return <section className="finishing" aria-label="Finishing">
    <div className="grid g4 tiles mb12">
      {[
        ['Ready for finishing',data.ready.length,kg(data.ready)+' kg dyed, awaiting finishing'],
        ['Past the target',late,'Target = dyed + '+data.finishDays+' days'],
        ['Finished today',finished.length,kg(finished)+' kg'],
        ['Metres short (14 days)',short.length,'Over '+round1(data.shortTol*100)+'% short, excluding accepted closures']
      ].map(([label,value,sub])=><div className="card tile" key={label}>
        <div className="lbl">{label}</div><div className="val" style={value && label==='Past the target'?{color:'var(--crit-text)'}:undefined}>{value}</div><div className="sub">{sub}</div>
      </div>)}
    </div>
    <div className="toolbar">
      <Tabs value={tab} options={ [['ready','Ready ('+data.ready.length+')'],['done',term?'Finished':'Finished - last 14 days']] } onChange={value=>{setExplicitTab(true);onTab(value);}}/>
      <input className="input" type="search" style={{width:'220px'}} aria-label="Find a lot" placeholder="Find lot no. / colour / fabric" value={find} onChange={event=>onFind(event.target.value)}/>
      <div className="grow"/><Excel href="/api/export/finishing.xlsx">Excel for the finishing dept.</Excel>
    </div>
    {term ? <ProductionResults scope="finishing" query={find} status={explicitTab||done?tab:"all"} renderLot={hit=>{
      const item=data.ready.find(x=>lotKey(x)===lotKey(hit)) || data.done.find(x=>lotKey(x)===lotKey(hit));
      if (item) return action(item);
      return canEdit && ['Done','Part done'].includes(hit.closing)
        ? <EarlierReceipt hit={hit} request={props.request} action={action}/> : null;
    }}/> : <>
    <div className="card hide-phone"><Table rows={visible} keyOf={lotKey} cols={columns} empty={empty}/></div>
    <div className="only-phone col gap8">
      {!visible.length && <p className="muted">{empty}</p>}
      {visible.map(lot=><article key={lotKey(lot)} className={'card lotcard '+(lot.late?'st-short':'')}>
        <div className="row"><div className="grow ref">{lotNo(lot)}</div><b className="num">{weight(lot)} kg</b></div>
        {colour(lot)}
        <div className="kv">
          <span className="k">Fabric</span><span>{lot.fabric}</span>
          <span className="k">Customer</span><span>{lot.cust}</span>
          <span className="k">Dyed on</span><span>{date(lot.dyedOn)}{!done && ' · '+lot.waiting+' days'}</span>
          {lot.plannedMtr>0 && <><span className="k">Planned</span><span>{planned(lot)} m</span></>}
          {lot.recd!=null && <><span className="k">Received</span><span>{number(lot.recd)} m {diff(lot)}</span></>}
          {done ? <><span className="k">Finished</span><span>{date(lot.finishedOn)} {lot.remark} {lot.finNote} {lot.fBy}</span></> : <><span className="k">Target</span>{target(lot)}</>}
        </div>
        {action(lot)}
      </article>)}
    </div>
    {rows.length > limit && <Button size="sm" onClick={() => setLimit(limit + 100)}>Show more ({rows.length - limit})</Button>}
    </>}
    {editing && <Receipt {...props} lot={editing} remarks={data.remarks} onClose={()=>setEditing(null)}/>}
  </section>;
}

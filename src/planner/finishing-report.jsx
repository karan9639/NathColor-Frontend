import { ProductionResults } from "./production-results.jsx";
import { useState, useEffect } from 'react';
import { JobCardQrScanner } from '@/components/production/job-card-qr-scanner';
import { productionService } from '@/services/production.service';
import { errorMessage } from '@/services/http/client';
import { LotDialog } from './lot-detail.jsx';
import { LotAction } from './lot-action.jsx';

const number = value => value == null || value === '' ? '' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 4 });
const signed = value => value == null ? '' : (value > 0 ? '+' : '') + number(value);
const round1 = value => Math.round(value * 10) / 10;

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

function EarlierEdit({ row, action, request }) {
  const [open, setOpen] = useState(false);
  return open ? <EarlierReceipt hit={row} request={request} action={action}/> : <button type="button" className="btn ghost small" onClick={() => setOpen(true)}>Change</button>;
}

export default function FinishingReport(props) {
  const { finished: finishedList, data, canEdit, find, onFind, tab, onTab, onByOrder, onTakeBack, formatDate, today, Shade, Tabs, Table, Button } = props;
  const term = find.trim().toUpperCase(), done = tab === 'done';
  const [limit, setLimit] = useState(100), [editing, setEditing] = useState(null);
  const rows = done ? data.done : data.ready;
  const visible = rows.slice(0, limit);
  const [scanning, setScanning] = useState(false), [opened, setOpened] = useState(null);
  // A scanned lot that waits for finishing opens its entry; any other lot shows where it is and what comes next.
  // The same search as the other stations, so a Job Card is found by its order and lot too. Older lots open the same entry.
  const [choice, setChoice] = useState(null);
  const openLot = async lot => {
    setChoice(null);
    const waiting = data.ready.find(row => lotKey(row) === lotKey(lot)) || (await props.request('/api/finishing?' + new URLSearchParams({ day: lot.day, ref: lot.ref }))).lot;
    if (!waiting || !canEdit || waiting.finishedOn && !waiting.remark) setOpened(lot);
    else if (waiting.byLine) onByOrder(waiting); else setEditing(waiting);
  };
  const scanned = async (number, all = [number]) => {
    setScanning(false);
    try {
      const { cards, lots, value } = await productionService.searchScanned(all), now = lots.filter(lot => !lot.movedTo);
      if (now.length === 1) await openLot(now[0]);
      else if (now.length) setChoice({ value, lots: now });
      else { onFind(value); props.notify(cards.length ? 'Job Card ' + value + ' is known, but it is in no issued lot. Search the lot by order, colour or lot ref.' : value + ' is not in an issued lot. Search the lot by order, colour or lot ref.', 'warn'); }
    } catch (error) { props.notify(errorMessage(error), 'err'); }
  };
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
  // The list of all dates has the finished lots only as they are; an earlier lot is read again before it is changed.
  const finishedAction = row => { const item = data.done.find(lot => lotKey(lot) === lotKey(row)); return item ? action(item) : canEdit && <EarlierEdit row={row} {...props} action={action}/>; };
  const date = day => formatDate(day, 'dd-mmm');
  const target = lot => <span className={lot.late ? 'badge crit' : ''}>{date(lot.target)}</span>;
  const lotNo = lot => <><b>{lot.unverifiedLot || lot.manualLot || 'N/A'}</b>{lot.unverifiedLot && <span className="small muted"> unverified</span>}<div className="small muted">{lot.ref}</div></>;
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
      <Tabs value={tab} options={ [['ready','For Finishing ('+data.ready.length+')'],['done','Finished']] } onChange={value=>{setExplicitTab(true);onTab(value);}}/>
      {!done && <input className="input" type="search" style={{width:'220px'}} aria-label="Find a lot" placeholder="Find lot no. / colour / fabric" value={find} onChange={event=>onFind(event.target.value)}/>}
      <button type="button" className="btn outline" onClick={()=>setScanning(true)}>Scan QR</button>
      <div className="grow"/>
    </div>
    {done ? finishedList(finishedAction) : term ? <ProductionResults scope="finishing" query={find} status={explicitTab||done?tab:"all"} renderLot={hit=>{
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
    <JobCardQrScanner open={scanning} onOpenChange={setScanning} onDetected={scanned}/>
    {choice && <props.Modal title={'Lots of ' + choice.value} onClose={() => setChoice(null)} footer={<Button onClick={() => setChoice(null)}>Cancel</Button>}>
      <div className="col gap8">{choice.lots.map(lot => <button type="button" key={lotKey(lot)} className="btn outline" style={{ height: 'auto', justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal' }} onClick={() => openLot(lot)}>
        <span><b>{lot.ref}</b> · {lot.colour} · {number(lot.kg)} kg<br/><span className="small muted">{lot.customer} · {lot.state?.label}</span></span></button>)}</div>
    </props.Modal>}
    {opened && <LotDialog day={opened.day} lotRef={opened.ref} onClose={()=>setOpened(null)}/>}
    {editing && <LotAction lot={editing} act="finishing" onByOrder={lot=>{setEditing(null);onByOrder(lot);}} onSaved={()=>void props.reload()} onClose={()=>setEditing(null)}/>}
  </section>;
}

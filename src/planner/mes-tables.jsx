import { useState } from 'react';
import { formatDate, formatNumber, nowLocalDateTime } from '../utils/format.js';
import { ProductionResults } from './production-results.jsx';

const date = value => value ? formatDate(value) : '—';
const time = value => value ? formatDate(value,true) : '—';
const label = state => state === 'Unknown' ? 'Not recorded' : state;
const matches = (values,search) => values.some(v=>String(v??'').toLowerCase().includes(search.trim().toLowerCase()));
const size = 25;

function Status({state}) {
  return <span className="mes-status" data-state={state}>{label(state)}</span>;
}
function Filter({title,value,change,options}) {
  return <label>{title}<select className="input" value={value} onChange={e=>change(e.target.value)}>
    <option value="">All</option>
    {options.map(v=><option key={v} value={v}>{label(v)}</option>)}
  </select></label>;
}
function Search({title,value,change}) {
  return <label>{title}<input type="search" className="input" value={value} onChange={e=>change(e.target.value)}/></label>;
}
function Report({params}) {
  return <a className="btn outline" href={'/api/mes?'+new URLSearchParams(params)} download>Download Excel</a>;
}

function Grid({columns,rows,empty,filter,remote,renderRow}) {
  const [cursor,setCursor]=useState({});
  const total=remote?.count ?? rows.length;
  const pages=Math.ceil(total/size);
  const page=remote?.page || (filter===cursor.filter ? Math.min(pages,cursor.page) : 1);
  const turn=n=>remote ? remote.turn(n) : setCursor({page:n,filter});
  if (!rows.length) return <p className="muted">{empty}</p>;
  const pageRows=remote ? rows : rows.slice((page-1)*size,page*size);
  const visible=renderRow ? pageRows.map(renderRow) : pageRows;
  return <>
    <div className="row wrap gap8 small">
      <span className="grow">{(page-1)*size+1}–{Math.min(page*size,total)} of {total}</span>
      {pages>1 && <>
        <button className="btn outline small" disabled={page<=1} onClick={()=>turn(page-1)}>Previous</button>
        Page {page} of {pages}
        <button className="btn outline small" disabled={page>=pages} onClick={()=>turn(page+1)}>Next</button>
      </>}
    </div>
    <div className="tablewrap stack-table mes-grid" key={page}>
      <table className="t">
        <thead><tr>{columns.map(c=><th key={c} scope="col" className={c.endsWith('KG')?'n':''}>{c}</th>)}</tr></thead>
        <tbody>{visible.map(([id,...cells])=><tr key={id}>{cells.map((value,i)=>
          <td key={columns[i]} data-label={i?columns[i]:undefined} className={!i?'stack-title':columns[i].endsWith('KG')?'n':''}>
            {value==null || value==='' ? '—' : value}
          </td>)}</tr>)}</tbody>
      </table>
    </div>
  </>;
}

export function BatchTable({data,search,editSearch,showMatch,choose,selected,dye,busy}) {
  const [global,setGlobal]=useState(false), [stage,setStage]=useState('');
  const lots=!stage && !search.trim() ? data.lots : data.lots.filter(l=>(!stage||stage===l.stage) && matches([l.ref,l.lotNo,...(l.jobCards||[]),l.manualCard,l.orders,l.mc,l.fabric,l.colour],search));
  return <>
    <div className="mes-fields">
      <Search title={global?'Find a lot on any date':'Lot, order, machine, fabric or colour'} value={search} change={editSearch}/>
      {!global && <Filter title="Stage" value={stage} change={setStage} options={[...new Set(data.lots.map(l=>l.stage))]}/>}
      <label className="row gap8"><input type="checkbox" checked={global} onChange={e=>setGlobal(e.target.checked)}/>Search all issued dates</label>
    </div>
    {global && search.trim() ? <ProductionResults query={search} scope="mes" onSelect={showMatch} renderLot={()=>null}/> :
      <Grid filter={JSON.stringify([data.day,search,stage])} empty="No matching lots for this issued date."
        columns={['Issued ref','Lot No.','Job Card','Order ID','Machine','Fabric / colour','Planned KG','Actual start','Actual end','Dyed on','Stage',...(dye?['Action']:[])]}
        rows={lots} renderRow={l=>[l.ref,l.ref,l.lotNo,[...(l.jobCards||[]),l.manualCard].filter(Boolean).join(', '),l.orders,l.mc,l.fabric+' · '+l.colour,formatNumber(l.kg),time(l.batch?.start),time(l.batch?.end),date(l.dyedOn),
          <span>{l.stage} {l.late && <span className="badge warn">Late</span>}</span>,
          ...(dye?[<button disabled={busy} className="btn outline small" aria-label={'Record times of '+l.ref} onClick={e=>{
            choose(l.ref);e.currentTarget.closest('.planner-content')?.scrollIntoView({block:'start'});
          }}>{selected===l.ref?'Selected':'Times'}</button>]:[])]}/>}
  </>;
}

export function Machines({data,dye,busy,save}) {
  const {machines,counts}=data.machineStatus;
  const [search,setSearch]=useState(''), [state,setState]=useState(''), [checked,setChecked]=useState([]);
  const [edit,setEdit]=useState(null);
  const unknown=machines.filter(m=>m.state==='Unknown');
  const selected=unknown.filter(m=>checked.includes(m.name)).map(m=>m.name);
  const visible=machines.filter(m=>(!state||state===m.state) && matches([m.name,m.type,m.activeRef,m.reason,m.availabilityEvidence],search));
  const update=(m,action)=>setEdit({mc:m.name,action,incidentId:m.incidentId,time:'',reason:''});
  const controls=m=>edit?.mc===m.name ?
    <form className="mes-controls" onSubmit={e=>{e.preventDefault();save('/jet',edit,()=>setEdit(null));}}>
      <strong>{edit.action==='down'?'Jet Down':'Jet Up'} · {m.name}</strong>
      {edit.action==='down' && <input className="input" required aria-label="Maintenance reason" placeholder="Maintenance reason" value={edit.reason} onChange={e=>setEdit({...edit,reason:e.target.value})}/>}
      <label>Time (blank for now)<input className="input" type="datetime-local" max={nowLocalDateTime()} value={edit.time} onChange={e=>setEdit({...edit,time:e.target.value})}/></label>
      <div className="row gap8"><button className="btn primary small" disabled={busy || (edit.action==='down'&&!edit.reason.trim())}>Save</button>
        <button type="button" className="btn outline small" disabled={busy} onClick={()=>setEdit(null)}>Cancel</button></div>
    </form> :
    <div className="row wrap gap8">
      {m.incidentId ? <button className="btn outline small" disabled={busy} onClick={()=>update(m,'up')}>Jet Up</button> :
        m.maintenance ? 'Planner maintenance' : m.enabled && <button className="btn outline small" disabled={busy} onClick={()=>update(m,'down')}>Jet Down</button>}
      {m.state==='Unknown' && <button className="btn primary small" disabled={busy} onClick={()=>save('/jet',{mc:m.name,action:'available'})}>Confirm Available</button>}
    </div>;
  return <>
    <p className="small muted">Live status in machine master order. Availability carries forward until the status changes.</p>
    <div className="row wrap gap8">{Object.entries(counts).map(([s,n])=><span key={s}><Status state={s}/> {n}</span>)}</div>
    {dye && unknown.length>0 && <details><summary>Confirm several machines</summary>
      <p className="small">Select only machines checked on the floor.</p>
      <div className="row wrap gap12">{unknown.map(m=><label key={m.name}><input type="checkbox" disabled={busy} checked={selected.includes(m.name)}
        onChange={e=>setChecked(e.target.checked?[...selected,m.name]:selected.filter(n=>n!==m.name))}/> {m.name}</label>)}</div>
      <button className="btn outline small mt8" disabled={busy||!selected.length} onClick={()=>save('/jet',{action:'initialize',machines:selected},()=>setChecked([]))}>Confirm selected ({selected.length})</button>
    </details>}
    <div className="mes-fields">
      <Search title="Machine, type, lot or reason" value={search} change={setSearch}/>
      <Filter title="Status" value={state} change={setState} options={Object.keys(counts).concat(state&&!counts[state]?[state]:[])}/>
      <Report params={{report:'machines',machineSearch:search,state,events:0}}/>
    </div>
    <Grid filter={JSON.stringify([search,state])} empty="No matching machines."
      columns={['Machine','Type','Capacity KG','Current status','Lot / evidence',...(dye?['Action']:[])]}
      rows={visible} renderRow={m=>[m.position,m.name,m.type,formatNumber(m.capacity),<Status state={m.state}/>,
        [m.activeRef,m.reason,m.availabilityEvidence,m.availableSince&&time(m.availableSince)].filter(Boolean).join(' · '),...(dye?[controls(m)]:[])]}/>
    {data.jets.length>0 && <details><summary>Downtime history · all dates</summary>
      <Grid columns={['Machine','Down from','Up at','Reason','Operator']} rows={data.jets} renderRow={j=>[j.id,j.mc,time(j.start),j.end?time(j.end):'Still down',j.reason,j.actor]}/>
    </details>}
  </>;
}

export function Events({data,params,change,loading,failed}) {
  const {scope,search,kind}=params;
  return <>
    <div className="mes-fields">
      <label>Event scope<select className="input" value={scope} onChange={e=>change({scope:e.target.value,kind:'',search:''})}>
        <option value="issued">Selected issued date</option><option value="unlinked">No issued date · all dates</option>
      </select></label>
      <Search title="Order, lot, operator or detail" value={search} change={search=>change({search})}/>
      <Filter title="Event" value={kind} change={kind=>change({kind})} options={data.eventKinds||[]}/>
      {!loading && <Report params={{...params,report:'events',day:data.day}}/>}
    </div>
    <p className="small muted">{scope==='issued'?'Issued '+date(data.day)+'. Event date uses the recorded date when no activity date is available.':'Machine and other events without an issued date.'} Recorded times are in IST.</p>
    {loading ? !failed && <p role="status">Loading events…</p> :
      <Grid remote={{count:data.eventCount,page:data.eventPage,turn:eventsPage=>change({eventsPage})}} empty="No matching events."
        columns={['Event','Event date','Order ID','Lot No.','Issued ref','Machine','Production status','Dyed KG','Detail','Operator','Source','Recorded (IST)']}
        rows={data.events.map(e=>[e.id,e.kind,date(e.eventDate),e.orders,e.lotNo,e.ref,e.machine,e.status,formatNumber(e.dyedKg),e.detail,e.actor,e.source,time(e.at)])}/>}
  </>;
}

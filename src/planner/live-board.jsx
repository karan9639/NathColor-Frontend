import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ContextLink } from '../components/ui/workspace-navigation.jsx';
import { plannerHttp, errorMessage } from '../services/http/client.js';
import { liveStatus, watchLive } from '../services/live-connection.js';
import { plannerHref } from './navigation.js';
import { useWorkspaceQuery } from '../hooks/use-workspace-query.js';
import { machineStatusMetrics } from '../utils/machine-status.js';

const dayMs = 86_400_000;
const excelEpoch = Date.UTC(1899, 11, 30);
const localValue = serial => new Date(excelEpoch + Math.round(serial * dayMs));
const date = new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const time = new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23',timeZone:'UTC'});
const kg = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const weight = value => value == null ? '—' : kg.format(value)+' KG';
const connectionLabels = {live:'Live',connecting:'Connecting',offline:'Offline',reconnecting:'Reconnecting'};
const shade = {WHITE:'light',LIGHT:'light',MEDIUM:'medium',DARK:'dark',BLACK:'black'};

function FactoryClock({snapshot,receivedAt}) {
  const [elapsed,setElapsed] = useState(0);
  useEffect(()=>{
    const start = performance.now();
    const age = Math.max(0,Date.now()-receivedAt);
    setElapsed(age);
    const timer = setInterval(()=>setElapsed(age+performance.now()-start),1000);
    return ()=>clearInterval(timer);
  },[snapshot,receivedAt]);
  const wallTime=+localValue(snapshot)+elapsed;
  return <div className="floor-date"><time className="floor-clock">{time.format(wallTime)}</time><span>{date.format(wallTime)}</span></div>;
}

function MachineCard({machine,future}) {
  const lots=machine.lots;
  const isActive=lot=>lot.ref===machine.activeRef && lot.day===machine.activeDay;
  const showActive=machine.activeRef && !lots.some(isActive);
  return <article className="floor-machine" data-shade={shade[lots[0]?.shade]} data-machine={machine.name}>
    <header>
      <div className="floor-machine-name"><h3>{machine.name}</h3>{machine.capacity && <span>{weight(machine.capacity)} capacity</span>}</div>
      <span className="floor-status" data-status={machine.state || 'Unknown'} title={machine.availabilityEvidence}>{!machine.state || machine.state==='Unknown'?'Not recorded':machine.state}</span>
    </header>
    {(machine.reason || machine.expectedReady) && <p className="floor-machine-note">
      {[machine.reason,machine.expectedReady && 'Estimated ready '+time.format(localValue(machine.expectedReady))].filter(Boolean).join(' · ')}
    </p>}
    {showActive && <p className="floor-machine-note">
      Active batch {machine.activeRef}{machine.activeBatch && ' · '+[machine.activeBatch.fabric,machine.activeBatch.colour,weight(machine.activeBatch.kg)].filter(Boolean).join(' · ')}
    </p>}
    {lots.length>0 && <ul>{lots.map(lot=><li key={lot.ref} data-ref={lot.ref}>
      <div className="floor-batch-main">
        <span className="floor-batch-no">{lot.batch?'B'+lot.batch:lot.ref}</span>
        <strong><span className="floor-swatch" data-shade={shade[lot.shade]} aria-hidden="true"/>{lot.colour || 'Colour pending'}</strong>
        <b>{weight(lot.kg)}</b>
      </div>
      <div className="floor-batch-meta">{[lot.cust,lot.fabric].filter(Boolean).join(' · ')}</div>
      {(lot.manualLot || lot.jobCards?.length>0) && <div className="floor-batch-meta">
        {[lot.manualLot && 'Lot '+lot.manualLot,lot.jobCards?.length && 'JC '+lot.jobCards.join(', ')].filter(Boolean).join(' · ')}
      </div>}
      <div className="floor-batch-meta">{isActive(lot) ? machine.state : lot.closing || (lot.actualDone ? 'Cycle ended' : 'Scheduled')}
        {lot.kgDone!=null && ' · '+weight(lot.kgDone)+' recorded'}
        {lot.actualDay && lot.actualDay!==lot.day && ' · '+date.format(localValue(lot.actualDay))}
      </div>
    </li>)}</ul>}
  </article>;
}

function packMachines(heights,columns,room) {
  const pages=[];
  let start=0, used=0;
  for(let index=0; index<heights.length; index+=columns) {
    const row=Math.max(...heights.slice(index,index+columns))+8;
    if (index>start && used+row>room) {
      pages.push([start,index]);
      start=index;
      used=0;
    }
    used+=row;
  }
  if(heights.length) pages.push([start,heights.length]);
  return pages;
}

function Machines({schedule,machineActuals,tv,future}) {
  const [page,setPage] = useState(0);
  const [paused,setPaused] = useState(false);
  const [showIdle,setShowIdle] = useState(false);
  const [pages,setPages] = useState([]);
  const measure=useRef(null);
  const wrap=useRef(null);
  const {visible,idle}=useMemo(()=>{
    const list=new Map((machineActuals?.machines || []).map(machine=>[String(machine?.name||'').trim().toUpperCase(),{...machine,lots:[]}]));
    for(const row of schedule?.lots || []) {
      const name=future ? row.mc : row.actualMachine || row.mc;
      const key=String(name || '').trim().toUpperCase();
      if (!key) continue;
      if (!list.has(key)) list.set(key,{name,lots:[]});
      list.get(key).lots.push(row);
    }
    for(const machine of list.values()) machine.lots.sort((a,b)=>(a.batch??0)-(b.batch??0));
    const all=[...list.values()];
    const active=machine=>machine.lots.length || machine.activeRef || machine.maintenance || machine.state==='Available';
    return {visible:all.filter(active),idle:all.filter(machine=>!active(machine))};
  },[schedule,machineActuals,future]);
  const positions=new Map((machineActuals?.machines||[]).map((m,i)=>[m?.name,i]));
  const machines=showIdle?[...visible,...idle].sort((a,b)=>
    (positions.get(a.name)??positions.size)-(positions.get(b.name)??positions.size)):visible;
  useLayoutEffect(()=>{
    if(!tv || !measure.current || !wrap.current) return;
    const grid=measure.current;
    const update=()=>{
      const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
      const heights=[...grid.children].map(node=>node.getBoundingClientRect().height);
      const available=Math.max(180,window.innerHeight-wrap.current.getBoundingClientRect().top-22);
      const packed=packMachines(heights,columns,available);
      setPages(previous=>JSON.stringify(previous)===JSON.stringify(packed)?previous:packed);
    };
    const watch=new ResizeObserver(update);
    watch.observe(grid);
    const head=wrap.current.closest('.floor-board')?.querySelector('.floor-top');
    if(head) watch.observe(head);
    window.addEventListener('resize',update);
    update();
    return ()=>{watch.disconnect();window.removeEventListener('resize',update);};
  },[tv,visible,idle,showIdle]);
  const count=tv ? Math.max(1,pages.length) : 1;
  const current=Math.min(page,count-1);
  useEffect(()=>{
    if(!tv || paused || count<2) return;
    const timer=setInterval(()=>setPage(old=>(Math.min(old,count-1)+1)%count),18_000);
    return ()=>clearInterval(timer);
  },[tv,paused,count,schedule?.day]);
  const [first,last]=tv && pages[current] || [0,machines.length];
  return <section className="floor-schedule" aria-label="Machine schedule">
    <div className="floor-section-heading">
      <h2>{schedule ? (future?'Upcoming machine schedule':'Today’s machine schedule') : 'Machine activity'}</h2>
      {(!tv && idle.length>0 || count>1) && <div className="floor-controls">
        {!tv && idle.length>0 && <button className="btn outline small" onClick={()=>setShowIdle(value=>!value)}>{showIdle?'Hide other machines':'Show all machines'}</button>}
        {count>1 && <>
          <button className="btn outline small" onClick={()=>setPage((current+count-1)%count)} aria-label="Previous machine page">‹</button>
          <span aria-label="Machine page">{current+1} / {count}</span>
          <button className="btn outline small" onClick={()=>setPage((current+1)%count)} aria-label="Next machine page">›</button>
          <button className="btn outline small" onClick={()=>setPaused(value=>!value)}>{paused?'Resume':'Pause'}</button>
        </>}
      </div>}
    </div>
    <div className="floor-grid-wrap" ref={wrap}>
      <div className="floor-grid" data-machine-page={current+1}>
        {machines.slice(first,last).map(machine=><MachineCard key={machine.name} machine={machine} future={future}/>)}
      </div>
      {tv && <div className="floor-grid floor-measure" ref={measure} aria-hidden="true">{machines.map(machine=><MachineCard key={machine.name} machine={machine} future={future}/>)}</div>}
      {!machines.length && <p className="floor-idle">{idle.length ? 'Show all machines to see current status.' : 'No machines are configured.'}</p>}
    </div>
  </section>;
}

export function LiveBoard({tv,enterTV,controls,notice}) {
  const connection=useSyncExternalStore(watchLive,liveStatus,liveStatus);
  const live=useQuery({
    queryKey:['production-live'], staleTime:15_000, refetchInterval:60_000, refetchIntervalInBackground:true,
    queryFn:async({signal})=>(await plannerHttp.get('/live',{signal})).data,
  });
  const data=live.data;
  const [params,update]=useWorkspaceQuery();
  const view=params.get('schedule');
  const future=!!data?.upcoming && (!data?.dye || view==='upcoming');
  const schedule=future?data?.upcoming:data?.dye;
  const lot=schedule?.preparation;
  const lab=schedule?.labDip;
  const metrics=schedule?[
    ['Planned batches',schedule.counts.lots],['Dyeing completed',schedule.completed],
    ['Planned KG',weight(schedule.plannedKg)],['Actual dyed KG',weight(schedule.actualKg)],
    ['Remaining planned KG',weight(schedule.remainingKg)],['Free schedule slots',schedule.capacity?.free??'—'],
  ]:[];
  return <div className={'floor-board'+(tv?' floor-tv':'')}>
    <div className="floor-top">
      <header className="floor-head">
        <img className="floor-brand" src="/brand/jasmine-wordmark.png" alt="Jasmine"/>
        {data && <FactoryClock snapshot={data.now} receivedAt={live.dataUpdatedAt}/>}
        <div className="floor-telemetry">
          <p className="floor-connection" role="status" aria-label={'Connection '+connectionLabels[connection]} data-status={connection}>{connectionLabels[connection]}</p>
          {data && <small>Updated {time.format(localValue(data.now))}</small>}
        </div>
        {tv ? controls : <button className="btn outline small" onClick={enterTV}>TV mode</button>}
      </header>
      {notice}
      {live.isError && <div role="alert" className="clean-alert">
        {data?'Showing the last successful update.':errorMessage(live.error,'The Live Board could not load.')}
        <button className="btn outline small" onClick={()=>live.refetch()}>Refresh</button>
      </div>}
      {!data && !live.isError && <p role="status">Loading production board…</p>}
      {data && <>
        <section className="floor-overview" aria-label="Production totals">
          <div className="floor-section-heading">
            <div>
              {!data.dye && <p className="floor-no-issue">No issued dyeing schedule today</p>}
              <h2>{schedule ? (future?'Upcoming issued production':'Today’s issued production')+' · '+date.format(localValue(schedule.day)) : 'Production activity'}</h2>
            </div>
            {data.dye && data.upcoming && <div className="floor-controls">
              <button className="btn outline small" aria-pressed={!future} onClick={()=>update({schedule:null})}>Today</button>
              <button className="btn outline small" aria-pressed={future} onClick={()=>update({schedule:'upcoming'})}>Upcoming</button>
            </div>}
            {!tv && schedule && <ContextLink className="btn outline small" to={plannerHref('closings/'+schedule.day)}>View issued plan</ContextLink>}
          </div>
          {metrics.length>0 && <dl className="floor-metrics">{metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        </section>
        <dl className="floor-stage-strip" aria-label="Stage progress">
          {[
            ['Lot Making pending',lot?.pending,lot && (lot.made+' / '+lot.total+' made'+(lot.short?' · '+lot.short+' short':''))],
            ['Lab Dip pending',lab?.pending,lab && (lab.approved+' / '+lab.total+' approved')],
            ['Finishing pending',data.finishing?.ready??'—',data.finishing?.today==null?'':data.finishing.today+' finished today'],
            ['Quality exceptions today',data.qualityExceptions],
            ['Open re-dye and shortfalls',data.redye],
            ...machineStatusMetrics(data.machineCounts,data.machineTotal),
          ].map(([label,value,detail])=><div key={label}>
            <dt>{label}</dt><dd>{value??'—'}</dd>{detail && <small>{detail}</small>}
          </div>)}
        </dl>
      </>}
    </div>
    {data && <Machines schedule={schedule} machineActuals={data.machineActuals} tv={tv} future={future}/>}
  </div>;
}

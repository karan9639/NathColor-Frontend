import {useOwners} from '@/components/merch/scope';
import { Suspense, useState } from 'react';
import { lazy } from '@/utils/lazy-page';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, CircleAlert } from 'lucide-react';
import { Field, Input } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { ImportStatus } from '@/components/ui/import-status';
import { PageHeader, Panel, PanelHeader, LoadingState, ErrorState } from '@/components/ui/panel';
import { dashboardService } from '@/services/dashboard.service';
import { sourceHref } from '@/constants/navigation';
import { plannerHref } from '@/planner/navigation';
import { formatDate, formatNumber, todayISO } from '@/utils/format';
import { machineStatusMetrics } from '@/utils/machine-status';
import {DataTable} from '@/components/ui/data-table';
import { http,errorMessage } from '@/services/http/client';

const ThroughputChart=lazy(()=>import('@/components/dashboard/throughput-chart'));
const throughputStages=[
  ['dyedBatches','Dyeing batches'],['Dyeing','Jet loads'],['Heat Setting','Heat setting'],
  ['Finishing','Finishing Job Cards'],['finishedBatches','Finished batches'],
];
const planner=plannerHref();
const board=plannerHref('live');
const dyeingDemand='/orders/pendency';
const commitments='/stock/greige?panel=commitments';
const kilos=value=>value==null?'—':formatNumber(value)+' KG';
const excelDate=day=>day?formatDate(new Date(Date.UTC(1899,11,30)+day*86400000)):'—';

function SummaryCard({label,value,detail,to}) {
  return <ContextLink to={to} className="group grid min-w-0 gap-1 rounded-xl border border-border bg-surface px-3 py-3 shadow-sm hover:border-primary/40 sm:px-4">
    <div className="flex justify-between gap-2 text-sm font-medium text-muted-foreground">
      {label}<ArrowUpRight aria-hidden="true" className="size-4 shrink-0 group-hover:text-primary"/>
    </div>
    <strong className="break-words text-lg font-semibold tabular-nums xl:text-xl">{value}</strong>
    {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
  </ContextLink>;
}

function Readings({items}) {
  return <dl className="grid grid-cols-2 gap-3 px-4 py-3 sm:grid-cols-3">
    {items.map(([label,value,to])=><div key={label} className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums">
        {to?<ContextLink to={to} className="hover:text-primary hover:underline">{value}</ContextLink>:value}
      </dd>
    </div>)}
  </dl>;
}

function Throughput() {
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const today=todayISO();
  const query=useQuery({queryKey:['dashboard-throughput',from,to],staleTime:30_000,
    refetchInterval:60_000,
    queryFn:({signal})=>dashboardService.throughput({signal,from,to})});
  const data=query.data || [];
  const stages=throughputStages.filter(([key])=>data.some(row=>row[key]>0));
  const lastMeasured=data.findLast(row=>row.dyedKg!=null);
  return <Panel aria-label="Stage throughput" className="dashboard-chart self-start">
    <PanelHeader title="Stage throughput" description="Recorded production by actual date · latest 10 days with activity" actions={
      <details className="relative text-sm">
        <summary className="cursor-pointer rounded-lg border border-border px-3 py-1.5 font-medium hover:bg-muted">Date range</summary>
        <div className="absolute left-0 sm:left-auto sm:right-0 z-10 mt-1 grid min-w-[11rem] gap-2 rounded-lg border border-border bg-surface p-3 shadow-lg">
          <Field label="From"><Input type="date" value={from} max={to && to<today ? to : today} onChange={event=>{if(event.target.validity.valid)setFrom(event.target.value);}}/></Field>
          <Field label="To"><Input type="date" value={to} max={today} min={from||undefined} onChange={event=>{if(event.target.validity.valid)setTo(event.target.value);}}/></Field>
          {(from || to) && <Button size="sm" variant="outline" onClick={()=>{setFrom('');setTo('');}}>Clear dates</Button>}
        </div>
      </details>}/>
    {query.isPending && <p className="p-4 text-sm text-muted-foreground" role="status">Loading recorded activity…</p>}
    {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={query.refetch}/>}
    {query.isSuccess && !data.length && <p className="p-4 text-sm text-muted-foreground">No production recorded yet{from||to?' in this range':''}.</p>}
    {data.length>0 && <>
      {lastMeasured && <p className="px-4 text-sm">{kilos(lastMeasured.dyedKg)} dyed · {formatDate(lastMeasured.day)}</p>}
      <Suspense fallback={<p className="p-4 text-sm text-muted-foreground">Loading chart…</p>}>
        <ThroughputChart data={data} stages={stages}/>
      </Suspense>
      <details className="border-t border-border px-4 py-2 text-xs">
        <summary className="cursor-pointer font-medium">Recorded counts</summary>
        <div className="overflow-x-auto"><table className="mt-2 w-full text-left tabular-nums">
          <thead><tr>{['Date',...stages.map(([,label])=>label),'Recorded dyeing KG'].map(name=><th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{data.map(row=><tr key={row.day} className="border-t border-border">
            <th scope="row" className="py-1 font-normal">{formatDate(row.day)}</th>
            {stages.map(([key])=><td key={key}>{row[key]}</td>)}
            <td>{row.dyedKg==null?'—':formatNumber(row.dyedKg)}</td>
          </tr>)}</tbody>
        </table></div>
      </details>
    </>}
  </Panel>;
}

function Freshness({rows}) {
  return <Panel aria-label="Data freshness" className="self-start">
    <PanelHeader title="Data freshness" actions={<ContextLink to="/imports" className="text-sm font-medium hover:text-primary">View all imports <span aria-hidden="true">↗</span></ContextLink>}/>
    <div className="dashboard-freshness max-h-[26rem] overflow-auto">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-muted text-muted-foreground"><tr>
          {['Report','ERP date','Last successful import','Status'].map(label=><th key={label} scope="col" className="px-2 py-2 font-semibold first:pl-4">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-border">{rows.map(row=><tr key={row.kind}>
          <th scope="row" className="px-2 py-2 pl-4 font-medium"><ContextLink className="hover:text-primary hover:underline" to={sourceHref(row.kind)}>{row.title}</ContextLink></th>
          <td className="px-2 py-2 tabular-nums" data-caption="ERP date">{row.reportAsOf?formatDate(row.reportAsOf):'—'}</td>
          <td className="px-2 py-2 tabular-nums" data-caption="Imported">{row.lastUpdatedAt?formatDate(row.lastUpdatedAt,true):'—'}</td>
          <td className="px-2 py-2 pr-3"><ImportStatus status={row.status}/></td>
        </tr>)}</tbody>
      </table>
    </div>
  </Panel>;
}

export default function DashboardPage() {
  const {merch,owners}=useOwners();
  return merch||owners!=='all'?<MerchDashboard/>:<FactoryDashboard/>;
}
const labels={customers:'Customers',orders:'Orders',pending:'Pending orders',planned:'Planned orders',issued:'Issued orders',
 production:'In production',overdue:'Overdue orders',shortage:'Stock shortage',approval:'Pending pre-plan approval',
 swatch:'Pending swatch requirements',ready:'Ready for dispatch',completed:'Completed orders'};
function MerchDashboard(){
 const {owners}=useOwners();
 const read=useQuery({queryKey:['merch-dashboard',owners],refetchInterval:30000,queryFn:async({signal})=>
  (await http.get('/merch/dashboard',{params:{owners},signal})).data.data});
 if(read.isError)return <ErrorState message={errorMessage(read.error)} onRetry={read.refetch}/>;
 if(!read.data)return <LoadingState/>;
 const {counts,customers,owners:groups}=read.data;
 return <>
 <PageHeader title="Customer orders" actions={<div className="flex gap-4 text-sm text-primary">
 <ContextLink to={plannerHref('orders')}>Dyeing requirements</ContextLink><ContextLink to={plannerHref('preplan')}>Pre-plan and Excel</ContextLink></div>}/>
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Object.entries(labels).map(([key,label])=>
 <SummaryCard key={key} label={owners==='mine'&&['customers','orders'].includes(key)?'My '+label.toLowerCase():label} value={counts[key]||0}
 to={'/orders?'+new URLSearchParams({owners,segment:key==='customers'?'orders':key,...(key==='customers'?{sort:'customer'}:{})})}/>)}</div>
 {!counts.orders&&<p>No orders in this view. Choose another filter or assign customers.</p>}
 {[['Customers',customers],['Merchandisers',groups]].map(([title,rows])=><DataTable key={title} title={title} rows={rows}
 description="Shared customers appear once under the team responsible. Quantities are current ERP dyeing requirements."
 columns={[{key:'label',label:title,render:r=><ContextLink className="text-primary underline" to={'/orders?'+new URLSearchParams({owners,...(title==='Customers'?{customerId:r.id}:{team:r.id})})}>{r.label}</ContextLink>},
 {key:'orders',label:'Orders'},{key:'quantities',label:'Requirement',render:r=>Object.entries(r.quantities).map(([u,n])=>formatNumber(n)+' '+u).join(' · ')||'—'}]}/>)}
 </>
}
function FactoryDashboard() {
  const overview=useQuery({queryKey:['dashboard-overview'],staleTime:15_000,refetchInterval:30_000,
    queryFn:({signal})=>dashboardService.overview({signal})});
  const jobCards=useQuery({queryKey:['dashboard-job-card-counts'],staleTime:30_000,enabled:overview.isSuccess,
    queryFn:({signal})=>dashboardService.jobCardCounts({signal})});
  const cardCount=status=>jobCards.data?.[status] ?? (jobCards.isPending?'Loading…':'Unavailable');
  const data=overview.data;
  const operations=data?.operations;
  const {production,planned,stock}=operations||{};
  const today=production?.dye;
  const upcoming=production?.upcoming;
  const stages=production?.stages;
  const machine=production?.machineCounts;
  const actions=[
    [planned?.waitingForMachine,(planned?.waitingForMachine===1?'batch':'batches')+' waiting for a machine',plannerHref('machine')+'?review=opening'],
    [stock?.unmatched,'fabrics need mapping','/tools/fabric-mapping?scope=plan'],
    [stock?.shortages,'fabrics with stock shortages',commitments+'&status=short'],
    [jobCards.data?.review,'Job Cards need review','/job-cards/review'],
    [production?.qualityExceptions,'quality exceptions today',plannerHref('quality')],
    [production?.redye,'open re-dye or shortfall requests',plannerHref('redye')],
  ].filter(([count])=>count>0);
  return <>
    <PageHeader title="Production overview" actions={
      <ContextLink to={planner} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"><CalendarDays className="size-4" aria-hidden="true"/>Dyeing Planner</ContextLink>}/>
    {overview.isPending && <LoadingState/>}
    {overview.isError && <ErrorState message={errorMessage(overview.error)} onRetry={overview.refetch}/>}
    {operations && <>
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Orders with pending dyeing" value={formatNumber(operations.pendingOrders)} detail={formatNumber(operations.pendingLines)+' ERP demand lines'} to={dyeingDemand}/>
        <SummaryCard label="Planned production" value={planned?kilos(planned.kg):'No saved plan'} detail={planned && (formatNumber(planned.lots)+' scheduled lots'+(planned.stale?' · Re-plan needed':''))} to={planner}/>
        <SummaryCard label="Today’s issued production" value={today?today.completed+' / '+today.counts.lots+' completed':'No schedule issued'} detail={today && (today.actualKg!=null?kilos(today.actualKg)+' recorded':'Actual KG pending')} to={board}/>
        <SummaryCard label="Next issued schedule" value={upcoming?excelDate(upcoming.day):'No upcoming issue'} detail={upcoming && upcoming.counts.lots+' lots · '+kilos(upcoming.plannedKg)} to={board}/>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <Throughput/>
          <Panel>
            <PanelHeader title="Production activity" description={stages?'Issued schedule · '+excelDate(stages.day):undefined}/>
            <Readings items={[
              ['Lot Making pending',stages?.lotMaking.pending??'—',plannerHref('greige')],
              ['Lab Dip pending',stages?.labDip.pending??'—',plannerHref('labdip')],
              ['Finishing queue',production.finishing.ready,plannerHref('finishing')],
              ...machineStatusMetrics(machine,production.machineTotal).map(([label,value])=>[label,value,board]),
              [!today&&upcoming?'Free schedule slots · '+excelDate(upcoming.day):'Free schedule slots',
                (today||upcoming)?.capacity?.free??'—',plannerHref('machine')],
              ['Planned slot utilization',planned?.utilization==null?'—':formatNumber(planned.utilization*100,1)+'%',plannerHref('machine')],
              ['Open Job Cards',cardCount('open'),'/job-cards/open'],
              ['Closed Job Cards',cardCount('closed'),'/job-cards/closed'],
              ['Available U-2 greige',kilos(stock?.availableKg),commitments],
            ]}/>
          </Panel>
        </div>
        <div className="grid min-w-0 gap-4">
          {actions.length>0 && <Panel aria-label="Needs attention">
            <PanelHeader title="Needs attention"/>
            <ul className="grid gap-2 px-4 py-3">
              {actions.map(([count,label,to])=><li key={label}>
                <ContextLink to={to} className="flex items-center gap-2 text-sm font-medium hover:text-primary"><CircleAlert className="size-4 shrink-0 text-accent" aria-hidden="true"/>{count} {label}<ArrowUpRight className="ml-auto size-3 shrink-0" aria-hidden="true"/></ContextLink>
              </li>)}
            </ul>
          </Panel>}
          <Freshness rows={data.lastUpdated}/>
        </div>
      </div>
    </>}
  </>;
}

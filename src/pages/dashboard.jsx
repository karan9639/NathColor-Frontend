import {useOwners} from '@/components/merch/scope';
import { Suspense, useState } from 'react';
import { lazy } from '@/utils/lazy-page';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { ImportStatus } from '@/components/ui/import-status';
import { Section } from '@/components/ui/error-boundary';
import { PageHeader, Panel, PanelHeader, LoadingState, ErrorState } from '@/components/ui/panel';
import { dashboardService } from '@/services/dashboard.service';
import { sourceHref } from '@/constants/navigation';
import { plannerHref } from '@/planner/navigation';
import { formatDate, formatNumber } from '@/utils/format';
import Insights from '@/components/dashboard/factory-dashboard';
import IssuedProgress from '@/components/dashboard/issued-progress';
import { machineStatusMetrics } from '@/utils/machine-status';
import {DataTable} from '@/components/ui/data-table';
import { http,errorMessage } from '@/services/http/client';

const ThroughputChart=lazy(()=>import('@/components/dashboard/throughput-chart'));
const throughputStages=[
  ['dyedBatches','Dyeing batches'],['Dyeing','Jet loads'],['Heat Setting','Heat setting'],
  ['Finishing','Finishing Job Cards'],['finishedBatches','Finished batches'],
];
const board=plannerHref('live');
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

// What the stations recorded, in the period of the page. Read only when somebody opens it.
function Throughput({from,to}) {
  const [open,setOpen]=useState(false);
  return <details className="rounded-xl border border-border bg-surface px-4 py-3" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Station records by date</summary>
    {open && <StationRecords from={from} to={to}/>}
  </details>;
}
function StationRecords({from,to}) {
  const query=useQuery({queryKey:['dashboard-throughput',from,to],staleTime:30_000,
    queryFn:({signal})=>dashboardService.throughput({signal,from,to})});
  const data=query.data || [];
  const stages=throughputStages.filter(([key])=>data.some(row=>row[key]>0));
  return <div className="mt-2">
    {query.isPending && <p className="p-4 text-sm text-muted-foreground" role="status">Loading recorded activity…</p>}
    {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={query.refetch}/>}
    {query.isSuccess && !data.length && <p className="p-4 text-sm text-muted-foreground">No production recorded yet{from||to?' in this range':''}.</p>}
    {data.length>0 && <>
      <Section name="The chart"><Suspense fallback={<p className="p-4 text-sm text-muted-foreground">Loading chart…</p>}>
        <ThroughputChart data={data} stages={stages}/>
      </Suspense></Section>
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
  </div>;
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
  const {production,stock}=overview.data?.operations||{}, stages=production?.stages;
  const now=production && <Panel>
    <PanelHeader title="On the floor now" description={stages?'Issued schedule · '+excelDate(stages.day):undefined}/>
    <Readings items={[
      ['Lot Making pending',stages?.lotMaking?.pending??'—',plannerHref('greige')],
      ['Lab Dip pending',stages?.labDip?.pending??'—',plannerHref('labdip')],
      ...machineStatusMetrics(production.machineCounts,production.machineTotal).map(([label,value])=>[label,value,board]),
      ['Open Job Cards',cardCount('open'),'/job-cards/open'],
      ['Closed Job Cards',cardCount('closed'),'/job-cards/closed'],
      ['Job Cards to review',cardCount('review'),'/job-cards/review'],
      ['Fabrics to map',stock?.unmatched??'—','/master-data/fabric-mapping?scope=plan'],
      ['Quality exceptions today',production.qualityExceptions??'—',plannerHref('quality')],
    ]}/>
  </Panel>;
  return <Insights now={now} stations={period=><><IssuedProgress {...period}/><Throughput {...period}/></>}>
    {overview.data && <Section name="Data freshness" data={overview.data}>{() => <Freshness rows={overview.data.lastUpdated || []}/>}</Section>}
  </Insights>;
}

import PlanningWarnings from '@/planner/planning-warnings';
import { importStatusLabel } from '@/components/ui/import-status';
import { Suspense, useEffect, useRef, useState } from 'react';
import { lazy } from '@/utils/lazy-page';
import { useLocation } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState, PageHeader, Panel } from '@/components/ui/panel';
import { useAuth } from '@/hooks/useAuth';
import { importHref, sourceHref, SOURCE_REPORTS } from '@/constants/navigation';
import { dyeingRequirementHref, plannerHref } from '@/planner/navigation';
import { errorMessage, http, plannerHttp } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { WorkspaceLink } from './workspaces';

const Planner = lazy(() => import('./jki-dyeing'));
const stateNames={none:'No saved plan',draft:'Draft',stale:'Needs updating',current:'Current'};
const savedPlanNote={
  stale:'The last saved plan is still shown. It is out of date, so it cannot be issued until the plan is updated.',
  current:'The saved plan was not changed.',
  draft:'The saved draft was not changed.',
};
const inputs='#data-readiness';
const issue=plannerHref('issue');
const openingWork=plannerHref('machine')+'?review=opening';

function primaryAction(view, can) {
  const kind=view.nextAction?.kind;
  const upload=(report,label)=>can(SOURCE_REPORTS[report])?[label,importHref(report)]:['Review source report',sourceHref(report)];
  if (view.machinesReady===false) return ['Set up machines',plannerHref('machines')];
  if (!view.hasPendency) return upload('pendency','Upload Pendency');
  if (view.planState==='none' && can({permission:'plan.manage'})) return ['Generate Plan'];
  if (kind==='pendency') return upload('pendency','Upload Pendency');
  if (view.issueReady) return [can({permission:'plan.manage'})?'Issue Ready Lots':'Review Issue Plan',issue];
  if (kind==='closing') return ['Review dye-house closing',plannerHref('closings')];
  if (view.hasIssuedToday && view.planState==='current') return ['View Production',plannerHref('live')];
  if (kind==='opening') return upload('job-cards-opening','Update Open Job Cards');
  if (kind==='stock' && !view.stockReady) return upload('greige-stock-u2','Update U-2 Stock');
  if (view.openingBlocker) return ['Review data readiness',inputs];
  if (kind==='setup' && view.planState==='draft' && can({permission:'plan.manage'})) return ['Re-plan'];
  if (can({permission:'plan.manage'}) && (view.planState==='stale' || view.planState==='none' || kind==='generate' || (view.stockReady && !view.stockSynced))) {
    return [view.planState==='none'?'Generate Plan':'Re-plan'];
  }
  return ['Review Machine Plan',plannerHref('machine')];
}

function Summary({title,rows,children}) {
  return <Panel className="min-w-0 space-y-3 p-4">
    <h2 className="font-semibold">{title}</h2>
    <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
      {rows.map(([label,value,path])=>{
        const display=value==null?'—':typeof value==='number'?formatNumber(value):value;
        return <div className="min-w-0" key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 break-words font-medium">{path && value!=null?<WorkspaceLink to={path.startsWith('#')?plannerHref()+path:path}>{display}</WorkspaceLink>:display}</dd>
        </div>;
      })}
    </dl>
    {children}
  </Panel>;
}

export default function PlanningOverview() {
  const {hash}=useLocation();
  const [review,setReview]=useState(false);
  const {can}=useAuth();
  const cache=useQueryClient();
  const running=useRef(false);
  const overview=useQuery({queryKey:['planning-overview'],staleTime:5000,
    queryFn:async ({signal})=>(await http.get('/workspaces/planning',{signal})).data.data});
  const generate=useMutation({
    mutationFn:async review=>(await plannerHttp.post('/nath/pendency/generate',{review}, {headers:{'x-jki':'1'},timeout:120_000})).data,
    // A failed run can also change the saved state (plan marked out of date), so the page always reloads it.
    onSettled:()=>{
      running.current=false;
      return Promise.all(['planning-overview','unified-orders','workspace-order','dashboard-overview'].map(key=>cache.invalidateQueries({queryKey:[key]})));
    },
  });
  const submit=review=>{
    if (running.current) return;
    running.current=true;
    generate.mutate(review);
  };
  const view=overview.data;
  // the reason the plan is missing or old: this attempt, or the last automatic update
  const problem=generate.isPending?'':generate.isError?errorMessage(generate.error):generate.data?'':view?.planError||'';
  const draft=generate.data?.draftOnly && view?.planState==='none' ? generate.data : null;
  const [action,path]=draft?['Review draft machine plan',plannerHref('machine/draft')]:view?primaryAction(view,can):[];
  useEffect(()=>{
    if(!view || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({block:'nearest'});
  },[view,hash]);
  const ref=kind=>view.sources.find(report=>report.kind===kind);
  const production=view?.daily.today;
  const progress=(done,total)=>total==null?'—':formatNumber(done)+' / '+formatNumber(total);
  const issues=view && [
    ['Stock-short lots',view.shortLots,issue+'?material=stockshort'],
    ['Fabrics to match',view.unmatchedFabrics,'/tools/fabric-mapping?scope=issue'],
    ['Active planner holds',view.activeHoldRecords,plannerHref('holds')],
    ['Unscheduled lots',view.unassignedLots,plannerHref('lots')+'?day=unassigned'],
    ['Existing batches waiting for machines',view.needsMachine,openingWork],
  ].filter(([,count])=>count>0);
  return <>
    <PageHeader title="Planning Overview"/>
    {overview.isPending && <LoadingState/>}
    {overview.isError && !view && <ErrorState message={errorMessage(overview.error)} onRetry={overview.refetch}/>}
    {overview.isError && view && <p role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
      <span>Could not refresh this page. The figures below are from {formatDate(new Date(overview.dataUpdatedAt),true)}.</span>
      <Button variant="outline" size="sm" onClick={()=>overview.refetch()}>Try again</Button>
    </p>}
    {view && <>
      <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h2 className="font-semibold">{draft?'Draft forecast':stateNames[view.planState]}</h2>
          {(generate.data?.productionReason || view.nextAction?.message) && <p className="text-sm text-muted-foreground">
            {generate.data?.productionReason || view.nextAction.message}
          </p>}
        </div>
        {path?<ContextLink to={path.startsWith('#')?plannerHref()+path:path} className="inline-flex min-h-10 items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">{action}</ContextLink>
          :<Button loading={generate.isPending} onClick={()=>submit()}>{action}</Button>}
        {generate.isPending && <p role="status" className="w-full text-sm text-muted-foreground">Generating the plan. {view.planState==='none'?'This can take a few seconds.':'The saved plan stays in use until the new one is ready.'}</p>}
        {problem && <div role="alert" className="w-full rounded-lg bg-danger-soft p-3 text-sm text-danger">
          <p className="font-medium">{generate.isError?'The plan was not generated.':'The last plan update failed.'}</p>
          <p>{problem}</p>
          {savedPlanNote[view.planState] && <p className="mt-1">{savedPlanNote[view.planState]}</p>}
          {generate.error?.code==='MACHINES_NOT_CONFIGURED' && <WorkspaceLink to={plannerHref('machines')}>Set up machines</WorkspaceLink>}
        </div>}
      </Panel>
      {/* summary only: exceptions are resolved in the Machine Plan */}
      <PlanningWarnings exceptions={view.exceptions}/>
      {view.sourcesUnavailable && <p role="status" className="text-sm">Report dates are unavailable. <button className="underline" onClick={()=>overview.refetch()}>Retry report dates</button></p>}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section id="data-readiness" className="min-w-0">
          <Summary title="Data readiness" rows={['pendency','job-cards-opening','jobwork','greige-stock-u2'].map(kind=>{
            const report=ref(kind);
            const date=kind==='jobwork' ? report?.lastUpdatedAt && formatDate(report.lastUpdatedAt) : report?.reportAsOf && formatDate(report.reportAsOf);
            const label=kind==='jobwork' && (!report?.lastUpdatedAt?'Optional · No report':report.status==='Old Report'?'Optional · Outdated':'Optional');
            return [SOURCE_REPORTS[kind].title,view.sourcesUnavailable?'Unavailable':[date,label || (report && importStatusLabel(report.status))].filter(Boolean).join(' · '),sourceHref(kind)];
          })}>
            <Button variant="outline" size="sm" aria-expanded={review} onClick={()=>setReview(open=>!open)}>
              {review?'Hide reconciliation details':'Review reconciliation and capacity'}
            </Button>
          </Summary>
        </section>
        <section id="daily-production" className="min-w-0">
          <Summary title="Daily production" rows={[
            ['Factory date',formatDate(view.today)],
            ['Next issue day',view.issueDay && formatDate(view.issueDay),issue],
            ['Today’s issued lots',production?.lots ?? (view.hasIssuedToday?null:0),plannerHref('live')],
            ['Next issued schedule',view.daily.upcoming ? formatDate(view.daily.upcomingDay)+' · '+view.daily.upcoming.lots+' lots' : '—',plannerHref('live')],
            ['Lot Making',progress(production?.made,production?.lots),plannerHref('greige')],
            ['Lab Dip',progress(production?.labOk,production?.lab),plannerHref('labdip')],
            ['Dye-house closing',progress(production ? production.dyed+production.notDone : null,production?.lots),plannerHref('closings')],
            ['Finished lots from today’s issue',progress(production?.finished,production?.lots),plannerHref('finishing')],
          ]}/>
        </section>
        <Summary title={draft?'Draft forecast':'Current plan'} rows={[
          ['Reported demand lines',view.pendingComponents,'/orders/pendency'],
          ['Eligible fresh dyeing lines',view.freshEligible,dyeingRequirementHref],
          ['Existing production lines',view.existingRequirements,openingWork],
          ['Existing production KG',view.existingKg,openingWork],
          ['Planned order lines',view.plannedLines,dyeingRequirementHref],
          ['Scheduled lots',draft?.plannedLots ?? view.plannedLots,draft?plannerHref('machine/draft'):plannerHref('lots')+'?day=scheduled'],
          ['Scheduled KG',draft?.plannedKg ?? view.plannedKg,draft?plannerHref('machine/draft'):plannerHref('lots')+'?day=scheduled'],
          ['Ready to issue',view.readyLots,issue+'?material=ready'],
          ['Held on next issue day',view.lotsHeldOnIssueDay,issue+'?material=held'],
          ['Planning horizon',view.horizonEnd?view.horizon+' workday'+(view.horizon===1?'':'s')+' through '+formatDate(view.horizonEnd):null,plannerHref('calendar')],
          ['Planned machine slot utilization',view.machineUtilization==null?null:formatNumber(view.machineUtilization*100,1)+'%',plannerHref('calendar')],
        ]}/>
        <Summary title="Needs attention" rows={issues}>
          {!issues.length && <p className="text-sm text-muted-foreground">No exceptions reported for this plan.</p>}
        </Summary>
      </div>
      {review && <Suspense fallback={<LoadingState/>}><Planner page="nath" embedded/></Suspense>}
    </>}
  </>;
}

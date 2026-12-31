import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { useAuth } from '@/hooks/useAuth';
import { importHref, sourceHref, SOURCE_REPORTS } from '@/constants/navigation';
import { plannerHref } from '@/planner/navigation';
import { errorMessage, http, plannerHttp } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';

export const stateNames={none:'No saved plan',draft:'Draft',stale:'Needs updating',current:'Current'};
const savedPlanNote={
  stale:'The last valid plan is still shown and can be worked on. It is checked again before anything is issued.',
  current:'The saved plan was not changed.',
  draft:'The saved draft was not changed.',
};
const inputs=plannerHref('status')+'#reports';
export const issueHref=plannerHref('issue');
export const openingWork=plannerHref('machine')+'?review=opening';

function primaryAction(view, can) {
  const kind=view.nextAction?.kind;
  const upload=(report,label)=>can(SOURCE_REPORTS[report])?[label,importHref(report)]:['Review source report',sourceHref(report)];
  if (view.machinesReady===false) return ['Set up machines',plannerHref('machines')];
  if (!view.hasPendency) return upload('pendency','Upload Pendency');
  if (view.planState==='none' && can({permission:'plan.manage'})) return ['Generate Plan'];
  if (kind==='pendency') return upload('pendency','Upload Pendency');
  if (view.issueReady) return ['Open Issue Plan',issueHref];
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

// The saved plan, the next step, and the action that updates the plan. Shared by the status bar and the status page.
export function usePlanStatus() {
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
  return {can,overview,generate,submit,view,problem,draft,action,path};
}

const primary='inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
export function PlanAction({status}) {
  const {action,path,generate,submit}=status;
  return path?<ContextLink to={path} className={primary}>{action}</ContextLink>:<Button loading={generate.isPending} onClick={()=>submit()}>{action}</Button>;
}
export function PlanProblem({status}) {
  const {problem,generate,view}=status;
  return problem ? <div role="alert" className="w-full rounded-lg bg-danger-soft p-3 text-sm text-danger">
    <p className="font-medium">{generate.isError?'The plan was not generated.':'The last plan update failed.'}</p>
    <p>{problem}</p>
    {savedPlanNote[view.planState] && <p className="mt-1">{savedPlanNote[view.planState]}</p>}
    {generate.error?.code==='MACHINES_NOT_CONFIGURED' && <ContextLink className="font-medium underline" to={plannerHref('machines')}>Set up machines</ContextLink>}
  </div> : null;
}

const tone={current:'bg-success-soft text-success',stale:'bg-accent-soft text-accent',draft:'bg-accent-soft text-accent',none:'bg-muted text-muted-foreground'};
const reports=[['pendency','Pendency'],['job-cards-opening','Job Cards'],['greige-stock-u2','U\u20112 stock']];
let askedFor=''; // once for each saved plan, also after changing the page
// Above the planning tabs only while the plan needs attention. A current plan needs no extra line: its figures are on Plan status.
export function PlanStatusBar() {
  const status=usePlanStatus(), {overview,view,generate,draft,submit,can}=status;
  // The server follows new reports by itself. If the plan is still behind after a few seconds, the planner's screen asks once.
  const behind=view?.planState==='stale' && can({permission:'plan.manage'}) && !generate.isPending ? 'plan '+view.planId : '';
  useEffect(()=>{
    if (!behind || askedFor===behind) return undefined;
    const timer=setTimeout(()=>{ askedFor=behind; submit(); },6000);
    return ()=>clearTimeout(timer);
  },[behind]);
  if (!view) return overview.isError ? <div role="alert" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-surface px-5 py-2 text-sm"><span className="grow">{errorMessage(overview.error)}</span>
    <Button variant="outline" size="sm" onClick={()=>overview.refetch()}>Try again</Button></div> : null;
  if (view.planState==='current' && !generate.isPending && !generate.data && !generate.isError && !view.planError) return null;
  const message=generate.isPending?'Generating the plan. '+(view.planState==='none'?'':'The saved plan stays in use until the new one is ready.'):generate.data?.productionReason || (view.issueReady && view.readyLots!=null && view.issueDay ? formatNumber(view.readyLots)+' lots are ready for '+formatDate(view.issueDay)+'.' : view.nextAction?.message);
  return <section aria-label="Plan status" className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-3 py-2 text-sm sm:px-5">
    <span className={'rounded-full px-2.5 py-0.5 text-xs font-semibold '+(tone[view.planState]||tone.none)}>{draft?'Draft forecast':'Plan: '+stateNames[view.planState]}</span>
    <span role="status" className="min-w-0 flex-1 basis-40">{message}</span>
    <span className="flex flex-wrap gap-x-4 text-xs text-muted-foreground">{reports.map(([kind,label])=>{
      const report=view.sources.find(row=>row.kind===kind);
      return <ContextLink key={kind} className="hover:text-primary hover:underline" to={sourceHref(kind)}>{label} <strong className="font-medium text-foreground">{view.sourcesUnavailable?'unavailable':report?.reportAsOf?formatDate(report.reportAsOf):'—'}</strong></ContextLink>;
    })}</span>
    <span className="flex flex-wrap items-center gap-2"><ContextLink className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-primary hover:underline" to={plannerHref('status')}>Plan status</ContextLink><PlanAction status={status}/></span>
    <PlanProblem status={status}/>
  </section>;
}

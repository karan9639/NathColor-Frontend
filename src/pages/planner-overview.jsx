import { Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { ChevronRight } from 'lucide-react';
import PlanningWarnings from '@/planner/planning-warnings';
import '@/planner/exceptions.css';
import { importStatusLabel } from '@/components/ui/import-status';
import { lazy } from '@/utils/lazy-page';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState, Panel } from '@/components/ui/panel';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { issueHref, openingWork, PlanAction, PlanProblem, stateNames, usePlanStatus } from '@/components/planning/plan-status';
import { sourceHref, SOURCE_REPORTS } from '@/constants/navigation';
import { dyeingRequirementHref, plannerHref } from '@/planner/navigation';
import { errorMessage } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';

const Planner = lazy(() => import('./jki-dyeing'));
const count = (value, one, many = one + 's') => formatNumber(value) + ' ' + (value === 1 ? one : many);
const link = 'text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary';

// The work in its order: demand, priorities, draft schedule, release, production. Every step opens its own screen.
function Flow({ view, draft }) {
  const lots = draft?.plannedLots ?? view.plannedLots, kg = draft?.plannedKg ?? view.plannedKg;
  const steps = [
    ['Requirements', view.plannedLines, 'orders in the plan', view.freshEligible != null && count(view.freshEligible, 'line') + ' to dye fresh', dyeingRequirementHref],
    ['Pre-plan', view.priorities, 'priority orders', view.latePriorities > 0 ? count(view.latePriorities, 'date') + ' cannot be kept' : 'Set DYE ON and FIRST', plannerHref('preplan'), view.latePriorities > 0],
    ['Machine Plan', lots, 'lots planned', kg != null && formatNumber(kg, 0) + ' KG' + (view.horizonEnd ? ' until ' + formatDate(view.horizonEnd) : ''), draft ? plannerHref('machine/draft') : plannerHref('machine')],
    ['Issue Plan', view.readyLots, 'of ' + formatNumber(view.issueLots ?? 0) + ' lots ready', view.issueDay ? 'For ' + formatDate(view.issueDay) : 'No issue date yet', issueHref, view.readyLots < view.issueLots],
    ['Production', view.inProduction, 'issued lots not closed', 'Live board', plannerHref('live')],
  ];
  return <nav aria-label="Planning steps"><ol className="grid grid-cols-2 gap-2 lg:grid-cols-5">
    {steps.map(([title, value, unit, detail, to, warn]) => <li key={title} className="min-w-0">
      <ContextLink to={to} className="group flex h-full flex-col rounded-xl border border-border bg-surface px-4 py-3 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary">
        <span className="flex items-center justify-between text-sm font-semibold group-hover:text-primary">{title}<ChevronRight className="size-4 text-muted-foreground" aria-hidden="true"/></span>
        <span className="mt-1.5"><strong className="tabular text-2xl font-semibold">{value == null ? '—' : formatNumber(value)}</strong> <span className="text-sm">{unit}</span></span>
        {detail && <span className={'text-xs ' + (warn ? 'text-accent' : 'text-muted-foreground')}>{detail}</span>}
      </ContextLink></li>)}
  </ol></nav>;
}

function Attention({ view }) {
  const rows = [
    [view.unmatchedFabrics, 'fabric', 'fabrics', 'not in the U\u20112 report. Map or confirm.', issueHref + '?view=action&reason=unlisted'],
    [view.shortLots, 'lot', 'lots', 'of the issue date short of stock.', issueHref + '?view=action&reason=short'],
    [view.reviewLots, 'lot', 'lots', 'of the issue date need another check.', issueHref + '?view=action'],
    [view.latePriorities, 'fixed dye date', 'fixed dye dates', 'cannot be kept.', plannerHref('preplan')],
    [view.needsMachine, 'existing lot', 'existing lots', 'without a machine.', openingWork],
    [view.unassignedLots, 'planned lot', 'planned lots', 'without a machine.', plannerHref('lots') + '?state=unassigned'],
    [view.activeHoldRecords, 'order', 'orders', 'on hold.', plannerHref('holds')],
  ].filter(([n]) => n > 0);
  return <Panel className="p-4"><h2 className="font-semibold">Needs attention</h2>
    {rows.length ? <ul className="mt-1 divide-y divide-border text-sm">{rows.map(([n, one, many, text, to]) => <li key={many + text}>
      <ContextLink to={to} className="flex items-center justify-between gap-3 py-2.5 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
        <span><strong className="tabular">{formatNumber(n)}</strong> {n === 1 ? one : many} {text}</span><ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/></ContextLink></li>)}</ul>
      : <p className="mt-2 text-sm text-muted-foreground">Nothing needs a decision.</p>}</Panel>;
}

function Reports({ view, retry, review, setReview }) {
  return <Panel className="p-4" id="reports"><h2 className="font-semibold">Reports used by the plan</h2>
    {view.sourcesUnavailable ? <p role="status" className="mt-2 text-sm">Report dates are unavailable. <button type="button" className={link} onClick={retry}>Try again</button></p>
      : <ul className="mt-1 divide-y divide-border text-sm">{['pendency', 'job-cards-opening', 'greige-stock-u2', 'jobwork'].map(kind => {
        const report = view.sources.find(row => row.kind === kind), optional = kind === 'jobwork';
        const date = optional ? report?.lastUpdatedAt : report?.reportAsOf;
        const state = optional ? 'Optional' : report && importStatusLabel(report.status);
        return <li key={kind} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5"><ContextLink className={link} to={sourceHref(kind)}>{SOURCE_REPORTS[kind].title}</ContextLink>
          <span>{date ? formatDate(date) : 'No report'}{state && <span className="text-muted-foreground"> · {state}</span>}</span></li>;
      })}</ul>}
    <Button variant="outline" size="sm" className="mt-2" aria-expanded={review} onClick={() => setReview(open => !open)}>{review ? 'Hide reconciliation' : 'Check reconciliation and capacity'}</Button></Panel>;
}

export default function PlannerOverview() {
  const { hash } = useLocation();
  const [review, setReview] = useState(false);
  const status = usePlanStatus(), { overview, generate, view, draft } = status;
  const message = generate.data?.productionReason || view?.nextAction?.message;
  useEffect(() => { if (view && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'nearest' }); }, [!view, hash]);
  if (!view) return <><h1 className="sr-only">Planner overview</h1>{overview.isError ? <ErrorState message={errorMessage(overview.error)} onRetry={overview.refetch}/> : <LoadingState label="Loading the plan…"/>}</>;
  return <div className="space-y-3">
    <h1 className="sr-only">Planner overview</h1>
    {overview.isError && <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
      <span>Could not refresh this page. The figures are from {formatDate(new Date(overview.dataUpdatedAt), true)}.</span><Button variant="outline" size="sm" onClick={() => overview.refetch()}>Try again</Button></p>}
    <Panel className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0" role="status"><p className="font-semibold">{draft ? 'Draft forecast' : 'Plan: ' + stateNames[view.planState]}</p>
        <p className="text-sm text-muted-foreground">{generate.isPending ? 'Making the plan. ' + (view.planState === 'none' ? '' : 'The saved plan stays in use until the new one is ready.') : message}</p></div>
      <PlanAction status={status}/>
      <PlanProblem status={status}/>
    </Panel>
    <Flow view={view} draft={draft}/>
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <Attention view={view}/>
      <Reports view={view} retry={() => overview.refetch()} review={review} setReview={setReview}/>
    </div>
    <PlanningWarnings exceptions={view.exceptions}/>
    <dl className="flex flex-wrap gap-x-8 gap-y-2 px-1 text-sm">{[
      ['Reported demand lines', view.pendingComponents, '/orders/pendency'], ['Existing production', view.existingKg != null && formatNumber(view.existingKg, 0) + ' KG in ' + count(view.existingRequirements ?? 0, 'line'), openingWork],
      ['Machine slots used', view.machineUtilization != null && formatNumber(view.machineUtilization * 100, 0) + '% over ' + count(view.horizon, 'workday'), plannerHref('calendar')],
    ].filter(([, value]) => value != null && value !== false).map(([label, value, to]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd><ContextLink className={link} to={to}>{typeof value === 'number' ? formatNumber(value) : value}</ContextLink></dd></div>)}</dl>
    {review && <Suspense fallback={<LoadingState/>}><Planner page="nath" embedded/></Suspense>}
  </div>;
}

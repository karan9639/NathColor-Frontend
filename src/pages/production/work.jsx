// Production starts here: what each department has to do now. A lot shows its state and its next step, and the step is
// recorded in the same row. The department screens stay for the detailed work.
import { ScanButton } from '@/components/production/scan-button';
import { Fragment, useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useOwners } from '@/components/merch/scope';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingState, PageHeader, Panel } from '@/components/ui/panel';
import { NEWEST, OLDEST, SortBy } from '@/planner/sort-by';
import { WorkExcel } from '@/planner/work-excel';
import { LotAction, StepButtons } from '@/planner/lot-action';
import { LotLink } from '@/planner/lot-detail';
import { plannerHttp, errorMessage } from '@/services/http/client';
import { plannerRequest } from '@/services/http/http-errors';
import { cn, formatDate, formatNumber, todayISO } from '@/utils/format';

// Every department has its own workbook; All work downloads one for all of them.
const SIZE = 50, PICK = new Set(['lotmaking', 'labdip', 'closing', 'finishing']), KIND = queue => !queue || queue === 'review' ? 'work' : queue;
export { KIND as workbookOf };
const OWN = [['greige', 'lotmaking'], ['lab', 'labdip'], ['chemical', 'chemicals'], ['dyehouse', 'jet'], ['finishing', 'finishing']];
const DATES = [['week', 'Last 7 days and later'], ['today', 'Today'], ['date', 'One date'], ['range', 'Date range'], ['all', 'All dates']];
const shift = (iso, days) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
export function workDates(when, from, to, today = todayISO()) {
  if (when === 'today') return [today, today];
  if (when === 'date') return [from || today, from || today];
  if (when === 'range') return from && to && from > to ? [to, from] : [from, to];
  return when === 'all' ? ['', ''] : [shift(today, -7), ''];
}
// Each department opens on its own work; planning and management see all of it.
export const ownQueue = roles => { const mine = OWN.filter(([role]) => roles?.includes(role)); return mine.length === 1 && !roles.includes('admin') ? mine[0][1] : ''; };

const upload = (url, file) => plannerRequest(url, { method: 'POST', body: file, headers: { 'x-jki': '1', 'content-type': 'application/octet-stream' } });
const MATERIAL = { 'Stock available': 'text-success', 'Stock short': 'text-danger', 'Not in stock report': 'text-accent' };

function WorkRow({ lot, queue, picked, onPick, canPick, onAct }) {
  return <li className="grid gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1.3fr)_auto] md:items-center">
    <div className="flex min-w-0 gap-3">{canPick && <input type="checkbox" className="mt-1 size-4 shrink-0" checked={picked} aria-label={'Select ' + lot.ref} onChange={event => onPick(lot, event.target.checked)}/>}
      <div className="min-w-0"><LotLink day={lot.day} lotRef={lot.ref} className="font-semibold text-primary hover:underline"/><p className="text-xs text-muted-foreground">{[lot.mc, lot.batch && 'Batch ' + lot.batch, formatDate(lot.plan)].filter(Boolean).join(' · ')}{lot.late && <span className="ml-1.5 font-medium text-danger">Late</span>}</p>
        <p className="text-xs text-muted-foreground">Manual Lot No. {lot.manualLot}{(lot.jobCards?.length || lot.manualCard) ? ' · Job Card ' + [...(lot.jobCards || []),lot.manualCard].filter(Boolean).join(', ') : ''}</p></div></div>
    <div className="min-w-0 text-sm"><p className="truncate font-medium" title={lot.colour}>{lot.colour}</p><p className="truncate text-muted-foreground" title={lot.fabric}>{lot.fabric}</p><p className="truncate text-xs text-muted-foreground" title={lot.ids}>{[lot.dyedKg ? `${formatNumber(lot.dyedKg, 1)} of ${formatNumber(lot.kg, 1)} KG dyed` : formatNumber(lot.kg, 1) + ' KG', lot.cust, lot.ids].filter(Boolean).join(' · ')}</p></div>
    <div className="min-w-0 text-sm"><p className="font-medium">{lot.state.label}</p><p className="text-muted-foreground">{formatNumber(lot.pendingKg, 1)} KG pending</p><p className="text-muted-foreground">Next: {(queue && lot.steps.find(step => step.queue === queue) || lot.step).text}</p>{lot.material && <p className={cn('text-xs', MATERIAL[lot.material])}>{lot.material}</p>}</div>
    <StepButtons lot={lot} steps={lot.steps} queue={queue} onAct={onAct}/>
  </li>;
}

export default function WorkPage() {
  const { user } = useAuth(), { owners } = useOwners(), search = useUrlSearch(), { params, update, page } = search, when = params.get('when') || 'week', own = ownQueue(user?.roles), queue = params.get('queue') ?? own;
  const [from, to] = workDates(when, params.get('from') || '', params.get('to') || ''), [picked, setPicked] = useState(new Map()), [busy, setBusy] = useState(false), [acting, setActing] = useState(null);
  const filters = new URLSearchParams([['from', from], ['to', to], ['q', search.search], ['mc', params.get('mc')], ['cust', params.get('cust')], ['state', params.get('state')], ['sort', params.get('sort')], ['owners', owners === 'all' ? '' : owners]].filter(([, value]) => value));
  const wanted = queue === 'every' ? '' : queue, key = filters + '|' + wanted;
  const read = useQuery({ queryKey: ['work-queue', key, page], placeholderData: keepPreviousData, staleTime: 15_000, refetchInterval: 60_000,
    queryFn: async ({ signal }) => (await plannerHttp.get('/work-queue?' + new URLSearchParams([...filters, ['queue', wanted], ['choices', '1'], ['limit', SIZE], ['offset', (page - 1) * SIZE]]), { signal })).data });
  useEffect(() => setPicked(new Map()), [key]);
  const data = read.data, pages = Math.max(1, Math.ceil((data?.total || 0) / SIZE)), choose = values => update({ page: null, ...values });
  const bulk = { lotmaking: ['made', 'Mark made'], labdip: ['labok', 'Mark lab dip OK'] }[wanted], canPick = PICK.has(wanted) && data?.rows.some(lot => lot.steps.some(step => step.queue === wanted && step.can));
  const pick = (lot, on) => setPicked(old => { const next = new Map(old); if (on) next.set(lot.day + '|' + lot.ref.toUpperCase(), lot); else next.delete(lot.day + '|' + lot.ref.toUpperCase()); return next; });
  async function saveMany() {
    setBusy(true);
    const result = await plannerRequest('/api/work-queue/bulk', { method: 'POST', headers: { 'x-jki': '1', 'content-type': 'application/json' }, body: JSON.stringify({ act: bulk[0], lots: [...picked.values()].map(({ day, ref }) => ({ day, ref })) }) });
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    if (result.saved) toast.success(`${result.saved} lot${result.saved === 1 ? '' : 's'} saved.`);
    result.failed.slice(0, 5).forEach(lot => toast.error(`${lot.ref}: ${lot.error}`));
    setPicked(new Map()); void read.refetch();
  }
  const excel = new URLSearchParams(filters), grouped = !params.get('sort'), names = Object.fromEntries((data?.periods || []).map(({ id, label }) => [id, label]));
  if (wanted) excel.set('queue', wanted);
  if (picked.size) excel.set('lots', [...picked.keys()].join(','));
  return <>
    <PageHeader title="Work to do"/>
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Department">{[['', 'All work'], ...(data?.queues || [])].map(([id, label]) => { const on = wanted === id; return <button key={id} type="button" aria-pressed={on} ref={on ? node => { if (node) node.parentNode.scrollLeft = node.offsetLeft - node.parentNode.offsetLeft - 60; } : undefined} onClick={() => choose({ queue: id || (own ? 'every' : null) })}
      className={cn('flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium', on ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface hover:border-primary')}>{label}<span className="tabular-nums font-semibold">{data ? formatNumber(data.counts[id || 'all']) : '—'}</span></button>; })}</div>
    <Panel>
      <div className="grid grid-cols-2 items-center gap-2 border-b border-border p-3 sm:flex sm:flex-wrap max-sm:[&>*]:w-full max-sm:[&>*]:max-w-none">
        <div className="flex min-w-60 flex-1 gap-2 max-sm:col-span-2"><div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/><Input type="search" className="pl-9" aria-label="Search the work" placeholder="Lot, order, Job Card, customer, fabric, colour" value={search.draft} onChange={event => search.setDraft(event.target.value)}/></div><ScanButton onScan={search.setDraft}/></div>
        <Select aria-label="Dates" className="w-auto" value={when} onChange={event => choose({ when: event.target.value === 'week' ? null : event.target.value, from: null, to: null })}>{DATES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select>
        {['date', 'range'].includes(when) && <Input type="date" className="w-auto" aria-label={when === 'date' ? 'Date' : 'From'} value={params.get('from') || ''} onChange={event => choose({ from: event.target.value })}/>}
        {when === 'range' && <Input type="date" className="w-auto" aria-label="To" value={params.get('to') || ''} onChange={event => choose({ to: event.target.value })}/>}
        <Select aria-label="Machine" className="w-auto" value={params.get('mc') || ''} onChange={event => choose({ mc: event.target.value })}><option value="">All machines</option>{(data?.choices?.machines || []).map(name => <option key={name}>{name}</option>)}</Select>
        <Select aria-label="Customer" className="w-auto max-w-44" value={params.get('cust') || ''} onChange={event => choose({ cust: event.target.value })}><option value="">All customers</option>{(data?.choices?.customers || []).map(name => <option key={name}>{name}</option>)}</Select>
        <Select aria-label="Status" className="w-auto max-w-52" value={params.get('state') || ''} onChange={event => choose({ state: event.target.value })}><option value="">All statuses</option>
          <optgroup label="By date">{(data?.periods || []).map(({ id, label, n }) => <option key={id} value={id}>{label} ({n})</option>)}</optgroup><optgroup label="Production status">{(data?.statuses || []).map(({ id, label, n }) => <option key={id} value={id}>{label} ({n})</option>)}</optgroup></Select>
        <SortBy className="nc-control nc-select h-10 rounded-lg bg-surface px-3 pr-9 text-sm" value={params.get('sort') || ''} dated={[OLDEST, NEWEST]} keys={['mc', 'cust', 'fabric', 'colour', 'kg', 'status']} names={{ kg: 'KG', status: 'Next step' }} onChange={sort => choose({ sort })}/>
        {data?.excel && <WorkExcel canEdit button="inline-flex h-10 items-center whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:border-primary" kind={KIND(wanted)} filters={excel} report upload={upload} onSaved={read.refetch} picked={picked.size}/>}
      </div>
      {picked.size > 0 && <div className="flex flex-wrap items-center gap-3 border-b border-border bg-primary-soft px-4 py-2 text-sm"><strong>{picked.size} selected</strong>{bulk && <Button size="sm" loading={busy} onClick={saveMany}>{bulk[1]}</Button>}<Button size="sm" variant="ghost" onClick={() => setPicked(new Map())}>Clear</Button></div>}
      {read.isPending ? <LoadingState/> : read.isError && !data ? <ErrorState message={errorMessage(read.error)} onRetry={read.refetch}/> : data.rows.length === 0 ? <EmptyState title="Nothing to do here" description={data.earlier ? `${data.earlier} older lots are still open.` : 'No open lot matches these filters.'} action={data.earlier > 0 && <Button variant="outline" size="sm" onClick={() => choose({ when: 'all' })}>Show older lots</Button>}/>
        : <ul className="divide-y divide-border" aria-busy={read.isPlaceholderData} aria-label="Open lots">{data.rows.map((lot, n) => <Fragment key={lot.day + lot.ref}>{grouped && (!n || data.rows[n - 1].period !== lot.period) && <li className="bg-muted px-4 py-1.5 text-xs font-semibold">{names[lot.period]}<span className="ml-2 font-normal text-muted-foreground">{formatNumber(data.periods.find(({ id }) => id === lot.period)?.n)} lots{lot.period === 'old' && '. Only a record is missing. They stop no work.'}</span></li>}<WorkRow lot={lot} queue={wanted} canPick={canPick} onAct={(row, act) => setActing({ lot: row, act })} picked={picked.has(lot.day + '|' + lot.ref.toUpperCase())} onPick={pick}/></Fragment>)}</ul>}
      {data?.total > 0 && <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2 text-sm text-muted-foreground"><span className="grow">{(page - 1) * SIZE + 1}–{Math.min(data.total, page * SIZE)} of {formatNumber(data.total)} lots · {formatNumber(data.pendingKg, 0)} KG pending{data.earlier > 0 && <> · <button type="button" className="text-primary hover:underline" onClick={() => choose({ when: 'all' })}>{formatNumber(data.earlier)} older open lots</button></>}</span>
        {pages > 1 && <><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => search.setPage(page - 1)}>Previous</Button><span>{page} / {pages}</span><Button size="sm" variant="outline" disabled={page >= pages} onClick={() => search.setPage(page + 1)}>Next</Button></>}</div>}
    </Panel>
    {acting && <LotAction key={acting.lot.day + acting.lot.ref + acting.act} lot={acting.lot} act={acting.act} onSaved={() => void read.refetch()} onClose={() => setActing(null)}/>}
  </>;
}

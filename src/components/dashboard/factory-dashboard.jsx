// The management dashboard. One request brings every figure (/api/insights); each figure opens the working screen with the same filters.
import { Suspense, useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Download } from 'lucide-react';
import { lazy } from '@/utils/lazy-page';
import { useAuth } from '@/hooks/useAuth';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { Section } from '@/components/ui/error-boundary';
import { ErrorState, LoadingState, PageHeader, Panel, PanelHeader } from '@/components/ui/panel';
import { errorMessage, http, plannerHttp } from '@/services/http/client';
import { plannerHref } from '@/planner/navigation';
import { cn, formatDate, formatNumber, todayISO } from '@/utils/format';
import { isCalendarDate } from '@/utils/plant-date';
import { TREND } from './trend-series';
import { StatusFilter } from '@/planner/status-filter';
import { CLOSING_FILTERS } from '@/constants/closing-status';

const TrendChart = lazy(() => import('./trend-chart'));
const FILTERS = ['mc', 'cust', 'merch', 'brand', 'kind', 'flow', 'status', 'fabric', 'colour'], KEYS = ['period', 'from', 'to', ...FILTERS], KEPT = 'nath:dashboard-filters';
const PERIODS = [['today', 'Today'], ['yesterday', 'Yesterday'], ['date', 'Selected date'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'Current month'], ['last-month', 'Previous month'], ['custom', 'Custom range'], ['all', 'All dates']];
const STATUSES = CLOSING_FILTERS.slice(1);
const kg = value => value == null ? '—' : formatNumber(value, 0) + ' KG', percent = value => value == null ? '—' : Math.round(value * 100) + '%';
const shift = (iso, days) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
// A date that is still being typed (year 0002) or does not exist counts as not chosen.
const realDate = value => isCalendarDate(value) && value >= '2000-01-01' ? value : '';
export function periodDates(period, from, to, today = todayISO()) {
  const first = today.slice(0, 8) + '01';
  switch (period) {
    case 'today': return [today, today];
    case 'yesterday': return [shift(today, -1), shift(today, -1)];
    case 'date': return [from || today, from || today];
    case '7': case '30': return [shift(today, 1 - Number(period)), today];
    case 'last-month': return [shift(first, -1).slice(0, 8) + '01', shift(first, -1)];
    case 'custom': return from > (to || today) ? [to || today, from] : [from, to || today]; // the two dates in either order
    case 'all': return ['', ''];
    default: return [first, today];
  }
}
// The floor starts with yesterday's production; planning and management with the month.
const startPeriod = roles => roles?.length && roles.every(role => ['greige', 'dyehouse', 'finishing', 'lab', 'jobcard'].includes(role)) ? 'yesterday' : 'month';

function useFilters(roles) {
  const [params, update] = useWorkspaceQuery();
  const set = values => update(values);
  // The filters come back when the dashboard is opened again from the menu.
  useEffect(() => { if (!KEYS.some(key => params.get(key))) { const kept = new URLSearchParams(sessionStorage.getItem(KEPT) || ''); if (kept.size) update(Object.fromEntries(kept)); } }, []);
  useEffect(() => { sessionStorage.setItem(KEPT, new URLSearchParams(KEYS.map(key => [key, params.get(key)]).filter(([, value]) => value)).toString()); }, [params]);
  const period = params.get('period') || startPeriod(roles), [from, to] = periodDates(period, realDate(params.get('from')), realDate(params.get('to')));
  return { params, set, period, from, to, active: FILTERS.filter(key => params.get(key)) };
}

// Dispatch has its own report: the same totals as the Dispatch page. It has no machine, department or closing, so it is shown without those filters only.
function useDispatch(from, to, enabled) {
  const read = useQuery({ queryKey: ['dashboard-dispatch', from, to], enabled, staleTime: 60_000, retry: false, placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => (await http.get('/workspaces/sources/dispatch', { params: { ...(from ? { from } : {}), ...(to ? { to } : {}), limit: 1 }, signal })).data.data });
  return enabled && read.data ? { lines: read.data.pagination?.totalEntries ?? 0, totals: read.data.totals || [] } : null;
}

function FilterBar({ filters, choices, exportHref }) {
  const { params, set, period, active } = filters, [more, setMore] = useState(false);
  const pick = (name, label, options) => <Select aria-label={label} className="w-auto max-w-52" value={params.get(name) || ''} onChange={event => set({ [name]: event.target.value })}><option value="">{label}</option>{options.map(option => { const [value, text] = Array.isArray(option) ? option : [option, option]; return <option key={value} value={value}>{text}</option>; })}</Select>;
  return <Panel className="flex flex-wrap items-center gap-2 p-3" aria-label="Dashboard filters">
    <Select aria-label="Period" className="w-auto font-medium" value={period} onChange={event => set({ period: event.target.value, ...(['custom', 'date'].includes(event.target.value) ? { from: filters.from, to: event.target.value === 'custom' ? filters.to : '' } : { from: '', to: '' }) })}>{PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
    {['custom', 'date'].includes(period) && <Input type="date" aria-label={period === 'date' ? 'Date' : 'From'} className="w-auto" max={todayISO()} value={params.get('from') || ''} onChange={event => event.target.validity.valid && set({ from: event.target.value })}/>}
    {period === 'custom' && <Input type="date" aria-label="To" className="w-auto" min={params.get('from') || undefined} max={todayISO()} value={params.get('to') || ''} onChange={event => event.target.validity.valid && set({ to: event.target.value })}/>}
    {pick('mc', 'All machines', choices?.machines || [])}{pick('cust', 'All customers', choices?.customers || [])}{pick('kind', 'Upper, Backer, Jobwork', Object.entries(choices?.kinds || {}))}
    {(more || ['merch', 'brand', 'flow', 'status', 'fabric', 'colour'].some(key => params.get(key))) && <>
      {pick('merch', 'All merchandisers', choices?.merchandisers || [])}{pick('brand', 'All brands', choices?.brands || [])}{pick('flow', 'All departments', choices?.flow || [])}<StatusFilter value={params.get('status')||''} onChange={status=>set({status})}/>
      {['fabric', 'colour'].map(name => <Input key={name + (params.get(name) || '')} type="search" className="w-36" aria-label={name} placeholder={name === 'fabric' ? 'Fabric' : 'Colour'} defaultValue={params.get(name) || ''} onBlur={event => set({ [name]: event.target.value.trim() })} onKeyDown={event => event.key === 'Enter' && set({ [name]: event.currentTarget.value.trim() })}/>)}</>}
    <Button variant="ghost" size="sm" aria-expanded={more} onClick={() => setMore(open => !open)}>{more ? 'Fewer filters' : 'More filters'}</Button>
    {active.length > 0 && <Button variant="ghost" size="sm" onClick={() => set(Object.fromEntries(FILTERS.map(key => [key, ''])))}>Clear {active.length}</Button>}
    <a href={exportHref} download className="ml-auto inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:border-primary"><Download className="size-4" aria-hidden="true"/>Download Report</a>
  </Panel>;
}

// A headline with its parts. Every number that has records behind it is a link.
const Figure = ({ label, value, sub, to, big }) => <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt>
  <dd className={cn('break-words font-semibold tabular-nums', big ? 'text-xl' : 'text-sm')}>{to ? <ContextLink to={to} className="hover:text-primary hover:underline">{value}</ContextLink> : value}{sub && <span className="block text-xs font-normal text-muted-foreground">{sub}</span>}</dd></div>;
const Group = ({ title, note, figures, lead }) => <Panel className="p-4"><h2 className="font-semibold">{title}</h2>{note && <p className="text-xs text-muted-foreground">{note}</p>}
  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">{figures.filter(Boolean).map(([label, value, to, sub], n) => <Figure key={label} label={label} value={value} to={to} sub={sub} big={n < (lead ?? 2)}/>)}</dl></Panel>;
const change = (now, before) => before > 0 ? `${now >= before ? '+' : '−'}${Math.abs(Math.round((now - before) / before * 100))}% on the period before` : '';

const Bar = ({ share }) => <span className="block h-1.5 w-full rounded-full bg-muted" aria-hidden="true"><span className="block h-full rounded-full" style={{ width: Math.min(100, Math.max(0, share * 100)) + '%', background: '#257de0' }}/></span>;
const attentionHref = row => plannerHref(row.page) + (Object.keys(row.query).length ? '?' + new URLSearchParams(row.query) : '');
function Attention({ rows }) {
  const now = rows.filter(row => !row.old), old = rows.filter(row => row.old);
  const list = items => <ul className="divide-y divide-border text-sm">{items.map(row => <li key={row.text}><ContextLink to={attentionHref(row)} className="group flex items-center gap-3 py-2"><strong className="min-w-10 text-right tabular-nums">{formatNumber(row.n)}</strong><span className="min-w-0 grow">{row.text}</span><span className="flex shrink-0 items-center gap-1 font-medium text-primary group-hover:underline">{row.action}<ChevronRight className="size-4" aria-hidden="true"/></span></ContextLink></li>)}</ul>;
  return <Panel className="h-full p-4"><h2 className="font-semibold">Needs attention</h2>{now.length ? list(now) : <p className="mt-2 text-sm text-muted-foreground">Nothing needs a decision.</p>}
    {old.length > 0 && <details className="mt-2 border-t border-border pt-2 text-sm"><summary className="cursor-pointer text-muted-foreground">Old records to complete ({formatNumber(old.reduce((sum, row) => sum + row.n, 0))}). They stop no work.</summary>{list(old)}</details>}</Panel>;
}

// The open lots by department, in the order of the work. The bar compares KG; the oldest plan date shows where lots wait.
function Lifecycle({ rows, link }) {
  const top = Math.max(1, ...rows.map(row => row.kg)), most = rows.filter(row => row.id !== 'stopped' && row.lots).sort((a, b) => b.kg - a.kg)[0];
  return <Panel className="p-4"><div className="flex flex-wrap items-baseline gap-x-3"><h2 className="font-semibold">Where the open lots are</h2>{most && <p className="text-sm text-muted-foreground">Most KG waits in {most.label.toLowerCase()}.</p>}</div>
    <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{rows.map(row => <li key={row.id}><ContextLink to={link({ flow: row.id })} className="block h-full rounded-lg border border-border px-3 py-2 hover:border-primary"><span className="text-xs text-muted-foreground">{row.label}</span><strong className="block text-lg tabular-nums">{formatNumber(row.lots)} <span className="text-xs font-normal text-muted-foreground">{row.lots === 1 ? 'lot' : 'lots'}</span></strong><Bar share={row.kg / top}/><span className="mt-1 block text-xs text-muted-foreground">{row.lots ? kg(row.kg) + (row.oldest ? ' · oldest ' + formatDate(row.oldest) : '') : 'No lot'}</span></ContextLink></li>)}</ul></Panel>;
}
// What the plan of each coming day can run. The numbers beside the bar say the same as its colours.
const READY = [['ready', 'Ready', '#0b7a53', 'ready'], ['short', 'Stock short', '#e8811a', 'short'], ['unlisted', 'Not in U‑2', '#7a5cd6', 'unmapped']];
function NextDays({ data }) {
  const rows = data.upcoming, top = Math.max(1, ...rows.map(row => row.kg)), loaded = rows.some(row => row.load != null), at = (row, show) => plannerHref('machine/' + 'd' + row.day) + (show ? '?show=' + show : '');
  return <Panel className="h-full p-4"><div className="flex flex-wrap items-baseline gap-x-3"><h2 className="font-semibold">Plan of the next days</h2><p className="text-xs text-muted-foreground">Draft plan, not issued. U‑2 stock of {data.stock.u2Date || 'no report'}.</p></div>
    {rows.length ? <div className="mt-2 overflow-x-auto"><table className="w-full text-right text-sm tabular-nums"><thead className="text-xs text-muted-foreground"><tr><th scope="col" className="py-1 text-left font-medium">Date</th><th scope="col" className="w-1/4 px-2 text-left font-medium">Planned KG</th>{loaded && <th scope="col" className="px-1 font-medium">Load</th>}
      {READY.map(([key, label, colour]) => <th key={key} scope="col" className="px-1 font-medium"><span className="mr-1 inline-block size-2 rounded-sm" style={{ background: colour }} aria-hidden="true"/>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.day} className="border-t border-border"><th scope="row" className="whitespace-nowrap py-1.5 text-left font-medium"><ContextLink to={at(row)} className="hover:text-primary hover:underline">{formatDate(row.date).slice(0, 5)}</ContextLink></th>
        <td className="px-2 text-left" title={READY.map(([key, label]) => `${label} ${kg(row[key].kg)}`).join(', ')}><span className="flex h-2 gap-0.5" style={{ width: Math.max(4, row.kg / top * 100) + '%' }} aria-hidden="true">{READY.filter(([key]) => row[key].kg > 0).map(([key, , colour]) => <span key={key} className="h-full rounded-sm" style={{ flex: row[key].kg, background: colour }}/>)}</span><span className="text-xs text-muted-foreground">{formatNumber(row.kg, 0)}</span></td>
        {loaded && <td className="px-1">{percent(row.load)}</td>}{READY.map(([key, , , show]) => <td key={key} className="px-1">{row[key].lots ? <ContextLink to={at(row, show)} aria-label={`${row[key].lots} lots`} className="hover:text-primary hover:underline">{formatNumber(row[key].lots)}</ContextLink> : '—'}</td>)}</tr>)}</tbody></table>
      <p className="mt-2 text-xs text-muted-foreground">Lots by stock.{loaded && ' Load is planned KG against the machine capacity of the day.'} <ContextLink to={plannerHref('lots')} className="text-primary hover:underline">Whole plan: {formatNumber(data.planning.planned)} lots, {kg(data.planning.plannedKg)}</ContextLink></p></div> : <p className="mt-2 text-sm text-muted-foreground">No open plan date.</p>}</Panel>;
}
const Band = ({ title, note, children }) => <section className="grid gap-4" aria-label={title}><div className="mt-2 flex flex-wrap items-baseline gap-x-3"><h2 className="text-lg font-semibold tracking-tight">{title}</h2><p className="text-sm text-muted-foreground">{note}</p></div>{children}</section>;

function Trend({ data }) {
  const [measure, setMeasure] = useState('Kg'), unit = { day: 'day', week: 'week', month: 'month' }[data.period.unit];
  return <Panel><PanelHeader title={'Production by ' + unit} description="Issued by plan date, dyed by dyeing date, finished by finishing date" actions={<Select aria-label="Measure" className="w-auto" value={measure} onChange={event => setMeasure(event.target.value)}><option value="Kg">KG</option><option value="Lots">Lots</option></Select>}/>
    <Section name="The chart"><Suspense fallback={<p className="p-4 text-sm text-muted-foreground">Loading chart…</p>}><TrendChart rows={data.trend} unit={data.period.unit} measure={measure}/></Suspense></Section>
    <details className="border-t border-border px-4 py-2 text-xs"><summary className="cursor-pointer font-medium">Figures as a table</summary><div className="max-h-72 overflow-auto"><table className="mt-2 w-full text-right tabular-nums"><thead><tr><th scope="col" className="text-left">{unit === 'day' ? 'Date' : 'From'}</th>{TREND.flatMap(([key, label]) => [<th key={key + 'l'} scope="col">{label} lots</th>, <th key={key + 'k'} scope="col">{label} KG</th>])}</tr></thead>
      <tbody>{data.trend.map(row => <tr key={row.day} className="border-t border-border"><th scope="row" className="py-1 text-left font-normal">{formatDate(row.date)}</th>{TREND.flatMap(([key]) => [<td key={key + 'l'}>{row[key + 'Lots']}</td>, <td key={key + 'k'}>{formatNumber(row[key + 'Kg'], 0)}</td>])}</tr>)}</tbody></table></div></details></Panel>;
}

function Shares({ data, link }) {
  const views = [['byCustomer', 'Customer'], ['byFabric', 'Fabric'], ['byShade', 'Shade'], ['byKind', 'Type']], [view, setView] = useState('byCustomer'), rows = data.dyeing[view], top = Math.max(1, ...rows.map(row => row.kg));
  return <Panel><PanelHeader title="Dyed KG" actions={<Select aria-label="Group by" className="w-auto" value={view} onChange={event => setView(event.target.value)}>{views.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select>}/>
    {rows.length ? <ul className="space-y-2.5 px-4 py-3 text-sm">{rows.map(row => <li key={row.name}><div className="flex justify-between gap-3">{view === 'byCustomer' || view === 'byFabric' ? <ContextLink className="min-w-0 truncate hover:text-primary hover:underline" to={link({ by: 'dyed', ...(view === 'byCustomer' && !row.name.startsWith('BACKER (') ? { cust: row.name } : { q: view === 'byFabric' ? row.name : 'BACKER' }) })}>{row.name}</ContextLink> : <span>{row.name}</span>}<span className="shrink-0 tabular-nums">{formatNumber(row.kg, 0)}</span></div><Bar share={row.kg / top}/></li>)}</ul> : <p className="p-4 text-sm text-muted-foreground">No dyed lot in this period.</p>}</Panel>;
}

function Machines({ data, link }) {
  const [sort, setSort] = useState(''), rows = data.machines.filter(row => row.active || row.lots).sort((a, b) => sort ? (b[sort] || 0) - (a[sort] || 0) : 0), timed = data.timed.lots > 0, down = rows.some(row => row.downDays);
  return <Panel><PanelHeader title="Machine performance" description={'Load is dyed KG against the capacity of the batches run.' + (timed ? '' : ' Running hours appear when batch start and end are recorded.')} actions={<Select aria-label="Sort machines" className="w-auto" value={sort} onChange={event => setSort(event.target.value)}><option value="">By machine</option><option value="kg">Most KG</option><option value="load">Highest load</option></Select>}/>
    <div className="max-h-[28rem] overflow-auto"><table className="w-full text-sm tabular-nums"><thead className="sticky top-0 bg-muted text-xs text-muted-foreground"><tr><th scope="col" className="px-4 py-2 text-left">Machine</th><th scope="col" className="px-2 text-right">Lots</th><th scope="col" className="px-2 text-right">KG</th><th scope="col" className="w-2/5 px-4 text-left">Load</th>{timed && <th scope="col" className="px-2 text-right">Hours</th>}{down && <th scope="col" className="px-4 text-right">Days down</th>}</tr></thead>
      <tbody className="divide-y divide-border">{rows.map(row => <tr key={row.mc}><th scope="row" className="px-4 py-1.5 text-left font-medium">{row.lots ? <ContextLink className="hover:text-primary hover:underline" to={link({ by: 'dyed', mc: row.mc })}>{row.mc}</ContextLink> : row.mc}</th><td className="px-2 text-right">{row.lots}</td><td className="px-2 text-right">{formatNumber(row.kg, 0)}</td>
        <td className="px-4">{row.load == null ? '—' : <span className="flex items-center gap-2"><span className="w-10 shrink-0">{percent(row.load)}</span><Bar share={row.load}/></span>}</td>{timed && <td className="px-2 text-right">{row.hours ?? '—'}</td>}{down && <td className="px-4 text-right">{row.downDays || ''}</td>}</tr>)}</tbody></table></div></Panel>;
}

export default function FactoryDashboard({ children, now, stations }) {
  const { user } = useAuth(), filters = useFilters(user?.roles), { params, from, to } = filters;
  const dispatch = useDispatch(from, to, !filters.active.length);
  const query = new URLSearchParams([['from', from], ['to', to], ...FILTERS.map(key => [key, params.get(key)])].filter(([, value]) => value)).toString();
  const read = useQuery({ queryKey: ['dashboard-insights', query], staleTime: 15_000, refetchInterval: 60_000, placeholderData: keepPreviousData, queryFn: async ({ signal }) => (await plannerHttp.get('/insights?' + query, { signal })).data });
  const choices = useQuery({ queryKey: ['dashboard-choices'], staleTime: 300_000, enabled: read.isSuccess, queryFn: async ({ signal }) => (await plannerHttp.get('/insights?choices=1&from=' + todayISO(), { signal })).data.choices });
  const data = read.data, screen = (page, values) => plannerHref(page) + '?' + new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  // The closing list has the same machine, customer and brand filters as this page.
  const same = Object.fromEntries(['mc', 'cust', 'brand', 'status'].map(key => [key, params.get(key)])), list = values => screen('closings/all', { ...same, from, to, ...values }), current = values => screen('closings/all', { ...same, ...values });
  const finished = screen('finishing', { status: 'finished', from, to, mc: same.mc, cust: same.cust });
  const orders = values => screen('orders', { customer: params.get('cust'), brand: params.get('brand'), ...values });
  const title = data?.period && (data.period.all ? 'All dates' : data.period.fromDate === data.period.toDate ? formatDate(data.period.fromDate) : formatDate(data.period.fromDate) + ' to ' + formatDate(data.period.toDate));
  return <>
    <PageHeader title="Production dashboard" description={title}/>
    <FilterBar filters={filters} choices={choices.data} exportHref={'/api/export/insights.xlsx?' + query}/>
    {read.isPending ? <LoadingState/> : read.isError && !data ? <ErrorState message={errorMessage(read.error)} onRetry={read.refetch}/> : data && <div className={cn('grid gap-4', read.isPlaceholderData && 'opacity-60')} aria-busy={read.isPlaceholderData}>
      <Section name="Headline figures" data={data}>{() => <Panel className="p-4"><dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 xl:grid-cols-5">
        <Figure big label="Issued" value={kg(data.planning.issuedKg)} to={list({})} sub={formatNumber(data.planning.issuedLots) + ' lots by plan date'}/>
        <Figure big label="Dyed" value={kg(data.dyeing.kg)} to={list({ by: 'dyed' })} sub={[formatNumber(data.dyeing.lots) + ' lots', data.previous && change(data.dyeing.kg, data.previous.dyedKg)].filter(Boolean).join(' · ')}/>
        <Figure big label="Finished" value={kg(data.finishing.finishedKg)} to={finished} sub={[formatNumber(data.finishing.finished) + ' lots', data.previous && change(data.finishing.finished, data.previous.finishedLots)].filter(Boolean).join(' · ')}/>
        <Figure big label="Closed of issued" value={percent(data.planning.completion)} to={list({ status: 'done,part' })} sub="Done and Part Done lots"/>
        <Figure big label="Dispatched" value={dispatch ? formatNumber(dispatch.lines) + ' lines' : '—'} to={dispatch && '/dispatch?' + new URLSearchParams([['from', from], ['to', to]].filter(([, value]) => value))} sub={dispatch ? dispatch.totals.filter(row => row.quantity > 0).map(row => `${formatNumber(row.quantity, 0)} ${row._id || 'without unit'}`).join(' · ') : filters.active.length ? 'Not available with these filters' : 'No dispatch report'}/>
      </dl></Panel>}</Section>
      <Band title="Right now" note="The position at this moment. The period does not change it.">
        <div className="grid gap-4 lg:grid-cols-2"><Section name="Needs attention" data={data}>{() => <Attention rows={data.attention}/>}</Section>
          <Section name="Plan of the next days" data={data}>{() => <NextDays data={data}/>}</Section></div>
        <Section name="Open lots by department" data={data}>{() => <Lifecycle rows={data.flow} link={current}/>}</Section>
        <div className="grid items-start gap-4 lg:grid-cols-2"><Section name="Greige stock" data={data}>{() => <Group title="Greige stock" note={'Balances now · U‑2 of ' + (data.stock.u2Date || 'no report') + ' · U‑3 of ' + (data.stock.u3Date || 'no report') + ', for information'} figures={[['Free in U‑2', kg(data.stock.u2?.availableKg), '/stock/greige?panel=commitments', data.stock.u2 ? `${kg(data.stock.u2.reportedKg)} reported, ${kg(data.stock.u2.reservedKg)} reserved` : ''], ['To arrange from U‑3', kg(data.stock.arrangeKg), plannerHref('machine'), data.stock.arrangeFabrics ? data.stock.arrangeFabrics + ' fabrics, whole plan' : ''],
          ['Lots short of stock', formatNumber(data.stock.short), plannerHref('lots') + '?state=short'], ['Lots not in the U‑2 report', formatNumber(data.stock.unlisted), plannerHref('lots') + '?state=unlisted']]}/>}</Section>
          <Section name="Orders" data={data}>{() => <Group title="Orders pending dyeing" figures={[['Pending orders', formatNumber(data.orders.pending), orders({}), kg(data.orders.pendingKg)], ['Overdue', formatNumber(data.orders.overdue), orders({ risk: 'OVERDUE' }), kg(data.orders.overdueKg)], ['Will be late', formatNumber(data.orders.late), orders({ risk: 'LATE' })], ['Delivery within 7 days', formatNumber(data.orders.due7)]]}/>}</Section></div>
        <div className="grid items-start gap-4 lg:grid-cols-2">{now}{children}</div>
      </Band>
      <Band title="Production in the period" note={title}>
        <Section name="Production trend" data={data}><Trend data={data}/></Section>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Section name="Closing" data={data}>{() => <Group title="Closing of the issued lots" note="Lots by plan date" lead={0} figures={[...STATUSES.filter(([key]) => ['done', 'part', 'blank'].includes(key) || data.planning[key]).map(([key, label]) => [label, formatNumber(data.planning[key]), list({ status: key })]), ['Dyed by the plan date', percent(data.planning.onTime), null, 'of ' + formatNumber(data.planning.dated) + ' dyed lots'], ['Dyed by the required date', percent(data.delivery.share), null, data.delivery.dated ? 'of ' + formatNumber(data.delivery.dated) + ' lots with a required date' : 'No required date recorded']]}/>}</Section>
          <Section name="Dyeing" data={data}>{() => <Group title="Dyeing" note="Lots by actual dyeing date" lead={0} figures={[['Machines used', formatNumber(data.dyeing.machines)], ['Average lot', data.dyeing.lots ? kg(data.dyeing.kg / data.dyeing.lots) : '—'], ['Shade not OK', formatNumber(data.quality.shadeNotOk)], ['Open re-dye requests now', formatNumber(data.quality.redyes), plannerHref('redye'), data.quality.redyes ? kg(data.quality.redyeKg) : '']]}/>}</Section>
          <Section name="Finishing" data={data}>{() => <Group title="Finishing" note="Lots by finishing date" lead={0} figures={[['Closed in the ERP', formatNumber(data.finishing.byErp)], ['Waiting now', formatNumber(data.finishing.ready), plannerHref('finishing'), data.finishing.ready ? kg(data.finishing.readyKg) : ''], ['Late now', formatNumber(data.finishing.late), plannerHref('finishing')]]}/>}</Section>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2"><Section name="Machine performance" data={data}><Machines data={data} link={list}/></Section><Section name="Dyed KG" data={data}><Shares data={data} link={list}/></Section></div>
        {stations?.({ from, to })}
      </Band>
    </div>}
  </>;
}

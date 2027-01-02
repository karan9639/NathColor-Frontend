import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/ui/panel';
import { dashboardService } from '@/services/dashboard.service';
import { errorMessage } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';

const kg = n => (n == null ? '—' : formatNumber(n) + ' KG');
const pct = n => (n == null ? '' : n + '%');
const excelDate = day => (day ? formatDate(new Date(Date.UTC(1899, 11, 30) + day * 86400000)) : '—');
const STATUS = { done: 'Done', part: 'Part done', notdone: 'Not done', hold: 'Hold', greige: 'Greige', labdip: 'Lab dip', shade: 'Re-dye', closed: 'Closed', other: 'Other reason', open: 'Open' };
const columns = [['issuedKg', 'Issued'], ['dyedKg', 'Dyed'], ['pendingDyeKg', 'Pending dyeing'], ['finishedKg', 'Finished'], ['pendingFinishKg', 'Pending finishing'], ['closedKg', 'Closed']];

function Figure({ label, value, detail }) {
  return <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold tabular-nums">{value}</dd>
    {detail && <dd className="text-xs text-muted-foreground tabular-nums">{detail}</dd>}
  </div>;
}

function Table({ caption, rows, first, firstLabel }) {
  if (!rows.length) return null;
  return <div className="overflow-x-auto">
    <table className="mt-2 w-full text-left text-xs tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead className="text-muted-foreground"><tr>
        <th scope="col" className="py-1 pr-2">{firstLabel}</th>
        <th scope="col" className="py-1 pr-2">Lots</th>
        {columns.map(([, label]) => <th key={label} scope="col" className="py-1 pr-2">{label}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-border">{rows.map(row => <tr key={first(row)}>
        <th scope="row" className="py-1 pr-2 font-medium">{first(row)}</th>
        <td className="py-1 pr-2">{row.lots ?? 1}</td>
        {columns.map(([key]) => <td key={key} className="py-1 pr-2">{formatNumber(row[key] || 0)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

// Lots issued on the chosen plan days and how far they have got, whenever they were dyed or finished.
export default function IssuedProgress({ from, to }) {
  const [open, setOpen] = useState(false);
  return <details className="rounded-xl border border-border bg-surface px-4 py-3" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">Issued plan vs actual</summary>
    {open && <Progress from={from} to={to} />}
  </details>;
}

function Progress({ from, to }) {
  const [view, setView] = useState('lots');
  const query = useQuery({ queryKey: ['dashboard-issued-progress', from, to], staleTime: 30_000,
    queryFn: ({ signal }) => dashboardService.issuedProgress({ signal, from, to }) });
  if (query.isPending) return <p className="p-4 text-sm text-muted-foreground" role="status">Loading issued plan progress…</p>;
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={query.refetch} />;
  const { totals, lots, orders, machines, redye } = query.data;
  if (!totals.lots) return <p className="p-4 text-sm text-muted-foreground">No plan was issued {from || to ? 'in this range' : 'today'}.</p>;
  const views = { lots: 'By lot', orders: 'By order', machines: 'By machine' };
  return <div className="mt-2 grid gap-3">
    <p className="text-xs text-muted-foreground text-pretty">Counted against the day each lot was issued. Carried-forward lots count for the lot they came from, and re-dye lots are shown apart, so no KG is counted twice.</p>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Figure label="Issued" value={kg(totals.issuedKg)} detail={totals.lots + ' lots'} />
      <Figure label="Dyed" value={kg(totals.dyedKg)} detail={pct(totals.dyedPct)} />
      <Figure label="Pending dyeing" value={kg(totals.pendingDyeKg)} detail={totals.holdKg ? kg(totals.holdKg) + ' on hold' : ''} />
      <Figure label="Finished" value={kg(totals.finishedKg)} detail={pct(totals.finishedPct)} />
      <Figure label="Pending finishing" value={kg(totals.pendingFinishKg)} />
      <Figure label="Closed / re-dye" value={kg(totals.closedKg)} detail={totals.redyeLots ? kg(totals.redyeKg) + ' re-dye, ' + totals.redyeLots + ' lots' : ''} />
    </dl>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Group progress">
      {Object.entries(views).map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
        className={'rounded-md border px-2 py-1 text-xs font-medium ' + (view === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:border-primary/40')}>{label}</button>)}
    </div>
    {view === 'lots' && <div className="overflow-x-auto">
      <table className="w-full text-left text-xs tabular-nums">
        <caption className="sr-only">Issued lots and their progress</caption>
        <thead className="text-muted-foreground"><tr>
          {['Issued', 'Lot', 'Customer', 'Orders', 'Machine', 'Status', ...columns.map(([, label]) => label)].map(label => <th key={label} scope="col" className="py-1 pr-2">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-border">{lots.map(row => <tr key={row.day + row.ref}>
          <td className="py-1 pr-2">{excelDate(row.day)}</td>
          <th scope="row" className="py-1 pr-2 font-medium">{row.ref}</th>
          <td className="py-1 pr-2">{row.cust || '—'}</td>
          <td className="py-1 pr-2">{row.orders || '—'}</td>
          <td className="py-1 pr-2">{row.machine || '—'}</td>
          <td className="py-1 pr-2">{STATUS[row.status] || row.status || 'Open'}</td>
          {columns.map(([key]) => <td key={key} className="py-1 pr-2">{formatNumber(row[key] || 0)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
    {view === 'orders' && <Table caption="Progress by order" rows={orders} first={r => r.key} firstLabel="Orders" />}
    {view === 'machines' && <Table caption="Progress by machine" rows={machines} first={r => r.key} firstLabel="Machine" />}
    {redye.length > 0 && <p className="text-xs text-muted-foreground">Re-dye lots in this range: {redye.map(r => r.ref + ' (' + kg(r.kg) + ', ' + (STATUS[r.status] || r.status) + ')').join(' · ')}</p>}
  </div>;
}

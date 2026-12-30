import {useOwners} from '@/components/merch/scope';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { productionService } from '@/services/production.service';
import { errorMessage } from '@/services/http/client';
import { cn, formatDate, formatNumber } from '@/utils/format';
import { DataTable } from '@/components/ui/data-table';
import { RecordLink } from '@/components/ui/record-link';
import { Badge, PageHeader } from '@/components/ui/panel';
const STAGE_ORDER = ['Not started', 'Dyes issued', 'In jet', 'In finishing', 'Re-dye', 'Finishing not recorded', 'Finished'];
const tones = {
    'Not started': 'neutral',
    'Dyes issued': 'warning',
    'In jet': 'primary',
    'In finishing': 'primary',
    'Re-dye': 'danger',
    Finished: 'success',
};
const columns = [
    { key: 'JOBCARDNO', label: 'Job card', render: (r) => <RecordLink kind="jobCard" id={r.JOBCARDNO}/> },
    { key: 'ORDERID', label: 'Order ID', render: (r) => <RecordLink kind="order" id={r.ORDERID}/> },
    { key: 'STAGE', label: 'Stage', sortValue: (r) => STAGE_ORDER.indexOf(r.STAGE), render: (r) => <Badge tone={tones[r.STAGE]}>{r.STAGE}</Badge> },
    { key: 'LIFECYCLE', label: 'Now' },
    { key: 'LOT', label: 'Lot' },
    { key: 'JOBCARDDATE', label: 'Opened', render: (r) => formatDate(r.JOBCARDDATE) },
    { key: 'CUSTOMERNAME', label: 'Customer', className: 'max-w-48 truncate' },
    { key: 'ITEMNAME', label: 'Fabric', className: 'max-w-56 truncate' },
    { key: 'COLOR', label: 'Color' },
    { key: 'KGS', label: 'Kg', align: 'right', render: (r) => formatNumber(r.KGS) },
    { key: 'ACTUAL_JET', label: 'Jet', render: (r) => r.ACTUAL_JET || r.JETLOADING_MACHINE || '—' },
    { key: 'HEATSETTING_MACHINE', label: 'HS stenter' },
    { key: 'FINISHING_MACHINE', label: 'Fin. stenter' },
];
export default function InProgressPage() {
    const {owners}=useOwners();
    const [active, setActive] = useState(null);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(50);
    const query = useQuery({
      queryKey:['production-stages',owners,page,limit,active],
      queryFn:({signal})=>productionService.productionStages({owners,page,limit,status:active||'ALL',signal}),
      refetchInterval:120_000,
      placeholderData:(previous)=>previous,
    });
    const rows = (query.data?.rows ?? []).map((r) => ({ ...r, LOT: (r.LOTS || []).map((l) => l.ref).join(', ') }));
    const counts = query.data?.summary ?? {};
    const pagination = query.data?.pagination ?? {currentPage:page,limit,totalEntries:0,totalPages:1};
    return (<>
      <PageHeader title="Dyeing In Progress" description="Open Job Card order lines by where their lot is now: scans, MES, dye-house closing and finishing."/>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Filter by stage">
        {STAGE_ORDER.map((s) => (<button key={s} type="button" aria-pressed={active === s} onClick={() => {setActive(a => a===s ? null : s);setPage(1);}} className={cn('rounded-lg border px-4 py-3 text-left transition-colors', active === s ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:bg-muted')}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s}</p>
            <p className={cn('tabular mt-1 text-xl font-semibold', active === s && 'text-primary')}>{query.isLoading || query.isError ? '—' : (counts[s]?.n ?? 0)}</p>
            <p className="tabular text-xs text-muted-foreground">{query.isLoading || query.isError ? '—' : formatNumber((counts[s]?.kg ?? 0), 0)} KG · order lines</p>
          </button>))}
      </div>
      <DataTable title="Dyeing production records" rows={rows} searchable={false} isFetching={query.isFetching} serverPagination={{pagination,disabled:query.isFetching,onPageChange:setPage,onPageSizeChange:(next)=>{setLimit(next);setPage(1);}}} columns={columns} description={active ? `Showing ${active}` : undefined} isLoading={query.isLoading} error={query.error ? errorMessage(query.error) : null} onRetry={() => query.refetch()} exportName="dyeing-in-progress"/>
    </>);
}

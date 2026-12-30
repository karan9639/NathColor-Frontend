import { useEntryRecord } from '@/hooks/use-entry-state';
import {useOwners} from '@/components/merch/scope';
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { ordersService } from "@/services/orders.service";
import { errorMessage } from "@/services/http/client";
import { retryReadOnce } from "@/services/http/retry";
import {
  formatCell,
  formatDate,
  formatNumber,
} from "@/utils/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader, Stat } from "@/components/ui/panel";
import { OrderDetailDialog } from "@/components/orders/order-detail-dialog";
import { ContextLink } from '@/components/ui/workspace-navigation';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { importHref, orderHref, SOURCE_REPORTS, sourceHref } from '@/constants/navigation';
import { useAuth } from '@/hooks/useAuth';
const orderBookColumns = [
  {
    key: "orderId",
    label: "Order",
    render: (r) => (
      r.orderId ? <ContextLink className="font-medium text-primary underline" to={orderHref(r.orderId)} onClick={event=>event.stopPropagation()}>{r.orderId}</ContextLink> : '—'
    ),
  },
  {
    key: "receivedDate",
    label: "Date",
    render: (r) => (r.receivedDate ? formatDate(r.receivedDate) : "—"),
  },
  { key: "customerName", label: "Customer", className: "max-w-56 truncate" },
  { key: "brandName", label: "Brand" },
  { key: "upperFabricName", label: "Fabric", className: "max-w-64 truncate" },
  { key: "upperColor", label: "Color" },
  {
    key: "quantity",
    label: "Ord qty",
    align: "right",
    render: (r) => formatNumber(r.quantity),
  },
  { key: "uom", label: "UOM" },
  { key: "refPO", label: "Customer PO" },
  {
    key: "storeType",
    label: "Store type",
    render: (r) => formatCell(r.storeType),
  },
];
export default function OrdersPage() {
  const {can}=useAuth();
  const {owners}=useOwners();
  const [params,update]=useWorkspaceQuery();
  const search=params.get('q')||'';
  const [draft,setDraft]=useState(search);
  const page=Math.max(1,Number(params.get('page'))||1);
  const limit=params.get('limit')==='all'?'all':Number(params.get('limit'))||50;
  const sortKey=params.get('sort'),sortDir=params.get('dir');
  const query=useQuery({
    queryKey:['order-book',owners,page,limit,search,sortKey,sortDir],
    queryFn:({signal})=>ordersService.fetchOrderBook(page,search,limit,sortKey?{key:sortKey,dir:sortDir}:null,signal,owners),
    staleTime:30_000,retry:retryReadOnce,
  });
  const [selected,setSelected]=useEntryRecord('orderbook:open',query.data?.rows,row=>row._id);
  const rows=query.data?.rows||[], pagination=query.data?.pagination, summary=query.data?.summary;
  useEffect(()=>setDraft(search),[search]);
  useEffect(()=>{
    if(pagination&&pagination.currentPage!==page) update({page:pagination.currentPage});
  },[pagination?.currentPage,page]);
  const submit=value=>{setSelected(null);update({q:value.trim(),page:null});};
  return (
    <>
      <PageHeader title="Order Book" actions={<div className="flex flex-wrap gap-3 text-sm">
        <ContextLink className="text-primary underline" to={sourceHref('orders-book')}>Source and import history</ContextLink>
        {can(SOURCE_REPORTS['orders-book']) && <ContextLink className="text-primary underline" to={importHref('orders-book')}>Upload Order Book</ContextLink>}
      </div>} />

      <form
        role="search"
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          submit(draft);
        }}
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <label htmlFor="order-search" className="sr-only">
            Search orders
          </label>
          <Input
            id="order-search"
            value={draft}
            onChange={(e) => {const next=e.target.value;setDraft(next);if(!next.trim())submit('');}}
            placeholder="e.g. RAYMOND NAVY PIQUE"
            className="h-11 pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Button
            type="submit"
            size="lg"
            className="flex-1 sm:flex-none"
            loading={query.isFetching}
          >
            Search
          </Button>
          {search && (
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                setDraft("");
                submit("");
              }}
            >
              <X aria-hidden="true" />
              Clear
            </Button>
          )}
        </div>
      </form>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="order lines"
            value={
              query.isLoading || query.isError || !summary
                ? "—"
                : formatNumber(summary.totalLines, 0)
            }
            hint="All ERP Order Book lines"
          />
          <Stat
            label="Ordered MTR "
            value={
              query.isLoading || query.isError || !summary
                ? "—"
                : formatNumber(summary.orderedMtr, 2)
            }
            hint="Only MTR/METER/METERS records"
          />
          <Stat
            label="Ordered KG "
            value={
              query.isLoading || query.isError || !summary
                ? "—"
                : formatNumber(summary.orderedKg, 2)
            }
            hint="Only KG/KGS records"
          />
          <Stat
            label="Other UOM lines"
            value={
              query.isLoading || query.isError || !summary
                ? "—"
                : formatNumber(summary.otherUomLines, 0)
            }
            hint="PRS/PAIRS and other units are never converted into KG/MTR"
          />
        </div>
      {summary?.byUom?.length > 0 && !query.isError && (
        <div
          className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
          aria-label="ERP ordered quantities by unit"
        >
          <span className="font-medium">All quantities by UOM:</span>
          {summary.byUom.map(({ uom, lines, quantity }) => (
            <span
              key={uom}
              className="rounded-md border border-border bg-surface px-2.5 py-1"
            >
              <strong className="text-foreground">
                {formatNumber(quantity, 2)} {uom}
              </strong>{" "}
              · {formatNumber(lines, 0)} lines
            </span>
          ))}
        </div>
      )}

      <DataTable
        title="Order book records"
        rows={rows}
        columns={orderBookColumns}
        searchable={false}
        isFetching={query.isFetching}
        serverPagination={{pagination,disabled:query.isFetching,onPageChange:next=>{setSelected(null);update({page:next});},
          onPageSizeChange:size=>{setSelected(null);update({limit:size,page:null});}}}
        serverSort={sortKey?{key:sortKey,dir:sortDir}:null}
        onServerSortChange={sort=>{setSelected(null);update({sort:sort?.key,dir:sort?.dir,page:null});}}
        isLoading={query.isLoading}
        error={query.error ? errorMessage(query.error) : null}
        onRetry={() => query.refetch()}
        exportName="all-orders"
        description={
          search
            ? `Results for "${search}"`
            : "Click an order to see imported order facts and linked schedule/job cards"
        }
        onRowClick={setSelected}
        emptyDescription={
          search ? "Try fewer or different keywords." : undefined
        }
      />

      <OrderDetailDialog order={selected} onClose={() => setSelected(null)} />
    </>
  );
}

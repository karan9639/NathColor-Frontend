import { DataTable } from '@/components/ui/data-table';
import { OrderWorkspaceEvidence } from '@/components/orders/order-workspace-evidence';
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { ContextLink, WorkspaceBack } from '@/components/ui/workspace-navigation';
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { http, errorMessage } from "@/services/http/client";
import {
  PageHeader,
  Panel,
  PanelHeader,
  ErrorState,
  EmptyState,
} from "@/components/ui/panel";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber } from "@/utils/format";
import { orderHref, jobCardHref } from '@/constants/navigation';
import { formatErpOpening } from "@/utils/lot-timeline";
import { useAuth } from '@/hooks/useAuth';
import { readOrderHoldEligibility, saveOrderHold } from '@/services/order-holds.service';
import {
  ORDER_TRACKER_STAGES,
  getOrderLotEvents,
  orderLotStatus,
  readTrackerOrderId,
} from "@/utils/order-tracker";

const statusStyle = {
  Closed: "border-green-300 bg-green-50 text-green-800",
  Finished: "border-green-300 bg-green-50 text-green-800",
  "In production": "border-primary/30 bg-primary-soft text-primary",
  Open: "border-border bg-muted text-foreground",
};

function LotDetails({ lot }) {
  const events = useMemo(() => getOrderLotEvents(lot), [lot]);
  const recorded = new Set((lot.events || []).map((event) => event.stage));
  const fields = [
    ["ERP Order ID", lot.orderId],
    ["Job card", lot.jobCardNo],
    ["Manual lot", lot.manualLotNo],
    ["Fabric", lot.itemName],
    ["Customer", lot.customerName],
    ["Colour", lot.color],
    [
      "Allocated KG",
      lot.kgs == null ? "Not imported" : `${formatNumber(lot.kgs, 3)} KG`,
    ],
    ["Planner lot", (lot.issuedLots || []).map((l) => l.ref).join(", ")],
    ["Now", lot.stage],
    ["ERP job-card status", lot.erpStatus],
  ];
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-3 rounded-md bg-muted/50 p-3 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div className="min-w-0" key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm font-medium">
              {value === "" || value == null ? "—" : value}
            </dd>
          </div>
        ))}
      </dl>
      <section aria-label="Recorded timeline">
        <h3 className="mb-3 text-sm font-semibold">
          Recorded ERP / production timeline
        </h3>
        {events.length ? (
          <ol className="ml-2 border-l-2 border-border pl-5">
            {events.map((event) => (
              <li key={event.id} className="relative pb-5 last:pb-0">
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-1.5 size-3 rounded-full border-2 border-primary bg-surface"
                />
                <p className="text-sm font-medium">{event.label}</p>
                <p className="text-xs text-muted-foreground">{event.display}</p>
                {event.machine && (
                  <p className="text-xs text-muted-foreground">
                    Machine: {event.machine}
                  </p>
                )}
                {event.remarks && (
                  <p className="text-xs text-muted-foreground">
                    {event.remarks}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">
            No dated production activity has been imported for this lot.
          </p>
        )}
      </section>
      <div className="border-t border-border pt-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          No production record available for
        </p>
        <div className="flex flex-wrap gap-2">
          {ORDER_TRACKER_STAGES.filter((stage) => !recorded.has(stage.key)).map(
            (stage) => (
              <span
                key={stage.key}
                className="rounded-md border px-2 py-1 text-xs text-muted-foreground"
              >
                {stage.label}
              </span>
            ),
          )}
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Stage events are stored against the job-card number and may also appear
        under other ERP orders sharing the same job card. No missing step is
        assumed complete.
      </p>
    </div>
  );
}

export default function OrderTrackerPage() {
  const [params] = useSearchParams();
  const {orderId = ''} = useParams();
  const legacyId = readTrackerOrderId(params);
  if (!orderId && legacyId) return <Navigate replace to={orderHref(legacyId)}/>;
  return <OrderDetail key={orderId} orderId={orderId}/>;
}

function OrderHoldActions({orderId}) {
  const cache=useQueryClient();
  const ids=[orderId];
  const [open,setOpen]=useState(false);
  const [reason,setReason]=useState('');
  const eligibility=useQuery({queryKey:['order-hold-eligibility',ids],
    queryFn:({signal})=>readOrderHoldEligibility(ids,signal)});
  const change=useMutation({
    mutationFn:action=>saveOrderHold(ids,action,reason.trim()),
    onSuccess:()=>{
      setOpen(false);
      setReason('');
      for (const key of ['order-hold-eligibility','workspace-order','unified-orders','planning-overview','dashboard-overview']) {
        void cache.invalidateQueries({queryKey:[key]});
      }
    },
  });
  const allowed=eligibility.data?.[0];
  const onHold=allowed?.hold==='Already on hold.';
  const action=onHold?'release':'hold';
  const blocked=allowed?.[action];
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <Button size="sm" variant="outline" disabled={!allowed || Boolean(blocked) || change.isPending}
      title={blocked || undefined} onClick={()=>onHold?change.mutate('release'):setOpen(true)}>{onHold?'Release hold':'Hold order'}</Button>
    {blocked && <span className="text-muted-foreground">{blocked}</span>}
    {eligibility.isError && <span role="alert" className="text-danger">{errorMessage(eligibility.error)}</span>}
    {change.isError && !open && <span role="alert" className="text-danger">{errorMessage(change.error)}</span>}
    {change.isSuccess && <span role="status">{change.variables==='hold'?'Order placed on hold.':'Hold released.'} {change.data.planError}</span>}
    <Dialog title="Hold order" open={open} onOpenChange={next=>{if (!change.isPending) setOpen(next);}}>
      <form className="space-y-3" onSubmit={event=>{event.preventDefault();if(reason.trim()&&!change.isPending) change.mutate('hold');}}>
        <Field label="Reason for hold" htmlFor="order-hold-reason">
          <Input id="order-hold-reason" required value={reason} onChange={event=>setReason(event.target.value)}/>
        </Field>
        {change.isError && <ErrorState message={errorMessage(change.error)}/>}
        <Button type="submit" loading={change.isPending} disabled={!reason.trim()}>Save hold</Button>
      </form>
    </Dialog>
  </div>;
}

function OrderDetail({orderId}) {
  const navigate=useNavigate();
  const {can}=useAuth();
  const [draft, setDraft] = useState(orderId);
  const [selectedKey, setSelectedKey] = useState(null);

  useEffect(() => {
    setDraft(orderId);
    setSelectedKey(null);
  }, [orderId]);

  const query = useQuery({
    queryKey: ["workspace-order", orderId],
    enabled: Boolean(orderId),
    queryFn: async ({signal}) => {
      const response = await http.get(
        '/workspaces/orders/'+encodeURIComponent(orderId),{signal}
      );
      return response.data?.data ?? response.data;
    },
    retry: 1,
    staleTime: 30_000,
  });

  const info = query.data?.erp;
  const lots = info?.lots ?? [];
  const selected =
    lots.find(
      (lot, index) =>
        (lot.recordKey || `${lot.jobCardNo}:${lot.manualLotNo}:${index}`) ===
        selectedKey,
    ) ?? null;
  const submit = (event) => {
    event.preventDefault();
    const id = draft.trim();
    if (id) navigate(orderHref(id));
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title={orderId ? `Order ${orderId}` : "Track an order"}
        actions={orderId && <><WorkspaceBack fallback="/orders"/>{can({permission:'plan.manage'}) && query.isSuccess && <OrderHoldActions orderId={orderId}/>}</>}
      />
      {!orderId && <Panel>
        <form
          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
          onSubmit={submit}
        >
          <Field
            label="ERP Order ID"
            htmlFor="track-order"
            className="min-w-0 flex-1"
          >
            <Input
              id="track-order"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="e.g. 189904"
              autoComplete="off"
            />
          </Field>
          <Button type="submit" disabled={!draft.trim()}>
            Track order
          </Button>
        </form>
      </Panel>}
      {!orderId && (
        <EmptyState
          title="Enter an ERP Order ID"
          description="Or open an order in All Orders and choose View this order / lot tracker."
        />
      )}
      {orderId && query.isPending && (
        <Panel>
          <p className="p-4 text-sm text-muted-foreground" role="status">
            Loading imported order, schedules and lot events…
          </p>
        </Panel>
      )}
      {query.isError && (
        <ErrorState
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.data && <OrderWorkspaceEvidence orderId={orderId} data={query.data}/>}
      {info && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["ERP order lines", info.orders?.length ?? 0],
              [
                "Scheduled KG",
                info.schedules?.length
                  ? `${formatNumber(info.summary?.scheduledKgs, 3)} KG`
                  : "—",
              ],
              [
                "Job-carded KG",
                lots.length
                  ? `${formatNumber(info.summary?.jobCardedKgs, 3)} KG`
                  : "—",
              ],
              [
                "Schedule balance KG",
                info.schedules?.length
                  ? `${formatNumber(info.summary?.balanceKgs, 3)} KG`
                  : "—",
              ],
            ].map(([label, value]) => (
              <Panel key={label}>
                <div className="p-4">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 break-words text-lg font-semibold tabular-nums">
                    {value}
                  </p>
                </div>
              </Panel>
            ))}
          </div>
          <DataTable title="Original Order Book lines" rows={info.orders || []} searchable={false}
            columns={[{key:'orderNumber',label:'Order number'},{key:'customerName',label:'Customer'},{key:'brandName',label:'Brand'},
              {key:'itemName',label:'Item'},{key:'upperFabricName',label:'Fabric'},{key:'upperColor',label:'Colour'},
              {key:'upperGsm',label:'GSM'},{key:'quantity',label:'Original quantity'},{key:'uom',label:'Unit'},
              {key:'refPO',label:'Customer PO'},{key:'orderDate',label:'Order date',render:row=>formatDate(row.orderDate)},
              {key:'deliveryDate',label:'Delivery date',render:row=>formatDate(row.deliveryDate)}]}/>
          {!!info.dispatches?.length && <DataTable title="ERP Dispatch" rows={info.dispatches} searchable={false}
            columns={[{key:'date',label:'Invoice date',render:row=>formatDate(row.date)},{key:'quantity'},{key:'uom',label:'Unit'},
              {key:'jobCardNo',label:'Job Card',render:row=>row.jobCardNo?<ContextLink className="text-primary underline" to={jobCardHref(row.jobCardNo)}>{row.jobCardNo}</ContextLink>:'—'}]}/>}
          {!!info.unlinkedClosures?.length && <DataTable title="ERP closure evidence awaiting an allocation match" rows={info.unlinkedClosures} searchable={false}
            columns={[{key:'jobCardNo',label:'Job Card',render:row=>row.jobCardNo?<ContextLink className="text-primary underline" to={jobCardHref(row.jobCardNo)}>{row.jobCardNo}</ContextLink>:'—'},
              {key:'manualLotNo',label:'Manual lot'},{key:'closeDate',label:'Reported date',render:row=>formatDate(row.closeDate)},
              {key:'kgs',label:'Reported KG'},{key:'erpStatus',label:'ERP status'}]}/>}
          {info.summary?.scheduledKgs > 0 && info.summary.overAllocatedKgs > 0 && (
            <div
              role="alert"
              className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
            >
              ERP reconciliation required: imported job-card allocations exceed
              the unique scheduled quantity by{" "}
              {formatNumber(
                info.summary?.overAllocatedKgs || -info.summary?.balanceKgs,
                3,
              )}{" "}
              KG. Check the ERP schedule revision/allocation.
            </div>
          )}
          {info.orders?.some(
            (order) =>
              !["KGS", "KG"].includes(String(order.uom ?? "").toUpperCase()),
          ) && (
            <p className="rounded-md border border-border bg-surface p-3 text-sm text-muted-foreground">
              Order-book UOM:{" "}
              {[
                ...new Set(
                  info.orders.map((order) => order.uom || "UNSPECIFIED"),
                ),
              ].join(", ")}
              . Dyeing schedules and job-card allocations are expressed in KG.
              No automatic unit conversion has been applied.
            </p>
          )}
          <Panel>
            <PanelHeader
              title={`Order ${info.orderId} — job cards and lots`}
              description={`${lots.length} imported job-card allocation line(s) for this order. Select a lot to view its recorded timeline.`}
            />
            {!lots.length ? (
              <div className="p-5 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">
                  No Open Job Card imported for ERP Order {info.orderId}.
                </p>
                <p className="mt-1">
                  {info.schedules?.length
                    ? "A dyeing schedule is present, but no job-card allocation was imported."
                    : "No dyeing schedule or job-card allocation is imported yet."}{" "}
                  This does not prove stock shortage or production inactivity.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {lots.map((lot, index) => {
                  const key =
                    lot.recordKey ||
                    `${lot.jobCardNo}:${lot.manualLotNo}:${index}`;
                  const stages = new Set(
                    (lot.events ?? []).map((event) => event.stage),
                  );
                  const status = orderLotStatus(lot);
                  const opened = formatErpOpening({
                    JOBCARDDATE: lot.jobCardDate,
                    JOBCARDTIME: lot.jobCardTime,
                  });
                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => setSelectedKey(key)}
                      className="block w-full p-4 text-left transition-colors hover:bg-muted/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      aria-label={`View recorded timeline for Job Card ${lot.jobCardNo}, Lot ${lot.manualLotNo || "not supplied"}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-primary">
                            Job Card {lot.jobCardNo}
                          </p>
                          <p className="text-sm">
                            Lot {lot.manualLotNo || "Not supplied"} ·{" "}
                            {lot.kgs == null
                              ? "KG not imported"
                              : `${formatNumber(lot.kgs, 3)} KG`}
                          </p>
                          {lot.itemName && (
                            <p className="mt-1 text-sm text-muted-foreground">
                              {lot.itemName}
                            </p>
                          )}
                          {opened !== "—" && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Opened: {opened}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-1 text-xs font-medium ${statusStyle[status] || statusStyle.Open}`}
                          >
                            {status === "Closed" ? status : lot.stage || status}
                          </span>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {ORDER_TRACKER_STAGES.map((stage) => (
                          <span
                            key={stage.key}
                            className={`rounded border px-2 py-1 text-xs ${stages.has(stage.key) ? "border-green-300 bg-green-50 text-green-900" : "border-border text-muted-foreground"}`}
                            title={
                              stages.has(stage.key)
                                ? `${stage.label}: recorded`
                                : `${stage.label}: no record`
                            }
                          >
                            {stage.short} {stages.has(stage.key) ? "✓" : "—"}
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-xs font-medium text-primary">
                        View recorded lot timeline →
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>
        </>
      )}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedKey(null);
        }}
        title={`Job Card ${selected?.jobCardNo || "—"}`}
        description={`Lot ${selected?.manualLotNo || "—"} · ERP Order ${orderId}`}
        className="max-w-2xl"
      >
        {selected && <LotDetails lot={selected} />}
        {selected && <ContextLink className="mt-3 inline-block text-sm text-primary underline" to={jobCardHref(selected.jobCardNo)}>Open Job Card</ContextLink>}
      </Dialog>
    </div>
  );
}

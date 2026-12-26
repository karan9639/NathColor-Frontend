import { Suspense, useMemo, useState } from 'react';
import { lazy } from '@/utils/lazy-page';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { ContextLink, WorkspaceBack } from '@/components/ui/workspace-navigation';
import { useAuth } from '@/hooks/useAuth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { greigeStockService } from '@/services/greige-stock.service';
import { errorMessage, http, plannerHttp } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';
import { unifiedGreigeRows, filterGreigeRows, summarizeGreige } from '@/utils/unified-greige';
import { DataTable } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Badge, PageHeader, Panel, Stat } from '@/components/ui/panel';
import { GreigeWorkbook } from './greige-workbook.jsx';

const columns = [
  {key:'fabricName',label:'Fabric Name',render:r=><span className="font-medium">{r.fabricName}</span>},
  {key:'fabricId',label:'Fabric ID'},
  {key:'erpFabricName',label:'ERP Fabric Name'},
  {key:'unit',label:'Unit'},
  {key:'reportedBalance',label:'Reported balance',align:'right',render:r=>formatNumber(r.reportedBalance,3)},
  {key:'stockAsOf',label:'Report date',render:r=>r.stockAsOf?formatDate(r.stockAsOf):'Not recorded'},
  {key:'retainedStock',label:'Freshness',render:r=><Badge tone={r.retainedStock?'warning':'neutral'}>{r.retainedStock?'Kept from earlier report':r.stockAsOf?'Reported':'Date unknown'}</Badge>},
  {key:'uom',label:'UOM'},
  {key:'mapping',label:'Mapping',render:r=><Badge tone={r.mapping==='Unmapped'||r.mapping==='Review'?'warning':'success'}>{r.mapping}</Badge>},
];
const details = [['opening','Opening'],['receipt','Receipt'],['issue','Issue'],['closing','Closing']];
const rollColumns = [
  {key:'rollNo',label:'Roll No'},{key:'bookNo',label:'Book No'},
  {key:'bookDate',label:'Received',render:r=>r.bookDate?formatDate(r.bookDate):'—'},
  {key:'lotNo',label:'Lot No'},{key:'width',label:'Width',align:'right'},{key:'gsm',label:'GSM',align:'right'},
  {key:'machineNo',label:'Machine'},{key:'manufacturedOn',label:'Made',render:r=>r.manufacturedOn?formatDate(r.manufacturedOn):'—'},
  {key:'qtyKgs',label:'KG',align:'right',render:r=>formatNumber(r.qtyKgs,3)},
];
function U3Rolls({ row }) {
  const rolls=useQuery({queryKey:['greige-stock','u3-rolls',row._id],queryFn:({signal})=>greigeStockService.fetchU3Rolls(row._id,signal),staleTime:60_000});
  return <div className="col-span-2 border-t border-border pt-2">
    <DataTable title={`Rolls in stock (oldest receipt first)`} rows={rolls.data?.lines||[]} columns={rollColumns} isLoading={rolls.isPending} isFetching={rolls.isFetching}
      error={rolls.isError?errorMessage(rolls.error):null} onRetry={()=>rolls.refetch()} exportName={`u3-rolls-${row.itemName}`} emptyTitle="No roll lines for this item"/>
  </div>;
}
async function readUnit(unit,signal) {
  const result=await greigeStockService.fetchPage(unit,{limit:'all'},signal);
  if(result.pagination.hasNextPage||result.rows.length!==Number(result.pagination.totalEntries)) throw new Error(`Incomplete ${unit.toUpperCase()} stock response. Refresh to load the complete report.`);
  return result.rows;
}
const StockCommitments=lazy(()=>import('./commitments'));
export default function GreigeStockPage() {
  const [params]=useWorkspaceQuery();
  const commitments=params.get('panel')==='commitments';
  const back=<WorkspaceBack fallback="/stock/greige" label="Back"/>;
  return <div className="flex min-w-0 flex-col gap-4">
    <PageHeader title="Greige Stock" actions={<>{commitments&&back}<ContextLink className="text-sm font-medium text-primary hover:underline" to="/tools/fabric-mapping">Fabric Mapping</ContextLink></>}/>
    <nav aria-label="Greige views" className="flex flex-wrap gap-3 border-b border-border pb-2 text-sm">
      <ContextLink className="text-primary" to="/imports/data/greige-stock-u2?workbook=1">Workbook history</ContextLink>
      <ContextLink aria-current={!commitments?'page':undefined} className={!commitments?'font-semibold text-primary':'text-muted-foreground'} to="/stock/greige">Reported stock</ContextLink>
      <ContextLink aria-current={commitments?'page':undefined} className={commitments?'font-semibold text-primary':'text-muted-foreground'} to="/stock/greige?panel=commitments">U-2 availability and commitments</ContextLink>
    </nav>
    {commitments?<Suspense fallback={<p role="status">Loading stock commitments…</p>}><StockCommitments/></Suspense>:<ReportedStock/>}
  </div>;
}
function StoreMovement({fabric,identity}) {
  const {can}=useAuth(), qc=useQueryClient();
  const allowed=can({allowedRoles:['unit2']});
  const [saved,setSaved]=useState('');
  const path='/nath/store-movement';
  const query=useQuery({queryKey:['greige-stock','ledger',fabric,identity],enabled:allowed,retry:false,
    queryFn:async({signal})=>(await plannerHttp.get(path,{params:{fabric,identity},signal})).data.item});
  const save=useMutation({
    mutationFn:async body=>(await plannerHttp.post(path,body)).data,
    onSuccess:async data=>{
      setSaved(data.unchanged?'Ticket already recorded.':'Movement recorded.');
      await Promise.all([['greige-stock'],['planner-fabric-review'],['stock-commitments']].map(queryKey=>qc.invalidateQueries({queryKey})));
    },
  });
  if(!allowed)return null;
  if(query.isPending)return <p>Checking free stock…</p>;
  if(query.isError)return <p role="alert">{errorMessage(query.error)}</p>;
  const item=query.data;
  function submit(event) {
    event.preventDefault();
    if(save.isPending)return;
    const fields=Object.fromEntries(new FormData(event.currentTarget));
    setSaved('');
    save.mutate({...fields,kg:Number(fields.kg),confirmed:fields.confirmed==='on',fabric,
      identity:item.identity,snapshotId:item.snapshotId,revision:item.revision});
  }
  return <section className="mt-4 space-y-3 border-t border-border pt-3 text-sm">
    <h3 className="font-semibold">U-2 store · {formatNumber(item.availableKg,4)} KG free after reservations</h3>
    <details><summary className="cursor-pointer">Record stock in or out</summary>
      <form key={item.revision} onSubmit={submit} className="mt-3 space-y-3">
        <Field label="Movement"><Select name="kind" required defaultValue="">
          <option disabled value="">Choose movement</option><option value="receipt">Stock in</option>
          <option value="transfer">Received from U-3</option><option value="sampling">Sample</option>
          <option value="sale">External sale</option><option value="withdrawal">Other stock out</option>
        </Select></Field>
        <Field label="Actual KG"><Input name="kg" type="number" min="0.0001" step="0.0001" required/></Field>
        <Field label="Unique ticket and line"><Input name="reference" required minLength={3} maxLength={120}/></Field>
        <Field label="Purpose or transfer details"><Input name="purpose" required maxLength={300}/></Field>
        <label className="flex items-start gap-2"><input type="checkbox" name="confirmed" required/>I verified this movement today, after the stock count. It excludes dyeing already recorded in Lot Making.</label>
        <Button type="submit" loading={save.isPending} disabled={save.isPending||query.isFetching}>Save movement</Button>
      </form>
    </details>
    {save.isError&&<p role="alert">{errorMessage(save.error)} <button onClick={()=>query.refetch()} className="underline">Refresh stock</button></p>}
    {saved&&<p role="status">{saved}</p>}
    {item.history.length>0&&<details><summary>Recent movements</summary>
      {item.history.map(r=><p className="break-words border-b border-border py-2" key={r.reference}>{r.date} · {r.kind==='transfer'?'U-3 receipt':r.kind} · {r.delta} KG · {r.reference} · {r.purpose} · {r.actor}</p>)}
    </details>}
  </section>;
}
function UnitStock({unit,source,note,figures}) {
  return <Panel className="min-w-0 p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="font-semibold">{unit}</h2>
      <p className="text-xs text-muted-foreground">Report {source?.reportAsOf?formatDate(source.reportAsOf):'date not recorded'} · Uploaded {source?.lastUpdatedAt?formatDate(source.lastUpdatedAt,true):'—'}</p>
    </div>
    <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">{figures.map(([label,value])=><div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="tabular font-semibold">{value}</dd></div>)}</dl>
    {note&&<p className="mt-2 text-xs text-muted-foreground">{note}</p>}
  </Panel>;
}
function ReportedStock() {
  const [params,update]=useWorkspaceQuery();
  const unit=params.get('unit')||'all',filter=params.get('status')||'all';
  const [selected,setSelected]=useState(null);
  const query=useQuery({queryKey:['greige-stock','combined'],queryFn:async({signal})=>{
    const [u2,u3]=await Promise.all([readUnit('u2',signal),readUnit('u3',signal)]);
    return unifiedGreigeRows(u2,u3);
  },staleTime:30_000,refetchOnWindowFocus:true});
  const rows=useMemo(()=>filterGreigeRows(query.data||[],unit,filter),[query.data,unit,filter]);
  const summary=useMemo(()=>summarizeGreige(filterGreigeRows(query.data||[],unit,'all')),[query.data,unit]);
  const retained=useMemo(()=>filterGreigeRows(query.data||[],unit,'retained').length,[query.data,unit]);
  const unit2=useMemo(()=>summarizeGreige(filterGreigeRows(query.data||[],"U-2","all")),[query.data]);
  const unit3=useMemo(()=>summarizeGreige(filterGreigeRows(query.data||[],"U-3","all")),[query.data]);
  const unavailable=query.isPending||query.isError;
  const sources=useQuery({queryKey:['greige-stock','sources'],queryFn:({signal})=>greigeStockService.stockSnapshots({signal}),staleTime:30_000});
  const planning=useQuery({queryKey:['stock-commitments','totals'],staleTime:30_000,retry:false,
    queryFn:async({signal})=>(await http.get('/workspaces/stock-commitments',{signal,params:{page:1,limit:1}})).data.data.totals});
  const source=module=>sources.data?.find(row=>row.module===module);
  const show=(value,digits=3)=>unavailable?'—':formatNumber(value,digits);
  const reserved=key=>planning.data?formatNumber(planning.data[key],3):'—';
  return <div className="flex min-w-0 flex-col gap-4">
    <div className="flex flex-wrap items-start gap-2"><Button variant="outline" size="sm" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw aria-hidden="true"/>Refresh stock</Button><GreigeWorkbook/></div>
    <div className="grid gap-3 lg:grid-cols-2">
      <UnitStock unit="U-2" source={source('u2-stock')} figures={[['Actual KG',show(unit2.total)],['Reserved KG',reserved('reservedKg')],['Available KG',reserved('availableKg')],...(unit2.metreRows?[['Actual MTR',show(unit2.metres)]]:[])]}/>
      <UnitStock unit="U-3" source={source('u3-stock')} figures={[['Actual KG',show(unit3.total)]]} note="For reference. Stock is planned after it is received in U-2."/>
    </div>
    <div className="grid grid-cols-3 gap-3">
      <Stat label="Fabric records" value={unavailable?'—':formatNumber(summary.count,0)}/>
      <Stat label="In stock" value={unavailable?'—':formatNumber(summary.positive,0)}/>
      <Stat label="Mapping review" value={unavailable?'—':formatNumber(summary.unmapped,0)} tone="accent"/>
    </div>
    <details className="text-xs text-muted-foreground"><summary>How stock is counted</summary>
      <p>Actual KG is the balance in each unit’s latest report. Reserved KG is held by issued lots that are not yet made. Available KG covers fabrics whose weight is verified for planning, so it can be lower than actual less reserved. Records without a unit of measure are not in the KG totals.</p>
    </details>
    {retained>0 && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{retained} {retained===1?'item was':'items were'} missing from the latest stock update and {retained===1?'is':'are'} not counted as stock. <button type="button" className="underline" onClick={()=>update({status:'retained'})}>Show</button></div>}
    <DataTable title="Greige stock records" rows={rows} columns={columns} isLoading={query.isPending} isFetching={query.isFetching} error={query.isError?errorMessage(query.error):null} onRetry={()=>query.refetch()} exportName="greige-stock" onRowClick={setSelected} mobileRow={r=><button type="button" onClick={()=>setSelected(r)} className="w-full p-3 text-left"><div className="flex items-start justify-between gap-2"><span className="min-w-0 break-words font-medium">{[r.fabricName,r.fabricId].filter(Boolean).join(' · ')}</span><span className="shrink-0 font-semibold tabular">{formatNumber(r.reportedBalance,3)} {r.uom}</span></div><p className="mt-1 break-words text-xs text-muted-foreground">{r.erpFabricName||'No ERP name'}</p><div className="mt-2 flex items-center justify-between text-xs"><span>{r.unit}{r.retainedStock?' · Kept from earlier report':''}</span><Badge tone={r.mapping==='Unmapped'||r.mapping==='Review'?'warning':'success'}>{r.mapping}</Badge></div></button>} emptyTitle={query.data?.length?'No matching stock records':'No current stock report. Upload U-2 or view Workbook history.'} toolbar={<>
      <Select aria-label="Stock unit" className="h-9 w-full sm:w-36" value={unit} onChange={e=>update({unit:e.target.value})}><option value="all">All units</option><option value="U-2">Unit 2</option><option value="U-3">Unit 3</option></Select>
      <Select aria-label="Stock filter" className="h-9 w-full sm:w-40" value={filter} onChange={e=>update({status:e.target.value})}><option value="all">Current stock</option><option value="positive">In stock</option><option value="short">Zero / negative</option><option value="unmapped">Unmapped</option><option value="review">Mapping conflicts</option><option value="retained">Kept from earlier report</option></Select>
    </>}/>
    <Dialog open={!!selected} onOpenChange={open=>!open&&setSelected(null)} title={selected?.fabricName||'Stock details'} description={selected?.unit}>
      {selected&&<dl className="grid grid-cols-2 gap-3 text-sm">
        {selected.fabricId&&<><dt>Fabric ID</dt><dd>{selected.fabricId}</dd></>}
        <dt>ERP Fabric Name</dt><dd>{selected.erpFabricName||'—'}</dd>
        <dt>Reported balance</dt><dd>{formatNumber(selected.reportedBalance,3)} {selected.uom}</dd><dt>Report date</dt><dd>{selected.stockAsOf?formatDate(selected.stockAsOf):'Not recorded'}</dd><dt>Freshness</dt><dd>{selected.retainedStock?'Kept from earlier report':selected.stockAsOf?'Reported':'Date unknown'}</dd>
        <dt>Source UOM</dt><dd>{selected.sourceUom||'—'}</dd>
        <dt>Imported At</dt><dd>{selected.updatedAt?formatDate(selected.updatedAt,true):'—'}</dd>
        {selected.unit==='U-2'&&<><dt>U-3 name reference</dt><dd>{selected.unit3Name||'—'}</dd><dt>Mapping</dt><dd>{selected.mapping}</dd></>}
        {selected.unit==='U-3'&&selected.stockFormat==='roll-detail'&&<><dt>Source</dt><dd>ERP stock detail (roll level)</dd><dt>Rolls</dt><dd>{formatNumber(selected.rollDetail?.rolls,0)}</dd>
          <dt>Oldest receipt</dt><dd>{selected.rollDetail?.firstReceiptDate?formatDate(selected.rollDetail.firstReceiptDate):'—'}</dd><dt>Latest receipt</dt><dd>{selected.rollDetail?.lastReceiptDate?formatDate(selected.rollDetail.lastReceiptDate):'—'}</dd>
          <U3Rolls row={selected}/></>}
        {selected.unit==='U-3'&&selected.stockFormat!=='roll-detail'&&details.map(([key,label])=><div className="col-span-2 grid grid-cols-2 gap-2 border-t border-border pt-2" key={key}><dt>{label} Qty</dt><dd>{formatNumber(selected[key]?.qty,3)}</dd><dt>{label} KG</dt><dd>{formatNumber(selected[key]?.qtyKgs,3)}</dd></div>)}
        {selected.unit==='U-3'&&selected.stockFormat!=='roll-detail'&&<><dt>Last received</dt><dd>{selected.lastReceived?.date?formatDate(selected.lastReceived.date,true):'—'} · {formatNumber(selected.lastReceived?.qtyKgs,3)} KG</dd><dt>Last issue</dt><dd>{selected.lastIssue?.date?formatDate(selected.lastIssue.date,true):'—'} · {formatNumber(selected.lastIssue?.qtyKgs,3)} KG</dd></>}
      </dl>}
      {selected?.unit==='U-2' && selected.stockKg!=null && !selected.retainedStock &&
        <StoreMovement key={selected._id} fabric={selected.fabricName} identity={selected.stockIdentity}/>}
    </Dialog>
  </div>;
}

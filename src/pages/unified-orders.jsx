import { useEntrySelection } from '@/hooks/use-entry-state';
import {useOwners} from '@/components/merch/scope';
import {OrderActions} from '@/components/merch/request-dialog';
import { ExpandableDetails } from '@/components/ui/expandable-details';
import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { Dialog } from '@/components/ui/dialog';
import { ErrorState, PageHeader } from '@/components/ui/panel';
import { useAuth } from '@/hooks/useAuth';
import { plannerHref } from '@/planner/navigation';
import { importHref, orderHref, SOURCE_REPORTS, sourceHref } from '@/constants/navigation';
import { http, plannerHttp, errorMessage } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { WorkspaceLink } from './workspaces';
import { downloadReport } from '@/services/report-download';
import { readOrderHoldEligibility } from '@/services/order-holds.service';
import { OrderHold } from '@/components/planning/hold-dialog';

const options = {headers:{'x-jki':'1'},timeout:120_000};
const fields=[['customer','Customer'],['brand','Brand'],['fabric','Fabric'],['colour','Colour'],
  ['deliveryFrom','Delivery from','date'],['deliveryTo','Delivery to','date']];

export default function UnifiedOrders({pendency=false,toolbar}) {
  const {can} = useAuth();
  const {owners,merch}=useOwners();
  const canPlan = can({permission:'plan.manage'});
  const cache = useQueryClient();
  const {draft,setDraft,search,page,setPage,params:url,update} = useUrlSearch();
  const status=url.get('status') ?? (pendency?'pending':'all');
  const classification=url.get('classification') || '';
  const limit=Number(url.get('limit'))||50;
  const sort=url.get('sort'),dir=url.get('dir');
  const filters=Object.fromEntries(fields.map(([key])=>[key,pendency?url.get(key)||'':'']));
  const filterToken=JSON.stringify(filters);
  const [selected,setSelected] = useEntrySelection('orders:picked',()=>[],JSON.stringify([search,status,classification,canPlan,filterToken,owners,url.get('segment'),url.get('customerId'),url.get('team')]));
  const [action,setAction] = useState('');
  const [preview,setPreview] = useState(null);
  const activeWrite = useRef(false);
  const segment=url.get('segment'),customerId=url.get('customerId'),team=url.get('team');
  const params = {owners,segment,customerId,team,search,status,page,limit,sort,dir,classification,...filters,view:pendency?'pendency':undefined};
  const query = useQuery({
    queryKey:['unified-orders',params],staleTime:15_000,placeholderData:keepPreviousData,
    queryFn:async ({signal}) => (await http.get('/workspaces/orders',{params,signal})).data.data,
  });
  const eligibility = useQuery({
    queryKey:['order-hold-eligibility',selected],
    enabled:canPlan && pendency && selected.length>0,
    queryFn:({signal})=>readOrderHoldEligibility(selected,signal),
  });
  const canChangeHold = action => !eligibility.isPending && !eligibility.isError && eligibility.data?.some(row=>!row[action]);
  const holdReason = action => eligibility.data?.find(row=>row[action])?.[action] || 'Checking selected orders…';
  const write = useMutation({mutationFn:async operation => {
    if (operation === 'preview') return (await plannerHttp.post('/nath/pendency/selected-preview',{ids:selected},options)).data;
    if (operation === 'generate') return (await plannerHttp.post('/nath/pendency/generate',{},options)).data;
    const query = new URLSearchParams({all:'1',limit:'500'});
    for (const id of selected) query.append('oid',id);
    const {data} = await plannerHttp.get('/plan/lines?'+query,options);
    if (!data.revision || data.stale) throw new Error('Generate a current plan before changing selected orders.');
    const valid = new Set(data.rows.filter(row => row.selectable).map(row => String(row.oid).toUpperCase()));
    const blocked = selected.filter(id => !valid.has(id));
    if (blocked.length) throw new Error('Review these orders in the Machine Plan before changing them. '+blocked.join(', '));
    const body = {ids:selected,revision:data.revision,action:operation};
    return (await plannerHttp.post('/plan/orders/bulk',body,options)).data;
  },onSuccess:(result,operation) => {
    if (operation === 'preview') {setPreview(result);return;}
    setAction('');
    void cache.invalidateQueries({queryKey:['unified-orders']});
    void cache.invalidateQueries({queryKey:['workspace-order']});
    void cache.invalidateQueries({queryKey:['order-hold-eligibility']});
  },onSettled:() => {activeWrite.current = false;}});
  const download=useMutation({mutationFn:()=>downloadReport('/workspaces/sources/pendency',
    {owners,search,status,classification,sort,dir,...filters,export:'xlsx'},'order-pendency.xlsx')});
  const submit = operation => {
    if (activeWrite.current) return;
    activeWrite.current = true;
    write.mutate(operation);
  };
  const toggle = id => setSelected(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids,id]);
  const qty = (value,unit) => value == null ? '—' : formatNumber(value)+(unit?' '+unit:'');
  const pending = row => Object.entries(row.pending).map(([unit,value])=>qty(value,unit)).join(' · ') || '—';
  const orderStatus = row => [row.states?.includes('completed')&&'Completed',row.shortage&&'Stock shortage',row.request&&'Pending approval',row.swatch&&'Swatch pending',row.onHold && 'On hold',row.needsReview?'Review required':row.planning ||
    (!row.onHold && (row.eligible?'Pending':'No pending dyeing requirement'))].filter(Boolean).join(' · ');
  const selection = row => ((merch&&row.mine)||(canPlan && pendency && (row.eligible || row.onHold))) && (
    <label className="inline-flex min-h-9 min-w-9 items-center justify-center">
      <input type="checkbox" aria-label={'Select order '+row.orderId} disabled={!selected.includes(row.orderId) && selected.length >= 100}
        checked={selected.includes(row.orderId)} onChange={() => toggle(row.orderId)}/>
    </label>
  );
  const upload = can(SOURCE_REPORTS.pendency) && <WorkspaceLink to={importHref('pendency')}>Upload Pendency</WorkspaceLink>;
  const columns = [
    ...(merch || canPlan && pendency ? [{key:'select',label:'Select',sortable:false,render:row=>selection(row)||'—'}]:[]),
    {key:'orderId',label:'Order ID',render:row => <WorkspaceLink to={orderHref(row.orderId)}>{row.orderId}</WorkspaceLink>},
    {key:'orderNumber',label:'Order number'}, {key:'customer',label:'Customer'},{key:'merch',label:'Merchandisers',sortable:false},
    {key:'fabric',label:'Fabric and colour',render:row => [row.fabric,row.colour].filter(Boolean).join(' · ') || '—'},
    {key:'deliveryDate',label:'Delivery',render:row => formatDate(row.deliveryDate)},
    ...(!pendency ? [{key:'original',label:'Original order',render:row => row.components>1 ? 'View '+row.components+' lines' : qty(row.original,row.originalUnit)}] : []),
    {key:'pending',label:'ERP dyeing requirement',render:pending},
    ...(pendency?[{key:'classification',label:'Category',sortable:false,render:row=>({domestic:'Domestic',brand:'Brand',unclassified:'Unclassified'}[row.classification]||'—')}]:[]),
    ...(pendency ? [{key:'allocated',label:'Opening KG',render:row => qty(row.calculated?.openingKg,'KG')}] : []),
    ...(pendency ? [{key:'freshkg',label:'Fresh plan KG',render:row => qty(row.calculated?.plannedFreshKg,'KG')}] : []),
    {key:'planned',label:'Planned KG',render:row => qty(row.calculated?.plannedKg,'KG')},
    {key:'planning',label:'Status',render:orderStatus},
  ];
  return <>
    <PageHeader title={pendency?'ERP Pendency':'All Orders'} actions={<div className="flex flex-wrap items-center gap-3">
      {pendency && upload}
      {pendency && <WorkspaceLink to={sourceHref('pendency')}>Report and history</WorkspaceLink>}
      {pendency && can({permission:'export.reports'}) && <Button variant="outline" size="sm"
        disabled={!query.data?.rows.length || query.isFetching} loading={download.isPending} onClick={()=>download.mutate()}>Export Excel</Button>}
      {pendency && canPlan && query.data?.hasPendency && <Button loading={write.isPending && write.variables==='generate'} disabled={write.isPending} onClick={() => submit('generate')}>{query.data.savedPlanStale?'Re-plan':'Generate Plan'}</Button>}
    </div>}/>
    {toolbar}
    {(segment||customerId||team)&&<div><Button size="sm" variant="outline" onClick={()=>update({segment:null,customerId:null,team:null,page:null})}>Clear dashboard filter · {segment||'Customer group'} ×</Button></div>}
    {merch&&<div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={()=>setSelected([...new Set([...selected,...(query.data?.rows||[]).filter(x=>x.mine).map(x=>x.orderId)])].slice(0,100))}>Select my orders on page</Button>
      <Button variant="ghost" size="sm" onClick={()=>setSelected([])}>Clear ({selected.length})</Button>
      <OrderActions ids={selected} done={()=>setSelected([])}/>
    </div>}
    {pendency && query.data && <p className="text-sm text-muted-foreground">
      {query.data.hasPendency ? query.data.reportDate && 'Latest ERP report '+formatDate(query.data.reportDate) : 'Upload Order Pendency to generate a plan.'}
      {query.data.savedPlanStale && ' · Saved plan needs updating'}
    </p>}
    <div className="flex flex-wrap gap-2">
      <Input className="w-full sm:max-w-sm" aria-label="Search orders" placeholder="Order ID, customer, fabric or colour" value={draft} onChange={e => setDraft(e.target.value)}/>
      <Select aria-label="Order demand" className="w-full sm:w-48" value={status} onChange={e => update({status:e.target.value,page:null})}>
        <option value="all">{pendency?'All reported orders':'All orders'}</option><option value="pending">Pending dyeing demand</option><option value="Planned">Planned</option><option value="Issued">Issued</option><option value="Held">On hold</option>
      </Select>
      {pendency&&<Select aria-label="Order category" className="w-full sm:w-48" value={classification} onChange={e=>update({classification:e.target.value,page:null},{replace:false})}>
        <option value="">All categories</option><option value="domestic">Domestic</option><option value="brand">Brand</option><option value="unclassified">Unclassified</option>
      </Select>}
    </div>
    {pendency && <ExpandableDetails className="rounded-xl border border-border bg-surface px-3 py-2 text-sm"
      expand={Object.values(filters).some(Boolean)||!!classification}>
      <summary className="cursor-pointer font-medium">More filters</summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {fields.map(([key,label,type])=><label key={key} className="grid gap-1 text-xs">
          {label}
          <Input type={type} value={filters[key]}
            max={key==='deliveryFrom' ? filters.deliveryTo || undefined : undefined}
            min={key==='deliveryTo' ? filters.deliveryFrom || undefined : undefined}
            onChange={event=>{if(event.target.validity.valid) update({[key]:event.target.value,page:null});}}/>
        </label>)}
      </div>
    </ExpandableDetails>}
    {pendency&&classification&&query.data?.hasClassifications===false&&<div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
      <span>No verified Domestic or Brand assignments are available.</span>
      <Button size="sm" variant="outline" onClick={()=>update({classification:null,page:null},{replace:false})}>View all categories</Button>
      {can({allowedRoles:['admin','master']})&&<WorkspaceLink to={plannerHref('rules?tab=classes')}>Review assignments</WorkspaceLink>}
    </div>}
    {pendency && selected.length > 0 && canPlan && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
      <span className="mr-2 text-sm font-medium">{selected.length} selected</span>
      <Button variant="outline" size="sm" disabled={write.isPending} onClick={() => submit('preview')}>Plan Selected Orders</Button>
      <Button variant="outline" size="sm" disabled={write.isPending} onClick={() => setAction('prioritize')}>Prioritize in Pre-plan</Button>
      <span title={!canChangeHold('hold')?holdReason('hold'):undefined}><Button variant="outline" size="sm" disabled={write.isPending || !canChangeHold('hold')} onClick={() => setAction('hold')}>Hold</Button></span>
      <span title={!canChangeHold('release')?holdReason('release'):undefined}><Button variant="outline" size="sm" disabled={write.isPending || !canChangeHold('release')} aria-haspopup="dialog" onClick={() => setAction('release')}>Release hold</Button></span>
      <Button variant="ghost" size="sm" onClick={() => setSelected([])}>Clear selection</Button>
      {eligibility.isError && <span role="alert" className="text-sm text-danger">{errorMessage(eligibility.error)}</span>}
      {eligibility.data && !canChangeHold('hold') && !canChangeHold('release') && <span className="text-sm text-muted-foreground">{holdReason('hold')}</span>}
    </div>}
    {write.isError && !action && <ErrorState message={errorMessage(write.error)}/>}
    {download.isError && <ErrorState message={errorMessage(download.error)} onRetry={download.mutate}/>}
    {write.isSuccess && write.variables!=='preview' && <div role="status" className="space-y-1 rounded-xl border border-border bg-surface p-3 text-sm">
      <p>{write.data.unchanged ? 'Existing FIRST or fixed-date priorities retained. ' : write.data.draftOnly ? 'Draft forecast available. '+(write.data.productionReason || '') :
        write.variables === 'generate' ? 'Plan generated. ' : write.data.replanned ? 'Changes saved and the plan refreshed. ' : 'Changes saved. '+(write.data.error || '')+' '}
      <WorkspaceLink to={plannerHref(write.data.draftOnly ? 'machine/draft' : 'machine')}>{write.data.draftOnly ? 'Open draft and review' : 'Open Machine Plan'}</WorkspaceLink></p>
    </div>}
    <DataTable rows={query.data?.rows || []} columns={columns} searchable={false}
      isLoading={query.isPending} isFetching={query.isFetching} error={query.isError ? errorMessage(query.error) : undefined} onRetry={query.refetch}
      emptyTitle={pendency && query.data?.hasPendency===false?'No report imported yet.':'No matching orders'}
      mobileRow={row=><div className="min-w-0 space-y-1 px-3 py-2 text-sm">
        <div className="flex items-center gap-2">
          {selection(row)}
          <WorkspaceLink to={orderHref(row.orderId)}>{row.orderId}</WorkspaceLink>
          <span className="ml-auto text-right text-xs text-muted-foreground">{formatDate(row.deliveryDate)}</span>
        </div>
        <p className="break-words font-medium">{row.customer || row.orderNumber}</p>
        <p className="break-words text-xs text-muted-foreground">{[row.fabric,row.colour].filter(Boolean).join(' · ')}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {pending(row)!=='—' && <span>Pending {pending(row)}</span>}
          <span>{orderStatus(row)}</span>
        </div>
      </div>}
      serverSort={sort?{key:sort,dir}:null} onServerSortChange={next=>update({sort:next?.key,dir:next?.dir,page:null})}
      serverPagination={{pagination:query.data?.pagination,onPageChange:setPage,allowAll:false,onPageSizeChange:size => update({limit:size,page:null})}}/>
    <Dialog title="Selected orders draft" open={!!preview} className="max-w-5xl" onOpenChange={open => !open && setPreview(null)}>
      {preview && <div className="space-y-3">
        <p className="text-sm">{preview.lotCount} matching lots in the factory schedule. The selected draft leaves the saved Machine Plan and issued lots intact.</p>
        {preview.stockError && <p className="text-sm text-amber-800">{preview.stockError}</p>}
        {preview.excluded?.length>0 && <ul className="space-y-1 text-sm">{preview.excluded.map(row=><li key={row.orderId}>{row.orderId} · {row.reason}</li>)}</ul>}
        <DataTable rows={preview.lines} searchable={false} columns={[{key:'orderId',label:'Order ID'},{key:'fabric'},{key:'status'},
          {key:'pending',label:'Pending'},{key:'fresh',label:'Fresh to dye'},{key:'allocated',label:'Open Job Cards'},
          {key:'reserved',label:'Issued balance'},{key:'planned'},{key:'unit'}]}/>
        <DataTable rows={preview.lots} searchable={false} columns={[{key:'ref',label:'Lot'},{key:'mc',label:'Machine'},{key:'fabric'},{key:'kg',label:'Batch KG'},{key:'stock',label:'U-2 stock'}]}/>
      </div>}
    </Dialog>
    {(action==='hold' || action==='release') && <OrderHold ids={selected} action={action} onClose={()=>setAction('')}
      onSaved={result=>setSelected(ids=>ids.filter(id=>!result.changed?.includes(id.toUpperCase())))}/>}
    <Dialog title="Prioritize selected orders" open={action==='prioritize'} closeDisabled={write.isPending} onOpenChange={open => {if (!open && !write.isPending) setAction('');}}
      footer={<><Button variant="outline" disabled={write.isPending} onClick={()=>setAction('')}>Cancel</Button>
        <Button loading={write.isPending} onClick={()=>submit('prioritize')}>{write.isPending?'Saving and updating the plan…':'Mark '+selected.length+' FIRST'}</Button></>}>
      <p className="text-sm">The selected orders get the earliest suitable slot. Fixed dye dates and issued lots stay as they are.</p>
      {write.isError && <ErrorState message={errorMessage(write.error)}/>}
    </Dialog>
  </>;
}

import { ScanButton } from '@/components/production/scan-button';
import {useOwners} from '@/components/merch/scope';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Input, Select } from '@/components/ui/field';
import { ErrorState, PageHeader } from '@/components/ui/panel';
import { jobCardHref, orderHref, sourceHref } from '@/constants/navigation';
import { http, errorMessage } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';
import { WorkspaceLink } from './workspaces';
import { useReportSearch } from './source-report';
import { downloadReport } from '@/services/report-download';

const kg = value => value == null ? '—' : formatNumber(value,3);
const card = {key:'jobCardNo',label:'Job Card',render:row=><WorkspaceLink to={jobCardHref(row.jobCardNo)}>{row.jobCardNo}</WorkspaceLink>};
const fabric = {key:'itemName',label:'Fabric and colour',render:row=>[row.itemName,row.color].filter(Boolean).join(' · ') || '—'};
const common = [card,{key:'customerName',label:'Customer'},fabric,{key:'manualLotNo',label:'Manual lot'},{key:'status',label:'ERP allocation status'}];
const cardColumns = [
  ...common,{key:'jobCardDate',label:'Opened',render:row=>formatDate(row.jobCardDate)},
  {key:'orders',label:'Orders',render:row=>row.orders.length},
  {key:'allocatedKg',label:'Allocated KG',render:row=>kg(row.allocatedKg)},
  {key:'verifiedKg',label:'Matched closure KG',render:row=>kg(row.verifiedKg)},
  {key:'remainingKg',label:'Remaining KG',render:row=>kg(row.remainingKg)},
];
const allocationColumns = [
  ...common,{key:'orderId',label:'Order ID',render:row=>row.orderId?<WorkspaceLink to={orderHref(row.orderId)}>{row.orderId}</WorkspaceLink>:'—'},
  {key:'kgs',label:'Allocated KG',render:row=>kg(row.kgs)},
  {key:'lastReportedKg',label:'Reported closure KG',render:row=>kg(row.lastReportedKg)},
];

export default function JobCards({state=''}) {
  const {draft,setDraft,search,page,setPage,params,update}=useUrlSearch();
  const limit=Number(params.get('limit'))||50;
  const view=params.get('view')==='allocations'?'allocations':'cards';
  const orderId=params.get('orderId') || undefined;
  const {owners}=useOwners();
  const sort=params.get('sort')||undefined,dir=sort&&params.get('dir')||undefined;
  const condition={owners,status:state,view,search,orderId,page,limit,sort,dir};
  const query=useQuery({queryKey:['job-cards',condition],staleTime:5000,
    // The rows of the other view have other columns: they never stand in for this one.
    placeholderData:(rows,last)=>last?.queryKey[1].view===view?rows:undefined,
    queryFn:async ({signal})=>(await http.get('/workspaces/job-cards',{params:condition,signal})).data.data});
  const download=useMutation({mutationFn:()=>downloadReport('/workspaces/job-cards',{...condition,export:'xlsx'},
    'job-card-lots-'+new Date().toISOString().slice(0,10)+'.xlsx')});
  return <>
    <PageHeader title={state?state+' Job Cards':'All Job Cards'} actions={<div className="flex flex-wrap gap-3 text-sm">
      <WorkspaceLink to={sourceHref('job-cards-opening')+'?workbook=1'}>Workbook history</WorkspaceLink>
      <WorkspaceLink to={sourceHref('job-cards-opening')}>Opening report</WorkspaceLink>
      <WorkspaceLink to={sourceHref('job-cards-closing')}>Closing report</WorkspaceLink>
      <WorkspaceLink to="/reports/greige-issued">Issued summary</WorkspaceLink>
    </div>}/>
    <div className="flex flex-wrap gap-2">
      <div className="flex w-full gap-2 sm:max-w-sm"><Input type="search" aria-label="Search Job Cards" placeholder="Card, order, lot, customer or fabric"
        value={draft} onChange={event=>setDraft(event.target.value)}/><ScanButton onScan={setDraft}/></div>
      <Select className="w-full sm:w-auto" aria-label="Job Card view" value={view} onChange={event=>update({view:event.target.value,page:null,sort:null,dir:null})}>
        <option value="cards">Job Card view</option>
        <option value="allocations">Allocation / Lot view</option>
      </Select>
      {orderId && <p className="self-center text-sm">Order {orderId}</p>}
      {query.data?.canExport && <Button variant="outline" disabled={!query.data.rows.length || query.isFetching} loading={download.isPending} onClick={()=>download.mutate()}>Download Report</Button>}
    </div>
    {download.isError && <ErrorState message={errorMessage(download.error)} onRetry={download.mutate}/>}
    <DataTable columns={view==='allocations'?allocationColumns:cardColumns} rows={query.data?.rows||[]} searchable={false}
      isLoading={query.isPending} isFetching={query.isFetching} error={query.isError?errorMessage(query.error):undefined} onRetry={query.refetch}
      mobileRow={row=><div className="min-w-0 space-y-1 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {card.render(row)}<span className="text-xs text-muted-foreground">{row.status}</span>
        </div>
        {row.customerName && <p className="break-words font-medium">{row.customerName}</p>}
        <p className="break-words text-xs text-muted-foreground">{fabric.render(row)}</p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {row.orderId && <WorkspaceLink to={orderHref(row.orderId)}>Order {row.orderId}</WorkspaceLink>}
          {row.manualLotNo && <span>Lot {row.manualLotNo}</span>}
          {(row.kgs??row.allocatedKg)!=null && <span>{kg(row.kgs??row.allocatedKg)} KG allocated</span>}
          {row.remainingKg!=null && <span>{kg(row.remainingKg)} KG remaining</span>}
        </div>
      </div>}
      emptyTitle={!search&&!orderId&&!state?'No current Job Cards. Upload Open Job Cards or view Workbook history.':'No matching Job Cards'} 
      serverSort={sort?{key:sort,dir}:null} onServerSortChange={next=>update({sort:next?.key,dir:next?.dir,page:null})}
      serverPagination={{pagination:query.data?.pagination,allowAll:false,onPageChange:setPage,onPageSizeChange:size=>update({limit:size,page:null})}}/>
  </>;
}

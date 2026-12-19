import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { ErrorState, LoadingState, PageHeader, Panel, PanelHeader } from '@/components/ui/panel';
import { http, errorMessage } from '@/services/http/client';
import { formatDate } from '@/utils/format';
import { orderHref } from '@/constants/navigation';
import { plannerHref } from '@/planner/navigation';
import { WorkspaceLink } from './workspaces';
import { WorkspaceBack } from '@/components/ui/workspace-navigation';

const detailColumns = [
  {key:'orderId',label:'Order ID',render:row => row.orderId?<WorkspaceLink to={orderHref(row.orderId)}>{row.orderId}</WorkspaceLink>:'—'},
  {key:'manualLotNo',label:'Manual lot'},{key:'customerName',label:'Customer'},{key:'itemName',label:'Fabric'},{key:'color',label:'Colour'},
  {key:'kgs',label:'ERP opening KG'},{key:'lastReportedKg',label:'Latest closure KG'},{key:'status',label:'Allocation status'},
];
const closureColumns = [
  {key:'orderId',label:'Order ID',render:row=>row.orderId?<WorkspaceLink to={orderHref(row.orderId)}>{row.orderId}</WorkspaceLink>:'—'},
  {key:'manualLotNo',label:'Manual lot'},{key:'closeDate',label:'Closure date',render:row => formatDate(row.closeDate)},
  {key:'kgs',label:'Reported KG'},{key:'erpStatus',label:'ERP status'},
];
const batchColumns=[
  {key:'ref',label:'Issued lot reference',render:row=><WorkspaceLink to={plannerHref('mes')+'?'+new URLSearchParams({day:row.day,ref:row.ref})}>{row.ref}</WorkspaceLink>},
  {key:'date',label:'Issue date'},{key:'orderIds',label:'ERP order IDs',render:row=>row.orderIds.join(', ')},
  {key:'actualMachine',label:'MES machine'},
  {key:'batchStart',label:'MES start',render:row=>row.batchStart?formatDate(row.batchStart,true):'—'},
  {key:'batchEnd',label:'MES end',render:row=>row.batchEnd?formatDate(row.batchEnd,true):'—'},
  {key:'closingStatus',label:'Dye-house closing'},
];

export default function JobCardDetail() {
  const {jobCardNo} = useParams();
  const query = useQuery({queryKey:['job-card-workspace',jobCardNo],queryFn:async ({signal}) =>
    (await http.get('/workspaces/job-cards/'+encodeURIComponent(jobCardNo),{signal})).data.data});
  const info = query.data;
  return <>
    <PageHeader title={'Job Card '+jobCardNo} actions={<WorkspaceBack fallback="/job-cards"/>}/>
    {query.isPending && <LoadingState/>}
    {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={query.refetch}/>}
    {info && <>
      <DataTable title="ERP order allocations" description={info.summary.total ? info.summary.closed+' of '+info.summary.total+' allocations reported closed' : undefined}
        rows={info.allocations} columns={detailColumns} searchable={false}/>
      {info.allocations.some(row => row.closureEvidence.length) && <DataTable title="Matched closure evidence"
        rows={info.allocations.flatMap(row => row.closureEvidence)} columns={closureColumns} searchable={false}/>}
      {!!info.unlinked.length && <DataTable title="Closure evidence without a verified allocation" rows={info.unlinked} columns={closureColumns} searchable={false}/>}
      {!!info.issuedBatches?.length && <DataTable title="Verified issued lots and MES activity" rows={info.issuedBatches} columns={batchColumns} searchable={false}/>}
      {!!info.events.length && <Panel id="erp-activity">
        <PanelHeader title="Recorded ERP stage activity"/>
        <ul className="space-y-1 p-4 text-sm">{info.events.map(event => <li key={event._id}>{formatDate(event.eventDate,true)} · {event.stage}{event.machine ? ' · '+event.machine : ''}</li>)}</ul>
      </Panel>}
    </>}
  </>;
}

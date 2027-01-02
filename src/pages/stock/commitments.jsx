import { useQuery } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, Panel } from '@/components/ui/panel';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { errorMessage, http } from '@/services/http/client';
import { lotHref, plannerDestination, plannerHref } from '@/planner/navigation';
import { formatDate, formatNumber } from '@/utils/format';

const number=(key,label)=>({key,label,align:'right',render:row=>formatNumber(row[key],3)});
const day=value=>typeof value==='number'?formatDate(new Date(Date.UTC(1899,11,30)+value*86_400_000)):'—';
const lot=({ref,day})=><ContextLink className="text-primary hover:underline" to={day?lotHref(day,ref):plannerHref('lots')+'?q='+encodeURIComponent(ref)}>{ref}</ContextLink>;
const columns=[{key:'fabric',label:'Fabric',render:row=>[row.fabric,row.fabricId].filter(Boolean).join(' · ')},
  number('reportedKg','Verified stock KG'),number('reservedKg','Reserved KG'),number('withheldKg','Check reservation KG'),number('availableKg','Available KG'),
  number('requiredKg','Plan requirement KG'),number('shortageKg','Shortage KG'),number('afterPlanKg','After planned work KG'),
  {key:'u3AvailableKg',label:'U-3 available KG',render:row=>row.transferMessage ? <span>{formatNumber(row.u3AvailableKg,4)} · {row.transferMessage}</span> : '—'}];
export default function StockCommitments() {
  const {draft,setDraft,search,page,setPage,params,update}=useUrlSearch();
  const status=params.get('status')||'all';
  const limit=Number(params.get('limit'))||50;
  const query=useQuery({queryKey:['stock-commitments',search,status,page,limit],staleTime:15_000,
    queryFn:async ({signal})=>(await http.get('/workspaces/stock-commitments',{signal,params:{q:search,status,page,limit}})).data.data});
  const data=query.data;
  const pages=Math.max(1,Math.ceil((data?.total||0)/limit));
  return <>
    <div className="flex flex-wrap gap-2">
      <Input className="sm:max-w-sm" aria-label="Search stock commitments" value={draft} placeholder="Fabric, order or lot" onChange={e=>setDraft(e.target.value)}/>
      <Select aria-label="Commitment filter" className="sm:w-48" value={status} onChange={e=>update({status:e.target.value,page:null})}>
        <option value="all">All availability</option><option value="reserved">Reserved stock</option><option value="short">Stock shortages</option>
      </Select>
      <ContextLink to={plannerHref('issue')+'?material=stockshort'} className="self-center text-sm text-primary hover:underline">Review Issue Plan shortages</ContextLink>
    </div>
    {query.isError&&<ErrorState message={errorMessage(query.error)} onRetry={query.refetch}/>}
    {data&&!data.report?.available&&<EmptyState title="Verified planning stock is unavailable"
      description={data.report?.error||'Open Plan status to review the current U-2 report.'}
      action={<ContextLink className="text-primary hover:underline" to={plannerDestination('nath')}>Planner overview</ContextLink>}/>}
    {data?.report?.available&&<>
      <p className="text-sm text-muted-foreground">U-2 planning stock · {data.report.date}. Available KG accounts for outstanding issued reservations. Planned usage is shown separately.</p>
      <DataTable title="U-2 availability" columns={columns} rows={data.rows} searchable={false} isLoading={query.isPending}
        serverPagination={{pagination:{totalEntries:data.total,totalPages:pages,currentPage:page,limit},allowAll:false,onPageChange:setPage,
          onPageSizeChange:size=>update({limit:size,page:null})}} emptyTitle="No matching stock balances"/>
      {data.transfers?.length>0&&status!=='reserved'&&<DataTable title="U-3 transfer review" searchable={false} rows={data.transfers}
        columns={columns.filter(c=>['fabric','availableKg','shortageKg','u3AvailableKg'].includes(c.key))}/>}
      {data.unmatched.length>0&&<Panel className="space-y-2 p-3">
        <h2 className="font-semibold">Fabrics to match</h2>
        <ul className="flex flex-wrap gap-3 text-sm">{data.unmatched.map((row,i)=>{
          const fabric=typeof row==='string'?row:row.fabric;
          return <li key={i}><ContextLink className="text-primary hover:underline" to={'/master-data/fabric-mapping?'+new URLSearchParams({scope:'plan',q:fabric})}>{fabric}</ContextLink></li>;
        })}</ul>
      </Panel>}
      {data.shortages.length>0&&status!=='reserved'&&<DataTable title="Affected planned lots" searchable={false} rows={data.shortages}
        columns={[{key:'lotRef',label:'Planned lot',render:row=><ContextLink to={plannerHref('lots')+'?'+new URLSearchParams({q:row.lotRef})}>{row.lotRef}</ContextLink>},
          {key:'oid',label:'Order'},{key:'fabric',label:'Fabric'},{key:'status',label:'Status'},number('shortKg','Shortage KG')]}/>}
      {data.issued.length>0&&status!=='short'&&<DataTable title="Outstanding issued commitments" searchable={false} rows={data.issued}
        columns={[{key:'ref',label:'Issued lot',render:lot},{key:'date',label:'Issue day',render:row=>day(row.date)},{key:'fabric',label:'Fabric'},number('kg','Reserved KG')]}/>}
    </>}
    {query.isPending&&<p role="status" className="text-sm text-muted-foreground">Loading U-2 commitments…</p>}
    {!!data?.consumed.length&&<DataTable title="Recent recorded greige usage" description="Measured MES material on lots recorded as made." searchable={false} rows={data.consumed}
      columns={[{key:'ref',label:'Issued lot',render:lot},{key:'date',label:'Recorded day'},{key:'fabric',label:'Fabric'},number('kg','Measured KG')]}/>}
  </>;
}

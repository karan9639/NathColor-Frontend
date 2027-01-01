import { ScanButton } from '@/components/production/scan-button';
import { useEntryRecord } from '@/hooks/use-entry-state';
import {useOwners} from '@/components/merch/scope';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, PageHeader } from '@/components/ui/panel';
import { useAuth } from '@/hooks/useAuth';
import { SOURCE_REPORTS, importHref, jobCardHref, orderHref } from '@/constants/navigation';
import { http, errorMessage } from '@/services/http/client';
import { formatCell, formatDate, formatNumber, humanizeKey, todayISO } from '@/utils/format';
import { flattenForPreview } from '@/utils/import-transform';
import { WorkspaceLink } from './workspaces';
import { downloadReport } from '@/services/report-download';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { WorkspaceBack, ContextLink } from '@/components/ui/workspace-navigation';

const wallClock=new Intl.DateTimeFormat('en-GB',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});
function importStamp(entry) {
  const value=entry?.importedAt || entry?.at;
  return typeof value==='number' ? wallClock.format(new Date(Date.UTC(1899,11,30)+value*86400000)) : formatDate(value,true);
}

const labels = {reqBy:'Required by',received:'Received',chDate:'Challan date',sourceId:'Original ID',fresh:'Fabric requirement',ordered:'Ordered quantity',orderId:'Order ID',uom:'Unit',unit:'Unit',orderNo:'Order number','fields.INVOICENO':'Invoice','fields.CHALLANNO':'Challan','fields.CUSTOMERNAME':'Customer','fields.ITEMNAME':'Item'};

export function useReportSearch(initial = '') {
  const [draft,setDraft] = useState(initial);
  const [search,setSearch] = useState(initial);
  const [page,setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {setSearch(draft.trim());setPage(1);},250);
    return () => clearTimeout(timer);
  },[draft]);
  return {draft,setDraft,search,page,setPage};
}

export default function SourceReportPage({kind: resource, title}) {
  const {kind:routeKind} = useParams();
  const kind = resource || routeKind;
  if (!Object.hasOwn(SOURCE_REPORTS,kind)) return <EmptyState title="Report not found"/>;
  return <SourceReport key={kind} kind={kind} title={title}/>;
}

function SourceReport({kind,title}) {
  const def = SOURCE_REPORTS[kind];
  const {can} = useAuth();
  const {draft,setDraft,search,page,setPage,params:url,update}=useUrlSearch();
  const orderId = url.get('orderId') || undefined;
  const record = url.get('record') || undefined;
  const snapshot=url.get('snapshot')||'';
  const dates={from:url.get('from')||'',to:url.get('to')||''};
  const limit=Number(url.get('limit'))||50;
  const sort=url.get('sort')?{key:url.get('sort'),dir:url.get('dir')}:null;
  const hasWorkbook = ['job-cards-opening','greige-stock-u2'].includes(kind);
  const workbook = hasWorkbook && url.get('workbook')==='1' ? '1' : undefined;
  const {owners}=useOwners();
  const params = {owners,workbook,search,page,limit,orderId,record,...(kind==='dispatch'?dates:{}),sort:sort?.key,dir:sort?.dir,
    ...(snapshot ? (kind === 'pendency' ? {importId:snapshot} : {snapshotId:snapshot}) : {})};
  const route = '/workspaces/sources/' + kind;
  const query = useQuery({
    queryKey:['source-report',kind,params],
    queryFn:async ({signal}) => (await http.get(route,{params,signal})).data.data,
    staleTime:15_000,
    placeholderData:hasWorkbook ? undefined : keepPreviousData,
  });
  const download = useMutation({mutationFn:format =>
    downloadReport(route,format==='all'?{owners,workbook,snapshotId:params.snapshotId,importId:params.importId,export:'all'}:{...params,export:format},
      kind+(kind==='pendency'&&format!=='page'?'.xlsx':'.csv'))});
  const {data} = query;
  const [selection,setSelection] = useEntryRecord('source:open',data?.rows,row => row._id ?? row.id ?? JSON.stringify(row));
  const columns = useMemo(() => [
    ...(data?.fields || []).map(key => {
      const link = !workbook && {orderId:orderHref,jobCardNo:jobCardHref}[key];
      if (/(?:date|at|asof|received|reqBy)$/i.test(key.split('.').at(-1))) return {key,label:labels[key] || humanizeKey(key),render:row => formatDate(row[key],/at$/i.test(key))};
      return {key,label:labels[key] || humanizeKey(key.split('.').at(-1)),
        ...(link ? {render:row => row[key] ? <WorkspaceLink to={link(row[key])}>{row[key]}</WorkspaceLink> : '—'} : {})};
    }),
    {key:'detail',label:'Record',sortable:false,render:row => <Button size="sm" variant="outline" onClick={() => setSelection(row)}>View record</Button>},
  ],[data?.fields,workbook]);
  const history = data?.history || [];
  const latest = history[0];
  const snapshots = history.filter(entry => entry.snapshotId || kind === 'pendency');
  const selectedHistory = snapshots.find(entry => String(entry.snapshotId || entry.id) === snapshot);
  const reportDate = (selectedHistory || latest)?.reportAsOf || (selectedHistory || latest)?.reportDate;
  return <>
    <PageHeader title={title || def.title} actions={<div className="flex flex-wrap items-center gap-2 text-sm">
      {!(kind==='dispatch'&&title) && <WorkspaceBack fallback="/imports"/>}
      {hasWorkbook && <Button variant="outline" onClick={()=>update({workbook:workbook?null:'1',page:null,snapshot:null,sort:null,record:null})}>{workbook?'Current ERP':'Workbook history'}</Button>}
      {data?.canExport && data.pagination?.totalEntries>0 && <Dropdown closeOnPick label="Export ▾" className="rounded-lg border border-border px-3 py-2 font-medium hover:bg-muted" panel="w-max rounded-lg border border-border bg-surface p-1 text-sm shadow-lg">
          {[['all','Export all'],['filtered','Export filtered records'],['page','Export current page']].map(([scope,label])=>
            <Button key={scope} variant="ghost" className="flex w-full justify-start" disabled={download.isPending}
              onClick={()=>download.mutate(scope)}>{label}</Button>)}
      </Dropdown>}
      {can(def) && <ContextLink className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary-hover" to={importHref(kind)}>Upload report</ContextLink>}
    </div>}/>
    {workbook && <p role="status">Workbook history only. These rows do not count as current stock or open commitments.</p>}
    {latest && <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
      <span>ERP report date {reportDate ? formatDate(reportDate) : '—'}</span>
      <span>Imported on {importStamp(selectedHistory || latest)}</span>
    </p>}
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label={'Search ' + def.title} placeholder="Search records" type="search" value={draft} onChange={e => setDraft(e.target.value)} className="w-full min-w-40 flex-1 sm:max-w-xs"/>
      {['dispatch','job-cards-opening','job-cards-closing'].includes(kind) && <ScanButton onScan={setDraft}/>}
      {record && <Button variant="outline" size="sm" onClick={()=>update({record:null,page:null})}>Clear record filter</Button>}
      {(data?.hasSnapshots || kind === 'pendency') && snapshots.length > 0 && <Select className="w-full sm:max-w-xs" aria-label="Report snapshot" value={snapshot} onChange={e => update({snapshot:e.target.value,page:null,record:null})}>
        <option value="">Current records</option>
        {snapshots.map(entry => <option key={entry._id || entry.id} value={entry.snapshotId || entry.id}>{entry.reportAsOf || entry.reportDate ? formatDate(entry.reportAsOf || entry.reportDate) : importStamp(entry)} • {entry.sourceFile || entry.name || 'Saved report'}</option>)}
      </Select>}
      {kind==='dispatch' && ['from','to'].map(key => <label key={key} className="flex w-full items-center gap-2 text-sm sm:w-auto [&>span]:w-24 sm:[&>span]:w-auto">
        <span className="whitespace-nowrap">{key==='from' ? 'Invoice from' : 'Invoice to'}</span><Input type="date" max={key==='from' && dates.to ? dates.to : todayISO()} min={key==='to' ? dates.from || undefined : undefined} value={dates[key]} onChange={e => {if(e.target.validity.valid) update({[key]:e.target.value,page:null});}}/>
      </label>)}
      {orderId && <p className="text-sm">Order {orderId}</p>}
    </div>
    {download.isError && <ErrorState message={errorMessage(download.error)} onRetry={()=>download.mutate(download.variables)}/>}
    {!!data?.totals?.length && <p className="text-sm text-muted-foreground">
      {kind==='dispatch'?'Dispatch quantities':'Order quantities'} {data.totals.map(row => formatNumber(row.quantity)+' '+(row._id || '(unit unspecified)')).join(' · ')}
    </p>}
    <DataTable title="Imported records" searchable={false} rows={data?.rows || []} columns={columns}
      emptyTitle={data && !history.length && !search && !orderId ? 'No report imported yet.' : 'No matching records'}
      isLoading={query.isPending} isFetching={query.isFetching} error={query.isError ? errorMessage(query.error) : undefined} onRetry={query.refetch}
      serverSort={sort} onServerSortChange={next => update({sort:next?.key,dir:next?.dir,page:null})}
      serverPagination={{pagination:data?.pagination,allowAll:false,onPageChange:setPage,onPageSizeChange:size => update({limit:size==='all'?100:size,page:null})}}/>
    {history.length > 0 && <details className="rounded-xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-semibold">Import history</summary>
      <ul className="mt-3 space-y-2 text-sm">
        {history.map(entry => <li key={entry._id || entry.id}>{importStamp(entry)} · {entry.sourceFile || entry.name || def.title} · {entry.count ?? entry.summary?.components ?? '—'} rows{entry.scope ? ' · ' + entry.scope : ''}</li>)}
      </ul>
    </details>}
    <Dialog open={!!selection} onOpenChange={open => !open && setSelection(null)} title="Source record">
      <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
        {Object.entries(flattenForPreview(selection || {})).filter(([key]) => !['_id','__v','row'].includes(key)).map(([key,value]) => <div className="min-w-0" key={key}><dt className="text-xs text-muted-foreground">{humanizeKey(key.split('.').at(-1))}</dt><dd className="break-words text-sm">{/(?:date|at|asof|received|reqBy)$/i.test(key.split('.').at(-1))?formatDate(value,/at$/i.test(key)):formatCell(value)}</dd></div>)}
      </dl>
    </Dialog>
  </>;
}

import { Link, Navigate, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { ImportStatus } from "@/components/ui/import-status";
import { PageHeader, Panel, ErrorState, LoadingState } from '@/components/ui/panel';
import { useAuth } from '@/hooks/useAuth';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { IMPORT_SECTIONS, SOURCE_REPORTS, importHref, sourceHref, workspaceSections, stageSections, routeAccess } from '@/constants/navigation';
import { formatDate, formatNumber } from '@/utils/format';
import { http, errorMessage } from '@/services/http/client';

const uploadTime = value => typeof value==='number' ? new Date(Date.UTC(1899,11,30)+value*86400000) : value;
const written = result => [['new','added'],['updated','updated'],['unchanged','unchanged'],['older','older']]
  .filter(([key])=>result?.[key]!=null).map(([key,label])=>formatNumber(result[key])+' '+label).join(' · ');

export function WorkspaceLink({to,children}) {
  return <ContextLink className="font-medium text-primary hover:underline underline-offset-4" to={to}>{children}</ContextLink>;
}

export function DataImports() {
  const {can} = useAuth();
  const receipts = useQuery({
    queryKey:['import-catalog'],
    queryFn:async ({signal}) => (await http.get('/workspaces/imports',{signal})).data.data,
    staleTime:5000,
  });
  return <>
    <PageHeader title="Data Imports" />
    {receipts.isPending && <LoadingState/>}
    {receipts.isError && <ErrorState message={errorMessage(receipts.error)} onRetry={receipts.refetch}/>}
    {receipts.data && IMPORT_SECTIONS.map(([group,definitions]) => <section key={group}>
      <h2 className="mb-3 text-base font-semibold">{group}</h2>
      <Panel className="divide-y divide-border">
        {definitions.map(([kind,title]) => {
          const entry = receipts.data[kind];
          const result = written(entry.result);
          return <div key={kind} className="grid min-w-0 gap-2 px-4 py-3 lg:grid-cols-[minmax(160px,1fr)_3fr_auto] lg:items-center">
            <div><h3 className="font-semibold">{title}</h3>
              <ImportStatus status={entry.status}/>
              {result && <p className="text-xs text-muted-foreground">{result}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div><dt className="text-muted-foreground">ERP report date</dt><dd>{entry.reportDate ? formatDate(entry.reportDate) : '—'}</dd></div>
              <div><dt className="text-muted-foreground">Last successful import</dt><dd>{formatDate(uploadTime(entry.lastSuccessfulImport),true)}</dd></div>
              <div><dt className="text-muted-foreground">Rows imported</dt><dd>{entry.rowsImported==null?'—':formatNumber(entry.rowsImported)}</dd></div>
              <div><dt className="text-muted-foreground">Saved records</dt><dd>{formatNumber(entry.savedRecords)}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-4 text-sm">
              <WorkspaceLink to={sourceHref(kind)}>View data</WorkspaceLink>
              {can(SOURCE_REPORTS[kind]) && <WorkspaceLink to={importHref(kind)}>Upload</WorkspaceLink>}
            </div>
          </div>;
        })}
      </Panel>
    </section>)}
  </>;
}

const pages = {
  '/master-data': {title:'Master Data',items:workspaceSections('/master-data').slice(1)},
  '/production/stages': {title:'Record production',items:stageSections},
};

export function WorkspaceIndex() {
  const {pathname} = useLocation();
  const {can}=useAuth();
  const page = pages[pathname];
  if (!page) return <Navigate to="/" replace />;
  return <>
    <PageHeader title={page.title}/>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {page.items.filter(([,path])=>!routeAccess[path]||can(routeAccess[path])).map(([label,path]) => <Link key={path} to={path} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 font-medium hover:border-primary/50 hover:text-primary">
        {label}<ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
      </Link>)}
    </div>
  </>;
}

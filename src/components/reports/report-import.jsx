import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, Upload } from 'lucide-react';
import { Button } from '../ui/button';
import { PageHeader, Panel } from '../ui/panel';
import { ContextLink, WorkspaceBack } from '../ui/workspace-navigation';
import { SOURCE_REPORTS, sourceHref } from '@/constants/navigation';
import { http, errorMessage } from '@/services/http/client';
import { formatDate, formatNumber } from '@/utils/format';

export function ReportImportHeader({kind,actions}) {
  const source=sourceHref(kind);
  return <PageHeader title={SOURCE_REPORTS[kind].title} actions={<>
    <WorkspaceBack fallback={source}/>
    <ContextLink className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-muted" to={source}>View imported records</ContextLink>
    {actions}
  </>}/>;
}

export function ReportImportToolbar({title,message,onImport,onPreview,ready,busy,progress,uploadLabel='Upload report',ariaLabel,children}) {
  return <Panel className="no-print sticky top-0 z-20 bg-surface/95 p-3 backdrop-blur sm:p-4" aria-label="Report import controls">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <div className="min-w-0" aria-live="polite">
        <p className="text-sm font-semibold">{title}</p>
        {message && <p className="mt-0.5 text-xs text-muted-foreground">{message}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {onPreview && <Button variant="outline" size="sm" disabled={busy} onClick={onPreview}><Eye aria-hidden="true"/>Preview</Button>}
        <Button disabled={!ready} loading={busy} onClick={onImport} aria-label={ariaLabel}><Upload aria-hidden="true"/>{busy?'Uploading…':uploadLabel}</Button>
      </div>
    </div>
    {children}
    {progress && progress.total>0 && <div className="mt-2">
      <p className="pb-1 text-xs text-muted-foreground" role="status">{progress.label}</p>
      <progress className="block h-2 w-full accent-primary" aria-label="ERP import progress" value={progress.indeterminate ? undefined : Math.min(progress.done,progress.total)} max={progress.total}/>
    </div>}
  </Panel>;
}

const serialWallClock=new Intl.DateTimeFormat('en-GB',{dateStyle:'short',timeStyle:'short',timeZone:'UTC'});
const imported=entry=>typeof entry.at==='number'
  ? serialWallClock.format(new Date(Date.UTC(1899,11,30)+entry.at*86400000))
  : formatDate(entry.importedAt || entry.at,true);

export function ReportImportHistory({kind}) {
  const [open,setOpen]=useState(false);
  const history=useQuery({queryKey:['source-report',kind,'import-history'],enabled:open,staleTime:5000,
    queryFn:async({signal})=>(await http.get('/workspaces/sources/'+kind,{params:{limit:1},signal})).data.data.history});
  return <details onToggle={event=>setOpen(event.currentTarget.open)} className="rounded-xl border border-border bg-surface p-4">
    <summary className="cursor-pointer text-sm font-semibold">Import history</summary>
    {history.isPending && open && <p className="mt-2 text-sm text-muted-foreground">Loading import history…</p>}
    {history.isError && <p role="alert" className="mt-2 text-sm text-danger">{errorMessage(history.error)}</p>}
    {history.isSuccess && (history.data.length ? <ol className="mt-2 divide-y divide-border text-sm">
      {history.data.map((entry,index)=><li key={entry._id || entry.id || index} className="py-2">
        <p className="break-words font-medium">{entry.sourceFile||entry.name||SOURCE_REPORTS[kind].title}</p>
        <p className="text-xs text-muted-foreground">{[
          (entry.reportDate||entry.reportAsOf) && 'ERP date '+formatDate(entry.reportDate||entry.reportAsOf),
          'Imported '+imported(entry),
          entry.reviewRequired > 0 && formatNumber(entry.reviewRequired)+' rows need review',
          entry.skippedInvalid > 0 && formatNumber(entry.skippedInvalid)+' invalid rows skipped',
          (entry.count??entry.summary?.components)!=null && formatNumber(entry.count??entry.summary?.components)+' rows',
        ].filter(Boolean).join(' · ')}</p>
      </li>)}
    </ol> : <p className="mt-2 text-sm text-muted-foreground">No reports imported yet.</p>)}
  </details>;
}

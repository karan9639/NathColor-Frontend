import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { ReportFilePicker } from '@/components/ui/report-file-picker';
import { ErrorState, Panel, PanelHeader } from '@/components/ui/panel';
import { ReportImportHeader, ReportImportHistory, ReportImportToolbar } from '@/components/reports/report-import';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { uploadExpired, withFile } from '@/services/http/large-upload.js';
import { useAuth } from '@/hooks/useAuth';
import { plannerHttp, errorMessage } from '@/services/http/client';
import { SOURCE_REPORTS } from '@/constants/navigation';
import { downloadReport } from '@/services/report-download';
import { formatDate } from '@/utils/format';
import { isCalendarDate, todayISO } from '@/utils/plant-date';
import { Field, Input } from '@/components/ui/field';
import { pendencyUploadBody } from '@/utils/pendency-upload-body';

const reports = {
  pendency:{
    accept:'.xls,.xlsx,.xlsm,.html,.htm',
    preview:'/nath/pendency/import-preview', save:'/nath/pendency/full-activate',
    columns:[['order','Order ID'],['fabric','Fabric'],['colour','Colour'],['quantity','ERP dyeing requirement'],['unit','UOM']],
    summary:result=>[result.reportDate && 'ERP report date '+formatDate(result.reportDate),
      result.summary?.components!=null && result.summary.components+' components',
      result.summary?.invalid>0 && result.summary.invalid+' rows need review'],
    success:result=>result.unchanged?'Report already imported.':'Pendency updated.',
  },
  jobwork:{
    accept:'.xls,.xlsx,.xlsm',
    preview:'/import?kind=W&preview=1',save:'/import?kind=W',
    columns:[['action','Action'],['id','Jobwork ID'],['party','Party Name'],['fabric','Fabric / Quality'],['colour','Colour / Process'],
      ['qty','Quantity'],['uom','UOM'],['weight','KG'],['status','Status'],['remarks','Remarks'],['review','Review']],
    summary:result=>[result.added+' added',result.updated+' updated',result.closed+' closed',result.items+' saved lines',result.reviewCount>0 && result.reviewCount+' rows need review'],
    success:result=>result.unchanged?'Jobwork already up to date.':'Jobwork updated.',
  },
  colours:{
    accept:'.xls,.xlsx,.csv',
    preview:'/masters/colours/import',save:'/masters/colours/import?commit=1',
    columns:[['colour','Colour'],['shade','Shade group']],
    summary:result=>[result.newCount+' added',result.unchanged+' unchanged',result.conflictCount>0 && result.conflictCount+' conflicts skipped'],
    success:()=> 'Colour master updated.',
  },
};

export default function PlannerReportUpload({kind='pendency'}) {
  const {can} = useAuth();
  const cache = useQueryClient();
  const config=reports[kind];
  const downloadJobwork=kind==='jobwork' && can({permission:'export.reports'});
  const [file,setFile] = useState(null);
  const [reportDate,setReportDate] = useState('');
  const [progress,setProgress] = useState(null);
  const [fileError,setFileError] = useState('');
  const saving = useRef(false);
  const currentPreview=useRef();
  const prepared=useRef();
  useEffect(() => () => currentPreview.current?.abort(), []);
  async function send(url,selected,extra={}) {
    // Keep the original bytes available if the preview expires or the server restarts.
    if (prepared.current?.file !== selected) {
      prepared.current={file:selected, request:kind==='pendency' ? pendencyUploadBody(selected) : {body:selected,headers:{}}};
    }
    const {body, headers} = await prepared.current.request;
    extra.signal?.throwIfAborted();
    const post = (payload, extraHeaders) => plannerHttp.post(url,payload,{timeout:600_000,signal:extra.signal,onUploadProgress:extra.progress,
      headers:{'x-jki':'1','content-type':'application/octet-stream','x-file-name':encodeURIComponent(selected.name),
        ...(extra.reportDate?{'x-erp-report-date':extra.reportDate}:{}),...extraHeaders}});
    let response;
    if (kind==='pendency' && extra.token && prepared.current.file===selected) {
      try { response=await post(null,{'x-pendency-preview':extra.token}); }
      catch (error) {
        // A missing handoff is the only automatic retry, before any save was attempted.
        if (error.status!==410) throw error;
      }
    }
    const {data} = response ?? await withFile(body,{name:selected.name,signal:extra.signal,progress:extra.progress},(payload,more)=>post(payload,{...headers,...more}),uploadExpired);
    if (!data.ok) throw new Error(data.error || 'Report could not be imported.');
    return data;
  }
  const preview = useMutation({mutationFn:({file,signal})=>send(config.preview,file,{signal})});
  // The file prints no date: the check cannot finish, and the date typed here goes with the upload.
  const needsDate = preview.error?.code==='REPORT_DATE_REQUIRED';
  const upload = useMutation({
    mutationFn:() => send(config.save,file,{reportDate:needsDate?reportDate:undefined,token:preview.variables?.file===file ? preview.data?.previewToken : undefined,progress:event=>setProgress(event.progress==null ? null : Math.round(event.progress*100))}),
    onSuccess:() => {
      for (const key of ['unified-orders','source-report','import-catalog','planning-overview','workspace-order','dashboard-overview','job-cards','report','order-hold-eligibility'])
        void cache.invalidateQueries({queryKey:[key]});
    },
    onSettled:() => {saving.current = false;},
  });
  const validation=useMutation({mutationFn:importId=>downloadReport('/workspaces/sources/pendency',{importId,export:'validation'},'pendency-validation.csv')});
  function select(nextFile) {
    if (saving.current) return;
    currentPreview.current?.abort();
    prepared.current=undefined;
    preview.reset();
    upload.reset();
    validation.reset();
    setProgress(null);
    setReportDate('');
    if (!config.accept.split(',').some(ext=>nextFile.name.toLowerCase().endsWith(ext))) {
      setFile(null);
      setFileError('Choose a report in one of the listed file formats.');
      return;
    }
    setFileError('');
    setFile(nextFile);
    const controller = new AbortController();
    currentPreview.current=controller;
    preview.mutate({file:nextFile,signal:controller.signal});
  }
  const today=todayISO();
  const ready=!!file && !upload.isSuccess && !upload.isPending &&
    (needsDate ? isCalendarDate(reportDate) && reportDate<=today : !preview.isError);
  function importReport() {
    if (!ready || saving.current) return;
    saving.current=true;
    // The check is optional. The import validates the file again.
    if (preview.isPending) { currentPreview.current?.abort(); preview.reset(); }
    setProgress(null);
    upload.mutate();
  }
  const validated=preview.data;
  const conflicts=validated?.conflicts || [];
  const result=upload.data;
  const progressInfo=preview.isPending ? {indeterminate:true,total:1,label:'Checking report…'} :
    upload.isPending ? {done:progress ?? 0,total:100,indeterminate:progress==null || progress===100,
    label:progress===100?'Saving report…':progress==null?'Uploading report…':'Uploading report · '+progress+'%'} : null;
  return <>
    <ReportImportHeader kind={kind} actions={downloadJobwork ?
      <a className="text-sm font-medium hover:text-primary" href="/api/export/jobwork.xlsx" download>Download Jobwork Excel</a> :
      kind==='colours' && can(SOURCE_REPORTS[kind]) &&
      <a className="text-sm font-medium hover:text-primary" href="/jki-dyeing/colour-master-template.csv" download>Download template</a>}/>
    {can(SOURCE_REPORTS[kind]) && <>
      <ReportImportToolbar title={upload.isSuccess?'Import complete':preview.isPending?'Validating report…':ready?'Ready to import':needsDate?'Enter the report date':'Choose a report'}
        uploadLabel={kind==='jobwork'?'Import Jobwork':undefined}
        message={validated && [validated.total+' rows', kind==='jobwork' && !result && `${validated.added} new · ${validated.updated} to update · ${validated.closed} to close`,validated.reportDate && 'ERP date '+formatDate(validated.reportDate),
          (validated.review || validated.conflictCount)>0 && (validated.review || validated.conflictCount)+' rows need review'].filter(Boolean).join(' · ')}
        onImport={importReport} ready={ready} busy={upload.isPending} progress={progressInfo}/>
      <Panel className="p-4">
        {kind==='jobwork' && <p className="mb-3 text-sm text-muted-foreground">
          Keep existing IDs when editing the list. Leave IDs blank for new rows. Set Status to Closed to remove an order from future plans.
          Blank cells keep saved values. Upload the same Excel file here.
        </p>}
        <ReportFilePicker id={kind+'-file'} file={file} accept={config.accept} busy={upload.isPending} onSelect={select}/>
        {(fileError || (preview.isError && !needsDate) || upload.isError) && <div className="mt-3"><ErrorState message={fileError || errorMessage(upload.error || preview.error)}/></div>}
        {needsDate && !result && <div className="mt-3 max-w-64">
          <Field label="Report date" htmlFor="pendency-date" hint="This file has no report date. Enter the day it was exported from the ERP.">
            <Input id="pendency-date" type="date" required max={today} value={reportDate} disabled={upload.isPending} onChange={event=>setReportDate(event.target.value)}/>
          </Field>
        </div>}
      </Panel>
      {kind==='jobwork' && !!(result || validated)?.skipped?.length && <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{(result || validated).skipped.length} Jobwork rows skipped · download the current list to reconcile</summary>
        <ul className="mt-2 max-h-64 space-y-1 overflow-auto">
          {(result || validated).skipped.map(row=><li key={row.row}>Row {row.row} · {row.id} · {row.reason}</li>)}
        </ul>
      </details>}
      {result && <Panel className="space-y-2 p-4 text-sm" role="status">
        <p className="font-semibold">{config.success(result)}</p>
        <p>{config.summary(result).filter(Boolean).join(' · ')}</p>
        {kind==='jobwork' && <div className="flex flex-wrap gap-4">
          <ContextLink className="font-medium hover:text-primary" to="/jobwork">View Jobwork</ContextLink>
          {downloadJobwork && <a className="font-medium hover:text-primary" href="/api/export/jobwork.xlsx" download>Download list with IDs</a>}
        </div>}
        {result.planError && <p>{result.planError}</p>}
        {kind==='pendency' && <div className="flex flex-wrap items-center gap-3">
          <ContextLink className="font-medium hover:text-primary" to="/orders/pendency">Open Pendency</ContextLink>
          {result.summary?.invalid>0 && result.importId && can({permission:'export.reports'}) &&
            <Button variant="outline" size="sm" loading={validation.isPending} onClick={()=>validation.mutate(result.importId)}>Download validation errors</Button>}
        </div>}
        {validation.isError && <ErrorState message={errorMessage(validation.error)}/>}
      </Panel>}
      {!!validated?.preview?.length && <Panel>
        <PanelHeader title="Report preview"/>
        <DataTable rows={kind==='jobwork' ? validated.preview.map(row=>({...row,weight:row.kg||'Unverified'})) : validated.preview} columns={config.columns.map(([key,label])=>({key,label}))} searchable={false}/>
      </Panel>}
      {conflicts.length>0 && <details className="rounded-xl border border-border bg-surface p-4 text-sm">
        <summary className="cursor-pointer font-medium">Conflicting shades</summary>
        <ul className="mt-2 space-y-1">{conflicts.map((row,index)=><li key={index}>{row.colour} · Saved {row.existing} · File {row.shade}</li>)}</ul>
      </details>}
    </>}
    <ReportImportHistory kind={kind}/>
  </>;
}

import { useAuth } from '@/hooks/useAuth';
import { SOURCE_REPORTS } from '@/constants/navigation';
import { readU2StockTable } from '@/utils/u2-stock-import';
import { localPageSize } from '@/utils/all-page-size';
import { isCalendarDate, todayISO } from '@/utils/plant-date';
import { openingUploadMetadata } from '@/utils/snapshot-upload';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ReportFilePicker } from '@/components/ui/report-file-picker';
import { ReportImportHeader, ReportImportHistory, ReportImportToolbar } from '@/components/reports/report-import';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ClipboardPaste } from 'lucide-react';
import { yarnService } from '@/services/yarn.service';
import { normalizeOrderBookRows } from '@/services/orders.service';
import { importFileInSession, downloadImportIssues } from '@/services/import-session.service';
import { greigeStockService } from '@/services/greige-stock.service';
import { importsService } from '@/services/imports.service';
import { errorMessage } from '@/services/http/client';
import { parseClipboardTable, readHtmlTables, yieldToBrowser } from '@/utils/spreadsheet';
import { dataTableRows } from '@/utils/import-mappers';
import { formatDate, humanizeKey } from '@/utils/format';
import { parseExcelReport } from '@/utils/parse-excel-report';
import { parseERPFile, withErpOccurrences } from '@/utils/erp-file-parser';
import { IMPORTS } from '@/constants/imports';
import { flattenForPreview, summarize, normalizeRecords } from '@/utils/import-transform';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { DataTable } from '@/components/ui/data-table';
import { EmptyState, Panel, PanelHeader, Stat } from '@/components/ui/panel';



// Multi-part line reports are uploaded as ONE server-side import (validated and published together).
const SESSION_MODULE = { orderbook: 'orders', dyeing: 'dyeing', '/insertDispatch': 'dispatch', '/insertClosedJobCards': 'closing', '/upload-recipe': 'recipe', '/knitting/po/import': 'knitting-planner' };
// Every row of the file is accounted for: file = saved + invalid + repeated; saved = new + updated + unchanged + older.
const sessionResult = (r, { message, invalid = 0, repeated = 0 }) => Object.fromEntries(Object.entries({
    'Rows in file': (r?.received ?? 0) + invalid - (r?.skippedInvalid||0) + repeated, 'Invalid rows not imported': invalid, 'Repeated rows skipped': repeated, 'New lines': r?.created, 'Updated lines': r?.updated, 'Unchanged lines': r?.unchanged,
    'Older report — not applied': r?.stale, 'Repeated or superseded in file': r?.collapsed, 'Review required':r?.reviewRequired, 'Matched across exports':r?.reconciled, 'Non-order document matches':r?.documentMatches, 'Old duplicate copies archived': r?.archived,
    statusCounts: r?.statusCounts, message,
}).filter(([k, v]) => v !== undefined && v !== null && (v !== 0 || ['New lines', 'Updated lines', 'Unchanged lines'].includes(k))));

const MODE_LABELS = {
    stock: { auto: 'Detected automatically', complete: 'Full stock', merge: 'Stock update' },
    opening: { auto: 'Detected automatically', complete: 'All open Job Cards', merge: 'Partial update', reference: 'Save as reference' },
};

export default function ImportsRouter() {
    const { kind = '' } = useParams();
    const {can} = useAuth();
    const def = Object.hasOwn(IMPORTS,kind) ? IMPORTS[kind] : null;
    if (!def) return <EmptyState title="Import not found"/>;
    if (!can(SOURCE_REPORTS[kind])) return <><ReportImportHeader kind={kind}/><ReportImportHistory kind={kind}/></>;
    return <ImportPage key={kind} def={def} kind={kind}/>;
}
function ImportPage({ def, kind }) {
    const queryClient = useQueryClient();
    const reviewRef = useRef(null);
    const parsingFile = useRef(false);
    const savingReport = useRef(false);
    const parsingRequest = useRef(null);
    useEffect(() => () => parsingRequest.current?.abort(), []);
    const [paste, setPaste] = useState('');
    const [previewPage, setPreviewPage] = useState(1);
    const [previewLimit, setPreviewLimit] = useState(50);
    const [previewSearch, setPreviewSearch] = useState('');
    const deferredPreviewSearch = useDeferredValue(previewSearch);
    const [file, setFile] = useState(null);
    const [reportUnit, setReportUnit] = useState('');
    const [printedOpeningUnit, setPrintedOpeningUnit] = useState('');
    const [printedDate, setPrintedDate] = useState('');
    const [printedTime, setPrintedTime] = useState('');
    const [operatorDate, setOperatorDate] = useState('');
    const isGreige = ['greige-u2', 'greige-u3'].includes(def.backend);
    const stockUnit = def.backend === 'greige-u3' ? 'U-3' : 'U-2';
    const stockUnitMismatch = isGreige && reportUnit && reportUnit !== stockUnit && !(stockUnit === 'U-3' && reportUnit === 'U-1');
    const [stockDetail, setStockDetail] = useState(null);
    const [stockTotal, setStockTotal] = useState(null);
    const defaultStockMode = def.backend === 'greige-u2' ? 'auto' : 'complete';
    const [stockMode, setStockMode] = useState(defaultStockMode);
    const [openingMode,setOpeningMode]=useState('auto');
    const unitMismatch = stockUnitMismatch || (def.fullOpeningSnapshot && openingMode !== 'reference' && reportUnit && reportUnit !== '(U-2)');
    // The date printed in the file, or typed once when the file has none. A yarn report is dated by its period.
    const reportDate = printedDate || operatorDate;
    const openingMetadata = openingUploadMetadata({mode:openingMode,reportDate,reportUnit});
    const reportDateText = printedDate && `${formatDate(printedDate)}${printedTime ? `, ${printedTime}` : ''}`;
    const [rows, setRows] = useState([]);
    const [issues, setIssues] = useState([]);
    const [importWarnings, setImportWarnings] = useState([]);
    const [period, setPeriod] = useState({ fromDate: '', toDate: '' });
    const [openingFrom, setOpeningFrom] = useState('');
    const [parsing, setParsing] = useState(false);
    const [progress, setProgress] = useState(null);
    const [result, setResult] = useState(null);
    const [downloading,setDownloading]=useState(false);
    const [uploadError, setUploadError] = useState(null);
    const [duplicateRows, setDuplicateRows] = useState(0);
    const closingRows = useRef([]);

    const finishParse = async (sourceRows, warnings = [], prepared, signal) => {
        const normalized = prepared ?? normalizeRecords(def, sourceRows);
        if (!Array.isArray(normalized?.rows) || !Array.isArray(normalized?.errors)) {
            throw new Error('ERP validation returned invalid rows/errors. Check the selected report format.');
        }
        setImportWarnings([...warnings,...(normalized.warnings||[])]);
        const { rows: rawClean, errors, duplicateRows: repeated = 0 } = normalized;
        if (def.endpoint === '/insertClosedJobCards') closingRows.current = sourceRows;
        let clean = rawClean;
        if (!prepared && ['/insertDispatch','/upload-recipe'].includes(def.endpoint)) {
            // HTML and clipboard imports use the main thread. Count duplicates
            // across the whole file while yielding between batches.
            const seen = new Map();
            clean = [];
            for (let start = 0; start < rawClean.length; start += 800) {
                if (start) await yieldToBrowser(signal);
                clean.push(...withErpOccurrences(rawClean.slice(start, start + 800), seen));
            }
        }
        setDuplicateRows(repeated);
        setPreviewPage(1);
        setPreviewSearch('');
        setUploadError(null);
        setRows(clean);
        setIssues(errors);
        setResult(null);
        if (errors.length && !clean.length) toast.error('No valid rows found. Check the file.');
        else if (!clean.length) toast.error('No data rows found. Check the report and headers.');
    };
    const parseFile = async (selectedFile) => {
        if (parsingFile.current || savingReport.current) return;
        parsingFile.current = true;
        setStockMode(defaultStockMode); setOpeningMode('auto'); setStockDetail(null); setStockTotal(null);
        setFile(selectedFile);
        setReportUnit(''); setPrintedOpeningUnit('');
        setPrintedDate(''); setPrintedTime('');
        setOperatorDate('');
        setPeriod({ fromDate: '', toDate: '' });
        setOpeningFrom('');
        setRows([]);
        setIssues([]);
        setImportWarnings([]);
        setResult(null);
        setUploadError(null);
        setDuplicateRows(0);
        setPreviewPage(1);
        setPreviewSearch('');
        setParsing(true);
        const controller = new AbortController();
        parsingRequest.current = controller;
        try {
            const parsed = await parseERPFile(selectedFile, def, {
                readHtmlTables: file => readHtmlTables(file, controller.signal),
                parseWorkbook: file => parseExcelReport(file, def, controller.signal),
            });
            if (controller.signal.aborted) return;
            if (!Array.isArray(parsed?.rows)) throw new Error('ERP parser returned an invalid result.');
            if (def.backend === 'yarn') setPeriod(parsed.reportPeriod ?? {fromDate:'',toDate:''});
            setReportUnit(parsed.reportUnit || '');
            setStockDetail(parsed.stockDetail ?? null);
            setStockTotal(parsed.stockTotal ?? null);
            if (def.fullOpeningSnapshot) {
                setPrintedOpeningUnit(parsed.reportUnit || '');
                setOpeningFrom(parsed.reportFrom || '');
            }
            setPrintedDate(parsed.reportAsOf || '');
            setPrintedTime(parsed.reportTime || '');
            await finishParse(parsed.rows, parsed.warnings, parsed.normalized, controller.signal);
        } catch (e) {
            setRows([]);
            setIssues([]);
            setUploadError({ message: errorMessage(e) });
        } finally {
            parsingRequest.current = null;
            parsingFile.current = false;
            setParsing(false);
        }
    };
    const pasteData = async () => {
        if (parsingFile.current || savingReport.current) return;
        parsingFile.current = true;
        setParsing(true);
        setStockMode(defaultStockMode); setOpeningMode('auto'); setStockDetail(null); setStockTotal(null);
        setFile(null);
        setReportUnit(''); setPrintedOpeningUnit('');
        setPrintedDate(''); setPrintedTime('');
        setOpeningFrom('');
        setOperatorDate('');
        setImportWarnings([]);
        setUploadError(null);
        try {
            const table = parseClipboardTable(paste);
            if (def.backend === 'greige-u2') { const parsed = readU2StockTable([table], ['Pasted stock']); setStockTotal(parsed.stockTotal); await finishParse(parsed.rows, parsed.warnings); return; }
            const required = def.backend === 'dyeing' ? ['Dyeing Schedule Date', 'Dyeing Schedule No.', 'Order ID'] : [];
            await finishParse(dataTableRows(table, required, def.extra?.unit === 'U-2' ? 2 : 3));
        } catch (e) { setRows([]); setIssues([]); toast.error(errorMessage(e)); }
        finally { parsingFile.current = false; setParsing(false); }
    };
    const sessionModule = SESSION_MODULE[def.backend] ?? SESSION_MODULE[def.endpoint];
    const allowSkippedRows = sessionModule && !def.knittingFormat;
    const upload = useMutation({
        mutationFn: async ({ stockChoice } = {}) => {
            if (def.backend !== 'yarn' && !reportDate) throw new Error('Enter the report date.');
            if (def.fullOpeningSnapshot && !openingMetadata.allowed) throw new Error('Select the unit.');
            setUploadError(null);
            if (!allowSkippedRows && issues.length) throw new Error('Correct invalid rows before uploading.');
            if (sessionModule) {
                if (!rows.length) throw new Error('This file has no valid rows. Correct the file and choose it again.');
                const payload = sessionModule === 'orders' ? normalizeOrderBookRows(rows)
                    : sessionModule === 'closing' ? closingRows.current : rows;
                const out = await importFileInSession({
                    module: sessionModule, rows: payload, fileName: file?.name ?? 'Pasted data',
                    options: { reportAsOf: reportDate, ...(printedDate && printedTime ? { reportTime: printedTime } : {}) }, onProgress: setProgress,
                });
                const invalid = (out.session?.result?.skippedInvalid || 0) + (sessionModule==='closing'?0:issues.length);
                const {issueCount,reviewRequired}=out.session.result;
                const summary=sessionResult(out.session.result, { invalid, repeated: duplicateRows,
                    message: reviewRequired ? `Saved independent records. Check ${reviewRequired} rows before using the disputed quantities.` :
                       invalid ? `Import complete. ${invalid.toLocaleString('en-IN')} invalid rows were not imported.` : 'Import complete.' });
                const importedOn = out.duplicate && out.session?.committedAt ? ` on ${formatDate(out.session.committedAt, true)}` : '';
                if (out.duplicate) summary.message=`This report was already imported${importedOn}. Nothing was changed.`;
                if (issueCount) summary.review={id:out.session.id,count:issueCount};
                return summary;
            }
            if (!rows.length || issues.length) throw new Error('Correct invalid rows before uploading.');
            if (def.backend === 'yarn' && (!period.fromDate || !period.toDate || period.fromDate > period.toDate)) {
                throw new Error('Enter a valid stock report date range (From date must be on or before To date).');
            }
            if (['yarn', 'greige-u2', 'greige-u3'].includes(def.backend) && rows.length > 10000) {
                throw new Error('A stock report must contain at most 10,000 records and be uploaded as one complete snapshot.');
            }
            if(def.fullOpeningSnapshot && rows.length>10000) throw new Error('The Open Job Cards report can have at most 10,000 rows. Ask your administrator before splitting the file.');
            setProgress({ total: rows.length, indeterminate: true, label: 'Validating and saving report…' });
            if (['yarn', 'greige-u2', 'greige-u3'].includes(def.backend)) {
                const source = { reportUnit:reportUnit||undefined, sourceFile:file?.name||'Pasted data',
                    ...(def.backend === 'greige-u2' && stockTotal ? { stockTotal } : {}), stockTime:printedDate&&printedTime||undefined,
                    ...(def.backend === 'greige-u3' && stockDetail ? { stockDetail } : {}) };
                const send = mode => def.backend === 'yarn' ? yarnService.createImportedYarnStock(rows, period, false)
                    : def.backend === 'greige-u2' ? greigeStockService.createU2(rows, reportDate, stockChoice === 'replace', mode, source)
                    : greigeStockService.createU3(rows, reportDate, stockChoice === 'replace', mode, source);
                return await send(stockChoice === 'merge' ? 'merge' : stockMode);
            }
            const saved = await importsService.postRows(def.endpoint, rows, { ...def.extra, reportAsOf: reportDate, ...(def.fullOpeningSnapshot ?
                {...openingMetadata.payload,reportFrom:openingFrom||undefined,reportTime:printedDate&&printedTime||undefined,sourceFile:file?.name || ''} : {}) });
            if (!def.fullOpeningSnapshot || !saved?.skippedRows?.length) return saved;
            return {...saved,skippedRows:saved.skippedRows.map(detail=>({...detail,incoming:rows[detail.row-1],
                action:detail.slipOnly?'Check the original physical lot and ERP status. This slip adds no production quantity.':'Check the Job Card, lot, quantity and slip in ERP and re-export the corrected allocation.'}))};
        },
        onSuccess: (res) => {
            setUploadError(null);
            setResult(res ?? { message: 'Import complete' });
            setRows([]); // Avoid accidental resubmission; the import API uses ERP-keyed upserts.
            setFile(null);
            setPaste('');
            if (res?.archivedReferenceRows > 0) toast.warning('Reference archived only — no active Job Cards were saved.');
            else if (res?.review) toast.warning(res.message);
            else if (res?.skippedRows?.length) toast.warning('Job Cards report saved with exceptions. Review the skipped rows below.');
            else toast.success(String(res?.message ?? 'Import complete'));
            // New ERP data can change any page (dashboard, trackers, stock, reports), so every cached page is refreshed.
            void queryClient.invalidateQueries();
        },
        onError: (e) => { setUploadError({ status: e.status, code: e.code, message: errorMessage(e) }); },
        onSettled: () => { savingReport.current = false; setProgress(null); },
    });
    // Review every ERP row but render only the current preview page.
    // For large files this avoids rendering/flattening thousands of rows at once.
    // Build only while filtering. Drop the search strings on clear or file replacement.
    const filtering = !!deferredPreviewSearch.trim();
    const previewIndex = useMemo(() => filtering
        ? rows.map(row => JSON.stringify(row).toUpperCase()) : null, [filtering, rows]);
    const previewMatches = useMemo(() => {
        const words = deferredPreviewSearch.trim().toUpperCase().split(/\s+/).filter(Boolean);
        if (!words.length) return rows;
        return rows.filter((row, index) => {
            const haystack = previewIndex[index];
            return words.every(word => haystack.includes(word));
        });
    }, [rows, deferredPreviewSearch, previewIndex]);
    const previewEffectiveLimit = localPageSize(previewLimit, previewMatches.length);
    const previewPages = Math.max(1, Math.ceil(previewMatches.length / previewEffectiveLimit));
    const activePreviewPage = Math.min(previewPage, previewPages);
    const previewRows = useMemo(() => previewMatches
        .slice((activePreviewPage - 1) * previewEffectiveLimit, activePreviewPage * previewEffectiveLimit)
        .map(flattenForPreview), [previewMatches, activePreviewPage, previewEffectiveLimit]);
    const previewColumns = useMemo(() => Object.keys(flattenForPreview(rows[0] ?? {})), [rows]);
    const columns = useMemo(() => {
        const orderedPreviewKeys = def.backend === 'greige-u3' ? [
            'itemName', 'uom', 'closing.qtyKgs', 'closing.qty', 'rollDetail.rolls', 'rollDetail.firstReceiptDate', 'rollDetail.lastReceiptDate', 'receipt.qtyKgs', 'issue.qtyKgs',
            'lastReceived.date', 'lastReceived.qtyKgs', 'lastIssue.date', 'lastIssue.qtyKgs',
            'opening.qtyKgs', 'opening.qty',
        ].filter(key => previewColumns.includes(key)) : previewColumns;
        return orderedPreviewKeys.map(key => ({ key, label: humanizeKey(key), align: /qty|kgs/i.test(key) ? 'right' : 'left' }));
    }, [def.backend, previewColumns]);
    const errorRows = Array.isArray(result?.error_rows) ? result.error_rows : [];
    const today = todayISO();
    const defaultMode = isGreige ? defaultStockMode : 'auto';
    const typeLabel = MODE_LABELS[isGreige ? 'stock' : 'opening'][isGreige ? stockMode : openingMode];
    const reportDatesValid = [reportDate, openingFrom, period.fromDate, period.toDate].every(date=>!date || (isCalendarDate(date) && date<=today));
    const missingDate = def.backend !== 'yarn' && !reportDate;
    const canUpload = rows.length > 0 && (!issues.length || !!allowSkippedRows) && !parsing && reportDatesValid &&
        !missingDate && (!def.fullOpeningSnapshot || openingMetadata.allowed) &&
        !unitMismatch &&
        (def.backend !== 'yarn' || (!!period.fromDate && !!period.toDate && period.fromDate <= period.toDate));
    const showUploadFile = def.source !== 'paste' || def.allowFile;
    const showPaste = def.source === 'paste' || def.allowPaste;
    return (<>
      <ReportImportHeader kind={kind}/>
      <ReportImportToolbar
        title={result ? (result.archivedReferenceRows > 0 ? 'Reference report saved' : 'Import completed') : parsing ? 'Validating report…' :
          rows.length ? `${rows.length.toLocaleString('en-IN')} rows ${canUpload ? 'ready to upload' : 'read'}` : 'Choose a file'}
        message={rows.length>0 && missingDate && !result ? 'Enter the report date to upload.' : issues.length
          ? `${issues.length.toLocaleString('en-IN')} rows need review.`
          : unitMismatch ? 'This report is for another unit.'
            : rows.length>0 && !canUpload && !result ? 'Complete the report details below.' : undefined}
        busy={upload.isPending}
        ready={canUpload}
        uploadLabel={def.fullOpeningSnapshot && openingMode==='reference' ? `Archive ${rows.length.toLocaleString('en-IN')} reference rows` :
          rows.length ? `Upload ${rows.length.toLocaleString('en-IN')} rows` : 'Upload report'}
        ariaLabel={rows.length ? `Upload ${rows.length} ERP rows` : 'Upload. Choose a file first.'}
        onPreview={rows.length && !parsing ? ()=>{
          if(reviewRef.current){reviewRef.current.open=true;reviewRef.current.scrollIntoView({block:'start'});}
        } : undefined}
        onImport={()=>{
          if(canUpload && !savingReport.current){savingReport.current=true;upload.mutate({});}
        }}
        progress={parsing ? {total:1,indeterminate:true,label:'Reading and checking report…'} : progress}>
        {rows.length > 0 && (def.backend !== 'yarn' || unitMismatch) && <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
          {printedDate ? <div className="self-center text-sm text-muted-foreground">Report date: <strong className="text-foreground">{reportDateText}</strong></div>
            : <Field label="Report date" htmlFor="report-date" hint="This file has no report date. Enter the day it was exported from the ERP."><Input id="report-date" type="date" required max={today} value={operatorDate} disabled={parsing || upload.isPending} onChange={e=>setOperatorDate(e.target.value)}/></Field>}
          {def.fullOpeningSnapshot && !printedOpeningUnit && <Field label="Unit" htmlFor="opening-unit"><Select id="opening-unit" value={reportUnit} onChange={e=>setReportUnit(e.target.value)}><option value="">Select unit</option>{['U-1','U-2','U-3'].map(u=><option key={u} value={`(${u})`}>{u}</option>)}</Select></Field>}
          {(def.fullOpeningSnapshot || isGreige) && <details className="self-center text-sm text-muted-foreground">
            <summary className="cursor-pointer">{isGreige ? 'Stock type' : 'Report type'}: <strong className="text-foreground">{typeLabel}</strong></summary>
            <Select id="import-mode" className="mt-2" aria-label={isGreige ? 'Stock type' : 'Report type'} value={isGreige ? stockMode : openingMode} disabled={upload.isPending} onChange={e=>{(isGreige?setStockMode:setOpeningMode)(e.target.value);setUploadError(null);}}>
              {defaultMode==='auto' && <option value="auto">Detect automatically</option>}
              <option value="complete" disabled={!isGreige&&!!openingFrom}>{MODE_LABELS[isGreige?'stock':'opening'].complete}</option><option value="merge">{MODE_LABELS[isGreige?'stock':'opening'].merge}</option>{!isGreige&&<option value="reference">Save as reference</option>}
            </Select>
            {openingFrom && <p className="mt-1">The ERP report starts on {formatDate(openingFrom)}. Older open cards are kept.</p>}
          </details>}
          {unitMismatch && <p role="alert" className="text-sm text-red-700">This report is for another unit. Choose the {stockUnit} report.</p>}
        </div>}
        {!reportDatesValid && <p role="alert" className="mt-3 text-sm text-danger">Report dates must be valid and on or before today.</p>}
        {importWarnings.length > 0 && <details className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"><summary className="cursor-pointer font-medium">{importWarnings.length} {importWarnings.length === 1 ? 'note' : 'notes'} about this report</summary><ul className="mt-2 list-disc space-y-1 pl-4">{importWarnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></details>}
      </ReportImportToolbar>
      {def.knittingFormat === 'planning' && <div className="mb-4 rounded-lg border border-border bg-surface p-4 text-sm">
        <p className="font-semibold">Unit-3 uses only the consolidated PO sheet</p>
        <p className="mt-1 text-muted-foreground">Update the same workbook and reimport it to refresh the status. The weekly machine grids, job card linking and separate completion sheets are not required.</p>
      </div>}
      <Panel>
        <PanelHeader title="Choose file"/>
        <div className="flex flex-col gap-5 p-4">
          {showUploadFile && <ReportFilePicker id="file" file={file} accept={def.accept} busy={parsing || upload.isPending} onSelect={parseFile}/>}
          {showPaste && <details className="rounded-md border border-border p-3"><summary className="cursor-pointer text-sm font-medium">Paste Excel data</summary><div className="mt-3 flex flex-col gap-3">
              
              <Field label="Excel data" htmlFor="paste" hint="Select the table in Excel, press Ctrl+C, then paste here (include the header row).">
                <Textarea id="paste" rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} className="font-mono text-xs" placeholder="Paste tab-separated rows…"/>
              </Field>
              <div><Button variant="outline" disabled={!paste.trim() || parsing || upload.isPending} onClick={pasteData}><ClipboardPaste aria-hidden="true"/>Use pasted rows</Button></div>
          </div></details>}
          {def.backend === 'yarn' && rows.length > 0 && <div className="grid gap-4 rounded-lg border border-border bg-muted/30 p-4 sm:grid-cols-2">
              <Field label="Report from date" htmlFor="report-from"><Input id="report-from" type="date" max={period.toDate && period.toDate<today ? period.toDate : today} disabled={parsing || upload.isPending} value={period.fromDate} onChange={(e) => setPeriod((p) => ({ ...p, fromDate: e.target.value }))}/></Field>
              <Field label="Report to date" htmlFor="report-to"><Input id="report-to" type="date" min={period.fromDate || undefined} max={today} disabled={parsing || upload.isPending} value={period.toDate} onChange={(e) => setPeriod((p) => ({ ...p, toDate: e.target.value }))}/></Field>
              <p className="text-xs text-muted-foreground sm:col-span-2">Use the date range printed on the report.</p>
          </div>}

        </div>
      </Panel>
      {duplicateRows > 0 && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{duplicateRows} repeated identical job-card row(s) skipped during preview. Distinct orders sharing the same Job Card No. are retained.</p>}
      {def.backend === 'greige-u2' && rows.length > 0 && <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"><span>{rows.filter(r=>r.erpFabricName).length} mapping names in file</span><span>{rows.filter(r=>!r.erpFabricName).length} without mapping in file</span><span>{rows.filter(r=>r.currentStock<0).length} negative adjustments retained</span></div>}
      {uploadError && <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"><strong>Could not import. </strong><span>{uploadError.code==='REPLICA_SET_REQUIRED'?'Database is not ready. Contact your administrator.':uploadError.code==='JOBCARD_LEGACY_INDEX'?'Job Card database needs an index update. Contact your administrator.':uploadError.message}</span>{isGreige && uploadError.code==='STOCK_SHRINK_CONFIRM' && <div className="mt-2 flex flex-wrap gap-2">{[['replace','Replace stock'],['merge','Save as stock update']].map(([stockChoice,label])=><Button key={stockChoice} size="sm" variant="outline" disabled={upload.isPending||!canUpload} onClick={()=>{if(!savingReport.current){savingReport.current=true;upload.mutate({stockChoice});}}}>{label}</Button>)}</div>}{file && rows.length>0 && <p className="mt-1 text-xs">The file is still selected.</p>}{['REPLICA_SET_REQUIRED','JOBCARD_LEGACY_INDEX'].includes(uploadError.code)&&<details className="mt-2"><summary>Technical details</summary><p>{uploadError.message}</p><p>Back up MongoDB before running the documented database setup or migration.</p></details>}</div>}
      {!!issues.length && <details className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" open={!allowSkippedRows || (!rows.length && !result)}>
          <summary className="cursor-pointer font-medium">{issues.length} invalid {issues.length===1?'row':'rows'} {allowSkippedRows ? (result?'skipped':'will be skipped') : '— correct the file'}</summary>
          <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-auto pl-5">{issues.slice(0,30).map((issue,index)=><li key={index}>{issue}</li>)}</ul>
          <button type="button" className="mt-2 underline" onClick={() => { const url=URL.createObjectURL(new Blob([issues.join('\n')],{type:'text/plain'})); const link=document.createElement('a');link.href=url;link.download='ERP-import-validation-errors.txt';link.click();URL.revokeObjectURL(url); }}>Download errors</button>
      </details>}
      {(rows.length > 0 || parsing) && <details ref={reviewRef} className="min-w-0 scroll-mt-24 rounded-lg border border-border bg-surface p-3"><summary className="cursor-pointer font-medium text-sm">Preview data ({rows.length.toLocaleString('en-IN')} rows)</summary><div className="mt-3"><DataTable
          rows={previewRows}
          columns={columns}
          isLoading={parsing}
          title="Preview"
          description={`${previewMatches.length.toLocaleString('en-IN')} of ${rows.length.toLocaleString('en-IN')} rows`}
          searchable={false}
          toolbar={<div className="min-w-0"><label className="sr-only" htmlFor="erp-preview-search">Search all preview rows</label><Input id="erp-preview-search" className="h-9 w-full sm:w-60" value={previewSearch} onChange={e => {setPreviewSearch(e.target.value);setPreviewPage(1);}} placeholder="Search all ERP rows…" aria-label="Search all ERP rows" /></div>}
          serverPagination={{
              pagination: { totalEntries: previewMatches.length, currentPage: activePreviewPage, limit: previewLimit },
              onPageChange: setPreviewPage,
              onPageSizeChange: size => { setPreviewLimit(size); setPreviewPage(1); },
              disabled: parsing || upload.isPending,
          }}
          emptyDescription="No ERP rows match your preview search."
          maxHeight="55vh"
      /></div></details>}
      {result?.review && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <Button size="sm" variant="outline" disabled={downloading} onClick={async()=>{
              setDownloading(true);
              try {await downloadImportIssues(result.review);}
              catch (e) {toast.error(errorMessage(e));}
              finally {setDownloading(false);}
          }}>{downloading?'Preparing download…':`Download ${result.review.count} rows with reasons and actions`}</Button>
      </div>}
      {result && <>
          {def.fullOpeningSnapshot && <div role="status" className="rounded-lg border border-border bg-surface p-4 text-sm">
            <p className="font-semibold">{result.archivedReferenceRows > 0 ? 'Saved for reference' : result.duplicate ? 'Job Cards report already saved' : result.skippedRows?.length ? 'Job Cards report saved with exceptions' : result.completeSnapshot ? 'All open Job Cards saved' : 'Job Cards update saved'}</p>
            <p className="mt-1 text-muted-foreground">{result.archivedReferenceRows > 0 ? 'For planning, export a current Job Cards report for the same unit.' : `${result.created ?? 0} added · ${result.updated ?? 0} updated · ${result.unchanged ?? 0} unchanged. ${result.preservedSlips ? result.preservedSlips+" prior chemical slip dates retained. " : ""}Planning reconciles issued lots automatically.`}</p>
            {result.scopeReason && <p className="mt-1 text-muted-foreground">{result.scopeReason}</p>}
            {!!result.skippedRows?.length && <details className="mt-2 text-amber-900">
              <summary className="cursor-pointer">{result.skippedRows.every(x=>x.slipOnly) ? result.skippedRows.length+' zero-quantity slip reference(s) · Verify the original lot' : result.skippedRows.length+' Job Card exceptions · Check the affected allocations'}</summary>
              <Button size="sm" variant="outline" onClick={()=>{
                  const link=document.createElement('a');
                  link.href=URL.createObjectURL(new Blob([JSON.stringify(result.skippedRows,null,2)],{type:'application/json'}));
                  link.download='Open-Job-Card-review.json';
                  link.click();
                  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
              }}>Download Job Card issues</Button>
              <ul className="max-h-64 overflow-auto">{result.skippedRows.map((x,i)=><li key={i}>{x.orderId && 'Order '+x.orderId+' · '}{x.reason}</li>)}</ul>
            </details>}
            <div className="mt-2"><Link className="font-medium text-primary hover:underline" to="/planning/jki-dyeing">Open Planning Overview</Link></div>
          </div>}
          {isGreige && <div role="status" className="rounded-lg border border-border bg-surface p-4 text-sm">
            <p className="font-semibold">{result.duplicateReport ? 'This stock report was already imported' : result.stockComplete ? 'Full stock report saved' : 'Stock updated. Items not in this report were kept'}</p>
            <p className="mt-1 text-muted-foreground">{result.totalItems} current records · {result.created} added · {result.updated} updated · {result.unchanged} unchanged{result.stockComplete ? '' : ` · ${result.retained} kept from earlier reports`}.</p>
            <p className="mt-1 text-muted-foreground">{result.note}</p>
            <div className="mt-2"><Link className="font-medium text-primary hover:underline" to="/planning/jki-dyeing">Open Planning Overview</Link></div>
          </div>}
          {!isGreige && !def.fullOpeningSnapshot && <div role="status" className="rounded-lg border border-border bg-surface p-3 text-sm"><p className="font-medium">{result.message || 'Import complete.'}</p><div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">{summarize(Object.fromEntries(Object.entries(result).filter(([key,value])=>key!=='message' && (typeof value==='number' || Array.isArray(value))))).map(([label,value])=><Stat key={label} label={label} value={value}/>)}</div></div>}
          {errorRows.length > 0 && <DataTable rows={errorRows} columns={Object.keys(errorRows[0]).map((key) => ({ key, label: key }))} title="Rejected rows" exportName="import-errors"/>}
      </>}
      <ReportImportHistory kind={kind}/>
    </>);
}

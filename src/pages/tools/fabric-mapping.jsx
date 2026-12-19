import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Search } from 'lucide-react';
import { requiredFabricRows, mappingCandidates, matchesFabricMappingSearch, matchesFabricMappingStatus, erpFabricRecords, searchErpFabricRecords, reviewKey } from '@/utils/planner-fabric-review';
import { inventoryService } from '@/services/inventory.service';
import { errorMessage, plannerHttp } from '@/services/http/client';
import { useAuth } from '@/hooks/useAuth';
import { WorkspaceBack } from '@/components/ui/workspace-navigation';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { DataTable } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Badge, PageHeader, LoadingState, ErrorState, EmptyState, Panel } from '@/components/ui/panel';

const missingStockHelp = 'If the fabric is missing, add it to the U-2 stock Excel file, import the updated file, then search again.';
const mappingQuery = ['fabric-mappings'];
const integer = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 });
const kg = value => Number.isFinite(value) ? integer.format(value) + ' KG' : '—';
const deferredQuery = ['planner-fabric-review'];
const linkButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-muted focus-visible:outline-2';
const stockKey = row => JSON.stringify([row.sourceUnit, reviewKey(row.FabricId), reviewKey(row.FabricName)]);
const canMap = (can, row) => can({allowedRoles:row.sourceUnit === 'U-2' ? ['unit2','master'] : row.sourceUnit === 'U-3' ? ['unit3','master'] : []});

function MappingStatus({ row }) {
    if (row.mappingConflict) return <Badge tone="warning">Check Mapping</Badge>;
    if (!row.ERP_Name) return <Badge>Not Mapped</Badge>;
    return <Badge tone="success">Mapped</Badge>;
}
function StockBalance({ row }) {
    if (row.retainedStock || !row.stockAsOf) return <span className="text-muted-foreground">Needs verification</span>;
    if (row.uom !== 'KGS' || !Number.isFinite(row.currentStock)) return <span className="text-muted-foreground">KG unverified</span>;
    if(row.currentStock<=0)return <span className="text-accent">Stock short · {kg(row.currentStock)}</span>;
    return <span className="tabular">{kg(row.currentStock)} <span className="text-xs text-muted-foreground">reported</span></span>;
}
function SaveMappingDialog({ row, target, targetId, onClose, onSaved }) {
    const qc = useQueryClient();
    const { isAdmin, can } = useAuth();
    const [name, setName] = useState(target || row.ERP_Name || '');
    const [bulk,setBulk]=useState([]);
    const [addAlias,setAddAlias]=useState(true);
    const [selectedId,setSelectedId] = useState(targetId||'');
    const [reason, setReason] = useState('');
    const typed = useDeferredValue(name);
    const erpNames = useQuery({queryKey:['erp-names'],queryFn:({signal})=>inventoryService.erpGreigeNames({signal})});
    const mappingRows = useQuery({queryKey:mappingQuery,staleTime:15000,queryFn:inventoryService.fabricMappings});
    const requirements = useQuery({queryKey:[...deferredQuery,'plan'],staleTime:15000,queryFn:({signal})=>readReview('plan',signal),enabled:row.sourceUnit==='U-2'});
    const erpRecords = useMemo(()=>erpFabricRecords([...(targetId?[{FabricName:target,FabricId:targetId}]:[]),
        ...(requirements.data?.byFabric||[]).filter(r=>r.fabricId).map(r=>({FabricName:r.fabric,FabricId:r.fabricId})),
        ...(requirements.data?.unmatched||[]),...(erpNames.data||[])],mappingRows.data||[]),[target,targetId,requirements.data,erpNames.data,mappingRows.data]);
    const erpResults = useMemo(()=>searchErpFabricRecords(erpRecords,typed).slice(0,12),[erpRecords,typed]);
    const ids = erpRecords.filter(record=>record.FabricId&&reviewKey(record.FabricName)===reviewKey(name));
    const erpId = targetId || (ids.length===1 ? ids[0].FabricId : ids.find(record=>record.FabricId===selectedId)?.FabricId);
    const aliasOption=row.sourceUnit==='U-2' && row.ERP_Name && !row.mappingConflict && reviewKey(row.ERP_Name)!==reviewKey(name);
    const correction = row.mappingConflict || (!addAlias || !aliasOption) && (!!row.ERP_Name && reviewKey(row.ERP_Name) !== reviewKey(name));
    const canBulk=row.sourceUnit==='U-2' && !correction && (!row.ERP_Name || aliasOption && addAlias);
    const save = useMutation({
        mutationFn: () => inventoryService.saveFabricMapping(row, name.trim(), reason.trim(),!!aliasOption && addAlias,canBulk?bulk:[],erpId),
        onSuccess: () => {
            for (const queryKey of [mappingQuery, ['erp-names'], ['greige-stock'], deferredQuery]) void qc.invalidateQueries({ queryKey });
            onSaved(name.trim());
        },
    });
    const knownName = row.sourceUnit !== 'U-2' || !!target || erpRecords.some(record => reviewKey(record.FabricName) === reviewKey(name));
    const valid = knownName && !!name.trim() && (!ids.length || !!erpId) && (!correction || (isAdmin && reason.trim().length >= 5));
    const close = () => { if (!save.isPending) onClose(); };
    return <Dialog open onOpenChange={open => { if (!open) close(); }} title={target ? 'Verify fabric match' : 'Map fabric'}
        description={row.sourceUnit + ' · ' + row.FabricName + (row.FabricId ? ' · '+row.FabricId : '')}
        footer={<><Button variant="outline" onClick={close} disabled={save.isPending}>Back</Button><Button form="save-fabric" type="submit" disabled={!valid} loading={save.isPending}>Verify and save</Button></>}>
        <form id="save-fabric" className="space-y-4" onSubmit={event => { event.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
            <div className="rounded-lg bg-muted px-4 py-3 text-sm"><StockBalance row={row}/>{row.stockAsOf && <span className="ml-1 text-xs text-muted-foreground"> · {row.stockAsOf}</span>}</div>
            {target ? <div><p className="text-xs font-medium text-muted-foreground">Required ERP fabric</p><p className="font-semibold break-words">{target}{targetId?' · '+targetId:''}</p></div> :
                <div className="space-y-2">
                    <Field label="Search ERP fabrics" htmlFor="mapping-erp"><Input id="mapping-erp" value={name} maxLength={500} onChange={e => {setSelectedId('');setName(e.target.value)}} placeholder="Fabric ID, ERP name, or alias"/></Field>
                    {erpNames.isPending||mappingRows.isPending ? <p role="status" className="text-xs text-muted-foreground">Loading ERP fabric records…</p> :
                        erpNames.isError||mappingRows.isError ? <p role="alert" className="text-sm text-danger">{errorMessage(erpNames.error||mappingRows.error)}</p> :
                        typed.trim() ? erpResults.length ? <div className="max-h-56 divide-y divide-border overflow-auto rounded-lg border border-border" aria-label="ERP fabric search results">
                            {erpResults.map(record=><button type="button" key={stockKey(record)} aria-pressed={reviewKey(name)===reviewKey(record.FabricName) && (!record.FabricId || erpId===record.FabricId)}
                                onClick={()=>{setSelectedId(record.FabricId);setName(record.FabricName)}} className="block w-full px-3 py-2 text-left hover:bg-muted aria-pressed:bg-muted">
                                <span className="block break-words text-sm font-medium">{record.FabricName}</span>
                                {record.FabricId&&<span className="block text-xs text-muted-foreground">Fabric ID · {record.FabricId}</span>}
                                {record.aliases.length>0&&<span className="block break-words text-xs text-muted-foreground">{record.aliases.slice(0,3).join(' · ')}</span>}
                            </button>)}
                        </div> : <p className="text-xs text-muted-foreground">No ERP records match. {row.sourceUnit === 'U-2' ? 'Select an existing ERP name or map the order from Required fabrics.' : 'You can still enter a verified fabric name.'}</p> :
                        <p className="text-xs text-muted-foreground">Type an ID, fabric name, or alias to find ERP records.</p>}
                </div>}
            {aliasOption && <Field label="Existing ERP name" htmlFor="alias-mode">
              <Select id="alias-mode" value={addAlias?'add':'replace'} onChange={e=>setAddAlias(e.target.value==='add')}>
                <option value="add">Add alias · keep {row.ERP_Name}</option>
                {isAdmin && <option value="replace">Replace mapping and clear previous aliases</option>}
              </Select>
            </Field>}
            {canBulk && !!erpResults.length && <details><summary>Apply to more ERP names ({bulk.length})</summary>
              <div className="max-h-40 overflow-auto">{[...new Set([...bulk,...erpResults.filter(r=>!r.FabricId).map(r=>r.FabricName)])].filter(n=>n!==name).map(n=>
                <label key={n} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={bulk.includes(n)}
                  onChange={e=>{setBulk(e.target.checked?[...bulk,n]:bulk.filter(v=>v!==n))}}/>{n}</label>)}</div>
            </details>}
            {!!row.history?.length && <details><summary>Mapping history</summary>{row.history.slice().reverse().map((entry,i)=><p key={i} className="break-words text-sm">{entry.at?.slice(0,10)} · {entry.after} · {entry.reason}</p>)}</details>}
            {correction && <div className="space-y-2">
                <p className="text-sm text-accent">Current mapping · {row.ERP_Name || row.workbookERPName || 'conflicting workbook names'}</p>
                {row.workbookERPName && row.workbookERPName !== row.ERP_Name && <p className="text-xs text-muted-foreground">Workbook · {row.workbookERPName}</p>}
                {isAdmin ? <Field label="Correction evidence" htmlFor="mapping-reason"><Input id="mapping-reason" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="Store reference or verified specification"/></Field> :
                    <p className="text-sm">Ask an administrator to record this correction.</p>}
            </div>}
            {!targetId && ids.length>1 && <Field label="ERP Fabric ID" htmlFor="erp-id"><Select id="erp-id" value={selectedId} onChange={e=>setSelectedId(e.target.value)}>
                <option value="">Select Fabric ID</option>{ids.map(r=><option key={r.FabricId}>{r.FabricId}</option>)}
            </Select></Field>}
            {!correction && row.sourceUnit==='U-2' && can({allowedRoles:['master']}) &&
              <details><summary>Verify a label difference</summary><Input aria-label="Specification reference" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} placeholder="Specification reference"/></details>}
            <p className="text-sm">Check GSM, width and construction before saving.</p>
            {save.isError && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{errorMessage(save.error)}</p>}
        </form>
    </Dialog>;
}

function AllFabricMappings() {
    const { can } = useAuth();
    const mappings = useQuery({ queryKey:mappingQuery,staleTime:15000, queryFn:inventoryService.fabricMappings });
    const [selected, setSelected] = useState(null);
    const [params,update]=useWorkspaceQuery();
    const filter=params.get('status')||'all',unit=params.get('unit')||'all',q=params.get('q')||'';
    const rows = useMemo(() => (mappings.data ?? []).filter(row =>
        matchesFabricMappingSearch(row,q) && (unit === 'all' || row.sourceUnit === unit) &&
        matchesFabricMappingStatus(row,filter)),
        [mappings.data, unit, filter,q]);
    const columns = [
        { key:'FabricName', label:'Stock fabric', className:'whitespace-normal' },
        ...(rows.some(row=>row.sourceUnit==='U-2'&&row.FabricId) ? [{key:'FabricId',label:'Fabric ID'}] : []),
        { key:'sourceUnit', label:'Unit' },
        { key:'ERP_Name', label:'ERP fabric', className:'whitespace-normal', render:row=>[row.ERP_Name,...(row.approvedAliases||[])].filter(Boolean).join(' · ')||'—' },
        { key:'currentStock', label:'Reported balance', align:'right', render:row => <StockBalance row={row}/> },
        { key:'source', label:'Status', render:row => <MappingStatus row={row}/> },
        { key:'action', label:'', sortable:false, render:row => canMap(can,row) && <Button variant="outline" size="sm" onClick={() => setSelected(row)}>Edit</Button> },
    ];
    return <>
        <PageHeader title="Fabric Mapping" description="Select a stock fabric to add or edit its ERP names." actions={<><Link className={linkButton} to="?scope=plan">Required fabrics</Link>
          <WorkspaceBack fallback="/stock/greige"/></>}/>
        <DataTable title="Stock aliases" rows={rows} columns={columns} exportName="fabric-mappings" searchable={false}
            emptyDescription={unit !== 'U-3' ? missingStockHelp : undefined}
            isLoading={mappings.isPending} error={mappings.error ? errorMessage(mappings.error) : null} onRetry={() => mappings.refetch()}
            toolbar={<><Input aria-label="Search fabric IDs, names, and aliases" value={q} onChange={e=>update({q:e.target.value||null})} placeholder="Search IDs, names, aliases…"/>{q&&<Button variant="ghost" size="sm" onClick={()=>update({q:null})}>Show all fabrics</Button>}<Select aria-label="Stock unit" value={unit} onChange={e => update({unit:e.target.value})}><option value="all">Both units</option><option>U-2</option><option>U-3</option></Select><Select aria-label="Mapping status" value={filter} onChange={e => update({status:e.target.value})}><option value="all">Any status</option><option value="mapped">Mapped</option><option value="unmapped">Unmapped</option><option value="review">Conflicts</option></Select></>}
            mobileRow={row => <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0 flex-1"><p className="break-words font-medium">{row.FabricName}</p>{row.FabricId&&<p className="text-xs text-muted-foreground">Fabric ID · {row.FabricId}</p>}<p className="mt-1 break-words text-xs text-muted-foreground">{row.sourceUnit} · {row.ERP_Name || 'Unmapped'}</p></div>
                {canMap(can,row) && <Button variant="outline" size="sm" onClick={() => setSelected(row)}>Edit</Button>}
            </div>}/>
        {selected && <SaveMappingDialog key={stockKey(selected)} row={selected} onClose={() => setSelected(null)} onSaved={() => setSelected(null)}/>}
    </>;
}

function CandidateDialog({ target, targetId, onClose, onSaved }) {
    const { can } = useAuth();
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState(null);
    const typed = useDeferredValue(search);
    const mappings = useQuery({queryKey:mappingQuery,staleTime:15000,queryFn:inventoryService.fabricMappings});
    const candidates = useMemo(() => mappingCandidates((mappings.data ?? []).filter(row => row.sourceUnit === 'U-2'), target, typed,targetId), [mappings.data, target, typed,targetId]);
    if (selected) return <SaveMappingDialog key={stockKey(selected)} row={selected} target={target} targetId={targetId} onClose={() => setSelected(null)} onSaved={onSaved}/>;
    return <Dialog open onOpenChange={open => { if (!open) onClose(); }} title="Match fabric" description={target} className="sm:max-w-2xl">
        <div className="space-y-4">
            {!can({allowedRoles:['unit2','master']}) && <p>Ask a U-2 stock user or administrator to save the match.</p>}
            <Field label="Search U-2 IDs, names, and aliases" htmlFor="match-search"><Input id="match-search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Fabric ID, name, or alias"/></Field>
            {!typed.trim() && <h3 className="font-semibold">Suggested matches</h3>}
            {mappings.isPending ? <LoadingState label="Loading stock names…"/> : mappings.isError ? <ErrorState message={errorMessage(mappings.error)} onRetry={() => mappings.refetch()}/> :
                candidates.length ? <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                    {candidates.slice(0,40).map(row => <button type="button" key={stockKey(row)} disabled={!canMap(can,row)} onClick={() => setSelected(row)}
                        className="flex w-full items-center justify-between gap-4 p-3 text-left hover:bg-muted focus-visible:-outline-offset-2 disabled:opacity-60">
                        <span className="min-w-0"><span className="block break-words text-sm font-medium">{row.FabricName}</span>
                            {row.FabricId&&<span className="block text-xs text-muted-foreground">Fabric ID · {row.FabricId}</span>}
                            <span className="block text-xs text-muted-foreground">{row.sourceUnit} · <StockBalance row={row}/></span>
                            {row.aliases?.length>0&&<span className="block break-words text-xs text-muted-foreground">{row.aliases.slice(0,3).join(' · ')}</span>}</span>
                        <span className="shrink-0"><MappingStatus row={row}/></span>
                    </button>)}
                </div> : <EmptyState title="No matching U-2 fabric" description={missingStockHelp}/>}
            {candidates.length > 40 && <p className="text-sm text-muted-foreground">Narrow your search to see more results.</p>}
        </div>
    </Dialog>;
}

async function readReview(scope, signal) {
    const {data} = await plannerHttp.get(scope === 'issue' ? '/issue' : '/greige', {signal});
    if (data?.ok !== true) throw new Error(data?.error || 'Unable to read the saved plan.');
    return data;
}
const requirementKey = row => JSON.stringify([reviewKey(row.fabric),reviewKey(row.fabricId)]);
const requiredColumns = [
    { key:'fabric', label:'Required fabric',render:r=>[r.fabric,r.fabricId].filter(Boolean).join(' · '), className:'whitespace-normal' },
    { key:'suggested', label:'Suggested U-2 fabric', render:r=>r.suggested||'—' },
    { key:'lots', label:'Lots', align:'right' },
    { key:'kg', label:'Required KG', align:'right', render:row => kg(row.kg) },
];
function PlannerFabricReview({ scope, requestedFabric }) {
    const {can}=useAuth();
    const allowed=can({allowedRoles:['unit2','master']});
    const issueScope = scope === 'issue';
    const review = useQuery({queryKey:[...deferredQuery,scope],queryFn:({signal}) => readReview(scope,signal),staleTime:0,refetchInterval:({state:{data:d}})=>d?.issue?.stale || d?.stockSynced===false || d?.issue?.stockSynced===false ? 10000 : false});
    const [selection, setSelection] = useState(allowed&&requestedFabric?{fabric:requestedFabric}:null);
    const [saved, setSaved] = useState(new Set());
    const data = review.data;
    const report = issueScope ? data?.issue?.greigeReport : data?.report;
    const required = useMemo(() => {
        if (issueScope) return requiredFabricRows(data?.issue).map(row=>({...row,suggested:row.mappingConflict?'Check mapping':data?.issue?.suggest?.[row.fabric]}));
        if (!report?.ok) return [];
        const rows=(data?.byFabric||[]).filter(r=>String(r.key).startsWith('unmatched:') && r.stock==null);
        if(rows.length)return rows.map(r=>({...r,kg:r.need,suggested:data?.suggest?.[r.fabric]}));
        return (data?.unmatched||[]).map(fabric=>({fabric,suggested:data?.suggest?.[fabric]}));
    }, [data, issueScope, report?.ok]);
    const matches=selection?required.filter(r=>reviewKey(r.fabric)===reviewKey(selection.fabric) &&
        (!selection.fabricId||reviewKey(r.fabricId)===reviewKey(selection.fabricId))):[];
    const target=matches.length===1?matches[0]:null;
    const back = issueScope ? '/planning/jki-dyeing/issue' : '/planning/jki-dyeing/greige/short';
    const stale = data?.issue?.stale || data?.issue?.stockSynced === false || data?.stockSynced === false;
    function actionFor(row) {
        return stale && saved.has(requirementKey(row)) ? <span className="inline-flex items-center gap-1 text-xs font-medium text-success"><Check aria-hidden="true" size={14}/>Saved</span> :
            <Button size="sm" variant="outline" onClick={() => setSelection(row)}>Map</Button>;
    }
    return <>
        <PageHeader title="Fabric Mapping" description={issueScope ? 'Unresolved fabrics on the selected issue day.' : 'Unresolved fabrics in the displayed shortage horizon.'}
            actions={<WorkspaceBack fallback={back}/>}/>
        {review.isPending ? <LoadingState label="Loading required fabrics…"/> : review.isError ? <ErrorState message={errorMessage(review.error)} onRetry={() => review.refetch()}/> :
            !report?.ok ? <Panel><EmptyState title="Verify greige stock" description={report?.error || 'Open Planning Data to review the stock reports.'} action={<Link className={linkButton} to="/planning/jki-dyeing/nath">Planning Data</Link>}/></Panel> : <>
                {(saved.size > 0 || stale) && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
                    <p>{saved.size > 0 ? 'Mapping saved for all matching orders. Stock updates after the planner refreshes.' : 'Saved stock review. Generate a current plan before issuing.'}</p>
                    <Link className={linkButton} to="/planning/jki-dyeing/nath">Re-plan<ArrowRight aria-hidden="true" size={16}/></Link>
                </div>}
                <DataTable title="Unmatched Fabrics" rows={required} columns={allowed?[...requiredColumns,{key:'action',label:'',sortable:false,render:actionFor}]:requiredColumns}
                    emptyTitle="All required fabrics matched" mobileRow={row => <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0 flex-1"><p className="break-words font-medium">{[row.fabric,row.fabricId].filter(Boolean).join(' · ')}</p><p className="mt-1 text-xs text-muted-foreground">{row.lots ?? '—'} lots · {kg(row.kg)}</p></div>{allowed&&actionFor(row)}
                    </div>}/>
            </>}
        {target && <CandidateDialog target={target.fabric} targetId={target.fabricId} onClose={()=>setSelection(null)}
            onSaved={()=>{setSaved(current=>new Set([...current,requirementKey(target)]));setSelection(null)}}/>}
    </>;
}

export default function FabricMappingPage() {
    const [params] = useSearchParams();
    const scope = params.get('scope');
    const fabric = params.get('fabric') || params.get('q') || '';
    return scope === 'issue' || scope === 'plan'
        ? <PlannerFabricReview key={scope + fabric} scope={scope} requestedFabric={fabric}/>
        : <AllFabricMappings/>;
}

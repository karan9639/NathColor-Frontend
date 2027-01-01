import { ScanButton } from '@/components/production/scan-button';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Clock3, Search, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useUrlSearch } from '@/hooks/use-workspace-query';
import { searchDestinations } from '@/constants/search-registry';
import { ContextLink, captureReturnState, useWorkspaceBack } from '@/components/ui/workspace-navigation';
import { Input, Select } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/panel';
import { http } from '@/services/http/client';

const categories={
  all:'All results',features:'Pages and features',reports:'Reports',orders:'Orders',jobCards:'Job Cards',
  batches:'Lots and batches',inventory:'Inventory',production:'Production',dispatch:'Dispatch',master:'Master Data',
};
const maxSuggestions=8;
const historyLimit=Math.min(50,Math.max(1,Math.trunc(Number(import.meta.env.VITE_SEARCH_HISTORY_LIMIT)) || 6));
const searchKey=term=>term.trim().replace(/\s+/g,' ').toLocaleLowerCase();
function stored(key) {
  try {
    const entries=JSON.parse(sessionStorage.getItem(key)||'[]').filter(item=>typeof item==='string' && item.trim());
    return [...new Map(entries.reverse().map(term=>[searchKey(term),term])).values()].reverse().slice(0,historyLimit);
  }
  catch {return [];}
}
function Result({entry,index,active,onOpen}) {
  return <li>
    <ContextLink id={'search-result-'+index} to={entry.path} onClick={onOpen} aria-current={active?'true':undefined}
      className={'flex min-w-0 items-center gap-3 rounded-md px-3 py-2.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary '+(active?'bg-primary-soft':'')}>
      <span className="min-w-0 grow break-words"><span className="block text-sm font-medium">{entry.title}</span>
        <span className="block text-xs text-muted-foreground">{[entry.workspace,entry.description].filter(Boolean).join(' · ')}</span></span>
      <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
    </ContextLink>
  </li>;
}
export default function GlobalSearch() {
  const {user}=useAuth();
  const recentKey='nathcolor.search.'+(user?.id||'account');
  const [recent,setRecent]=useState(()=>stored(recentKey));
  const {draft,setDraft,search,page,params,update}=useUrlSearch();
  const group=Object.hasOwn(categories,params.get('group'))?params.get('group'):'all';
  const navigate=useNavigate();
  const location=useLocation();
  const back=useWorkspaceBack('/');
  const searchInput=useRef(null);
  const [highlight,setHighlight]=useState(-1);
  const pageTerm=draft.trim();
  const waiting=pageTerm!==search;
  const matches=useMemo(()=>searchDestinations(pageTerm,user),[pageTerm,user]);
  const pages=matches.filter(match=>match.category==='Pages and features');
  const reports=matches.filter(match=>match.category==='Reports');
  const visibleReports=group==='all'?reports.filter(report=>!pages.slice(0,maxSuggestions).some(page=>page.path===report.path)):reports;
  const query=useQuery({
    queryKey:['global-search',recentKey,search,group,page],
    enabled:!!search && !waiting && !['features','reports'].includes(group),
    queryFn:async ({signal})=>(await http.get('/workspaces/search',{signal,params:{q:search,group,page},timeout:8000})).data.data,
    staleTime:15_000,retry:false,refetchOnWindowFocus:false,
  });
  const results=[
    ...(['all','features'].includes(group)&&pages.length?[['features',group==='all'?pages.slice(0,maxSuggestions):pages]]:[]),
    ...(['all','reports'].includes(group)&&visibleReports.length?[['reports',group==='all'?visibleReports.slice(0,maxSuggestions):visibleReports]]:[]),
    ...(!waiting&&query.data?.groups||[]).map(result=>[result.key,result.rows]),
  ];
  const ordered=results.flatMap(([,entries])=>entries);
  useEffect(()=>{searchInput.current?.focus();},[]);
  useEffect(()=>{setHighlight(-1);},[pageTerm,group,page]);
  useEffect(()=>setRecent(stored(recentKey)),[recentKey]);
  function saveRecent(next) {
    setRecent(next);
    try {
      if(next.length) sessionStorage.setItem(recentKey,JSON.stringify(next));
      else sessionStorage.removeItem(recentKey);
    } catch {}
  }
  function remember(term) {
    if (term) saveRecent([term,...recent.filter(value=>searchKey(value)!==searchKey(term))].slice(0,historyLimit));
  }
  function onKey(event) {
    if(event.key==='Escape') {event.preventDefault();back();return;}
    if(event.target!==searchInput.current||event.nativeEvent.isComposing)return;
    if(ordered.length && (event.key==='ArrowDown'||event.key==='ArrowUp')) {
      event.preventDefault();
      const next=highlight<0?(event.key==='ArrowDown'?0:ordered.length-1):(highlight+(event.key==='ArrowDown'?1:-1)+ordered.length)%ordered.length;
      setHighlight(next);
      document.getElementById('search-result-'+next)?.scrollIntoView({block:'nearest'});
    } else if(event.key==='Enter') {
      event.preventDefault();
      remember(pageTerm);
      const entry=ordered[highlight];
      if(entry) navigate(entry.path,{state:captureReturnState(location)});
      else if(pageTerm!==search) update({q:pageTerm||null,page:null});
    }
  }
  const anyPage=pages.length||reports.length;
  const recordMode=!['features','reports'].includes(group)&&!!pageTerm;
  const partial=query.data?.unavailable?.length;
  return <>
    <PageHeader title="Search NathColor"/>
    <Panel className="space-y-3 p-3 sm:p-4" onKeyDown={onKey}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 grow basis-0">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true"/>
          <Input ref={searchInput} type="search" aria-label="Search NathColor records and pages" className="global-search-input pl-9 pr-11"
            placeholder="Search pages, orders, lots or fabrics" maxLength={100} value={draft} onChange={e=>setDraft(e.target.value)}/>
          {draft && <button type="button" className="absolute right-1 top-1 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
            onClick={()=>{setDraft('');update({q:null,page:null});searchInput.current?.focus();}} aria-label="Clear search"><X className="size-4" aria-hidden="true"/><span className="sr-only">Clear</span></button>}
        </div>
        <ScanButton onScan={setDraft}/>
        <Select aria-label="Search category" className="w-full sm:w-auto" value={group} onChange={e=>update({group:e.target.value==='all'?null:e.target.value,page:null})}>
          {Object.entries(categories).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </Select>
      </div>
      {!pageTerm && (recent.length>0?<div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3"/>Recent searches</p>
        {recent.map(term=><div key={term} className="flex min-w-0 max-w-full items-center rounded-lg border border-border">
          <Button variant="ghost" size="sm" className="min-w-0 shrink" onClick={()=>{remember(term);setDraft(term);searchInput.current?.focus();}}>
            <span className="truncate">{term}</span>
          </Button>
          <Button variant="ghost" size="sm" className="px-2" aria-label={'Remove recent search '+term} onClick={()=>saveRecent(recent.filter(item=>item!==term))}><X aria-hidden="true"/></Button>
        </div>)}
        <Button variant="ghost" size="sm" onClick={()=>{saveRecent([]);searchInput.current?.focus();}}>Clear all</Button>
      </div>:<p className="text-sm text-muted-foreground">Find a feature, report or operational record.</p>)}
      {pageTerm && <div className="space-y-4 pt-2" aria-live="polite">
        {!anyPage&&['all','features','reports'].includes(group)&&<p className="text-sm text-muted-foreground">No matching {group==='reports'?'reports':'pages or features'}.</p>}
        {results.map(([key,entries])=><section key={key}>
          <div className="flex items-center justify-between gap-2 px-3"><h2 className="text-sm font-semibold">{categories[key]}</h2>
            {group==='all' && (key==='reports'?reports.length>maxSuggestions:key==='features'?pages.length>maxSuggestions:query.data?.more?.includes(key))
              && <Button variant="ghost" size="sm" onClick={()=>update({group:key,page:null})}>See all</Button>}
          </div>
          <ul>{entries.map(entry=>{
            const index=ordered.indexOf(entry);
            return <Result key={entry.key||entry.title+entry.path} entry={entry} index={index} active={index===highlight} onOpen={()=>remember(pageTerm)}/>;
          })}</ul>
        </section>)}
        {recordMode && (waiting||query.isPending) && <p role="status" className="px-3 text-sm text-muted-foreground">Searching records…</p>}
        {recordMode && !waiting && (query.isError||partial>0) && <div className="flex flex-wrap items-center gap-2 px-3 text-sm text-danger" role="alert">
          {query.error?.status===403?'Access restricted.':'Could not load some records.'}
          {query.error?.status!==403&&<Button variant="outline" size="sm" onClick={()=>query.refetch()}>Retry</Button>}
        </div>}
        {recordMode && !waiting && query.isSuccess && !partial && !query.data.groups.length &&
          <p className="px-3 text-sm text-muted-foreground">{query.data.noImports?'No records imported yet.':'No matching records.'}</p>}
        {recordMode && group!=='all' && (page>1||query.data?.more?.includes(group)) && <div className="flex items-center gap-3 text-sm">
          <Button variant="outline" size="sm" disabled={page===1} onClick={()=>update({page:page-1},{replace:false})}>Previous</Button>
          <span>Page {page}</span>
          <Button variant="outline" size="sm" disabled={!query.data?.more?.includes(group)} onClick={()=>update({page:page+1},{replace:false})}>Next</Button>
        </div>}
      </div>}
    </Panel>
  </>;
}

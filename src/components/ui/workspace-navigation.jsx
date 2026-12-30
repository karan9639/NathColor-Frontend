import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { carryEntry, entryKey, viewEntry } from '@/hooks/use-entry-state';

const appEntries=new Map();
const memoryLimit=150;
const routeOf=location=>location.pathname+location.search+location.hash;
const internal=path=>typeof path==='string'&&/^\/(?![\/\\])/.test(path)&&!path.startsWith('/login');
export function returnState(location) {
  return {from:routeOf(location),fromIndex:window.history.state?.idx,
    ...(location.pathname==='/search'&&internal(location.state?.from)?{origin:location.state.from,originIndex:location.state.fromIndex}:{})};
}
function capture(location) {
  const index=window.history.state?.idx;
  if(Number.isInteger(index)) {
    appEntries.set(index,routeOf(location));
    if(appEntries.size>memoryLimit) appEntries.delete(appEntries.keys().next().value);
  }
}
export function ContextLink({to,state,...props}) {
  const location=useLocation();
  return <Link to={to} state={state??returnState(location)} {...props} onClick={event=>{
    capture(location);
    props.onClick?.(event);
  }}/>;
}
export function captureReturnState(location) {capture(location);return returnState(location);}
export function useWorkspaceBack(fallback) {
  const location=useLocation();
  const navigate=useNavigate();
  return ()=>{
    const index=window.history.state?.idx;
    const {origin,originIndex,from,fromIndex}=location.state || {};
    const checked=(path,entry)=>internal(path)&&Number.isInteger(entry)&&entry<index&&
      appEntries.get(entry)===path;
    if (from==='/search' || from?.startsWith('/search?')) {
      if (checked(from,fromIndex) && checked(origin,originIndex) && fromIndex===index-1 && originIndex===fromIndex-1) {
        navigate(originIndex-index);
        return;
      }
    }
    if (from!==routeOf(location) && fromIndex===index-1 && checked(from,fromIndex)) navigate(fromIndex-index);
    else if (internal(from) && from!==routeOf(location)) navigate(from,{replace:true});
    else navigate(internal(fallback)&&fallback!==routeOf(location)?fallback:'/',{replace:true});
  };
}
export function WorkspaceBack({fallback,label='Back'}) {
  const back=useWorkspaceBack(fallback);
  return <button type="button" onClick={back} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
    <ArrowLeft className="size-4" aria-hidden="true"/>{label}
  </button>;
}
// A scroll area is known by its place among its kind, so the same table is found again after the screen is drawn anew.
function placeOf(root,node) {
  if(node===root) return '';
  const name=[...node.classList].find(part=>/^[a-z][\w-]*$/i.test(part)), selector=node.localName+(name?'.'+name:'');
  return selector+'|'+[...root.querySelectorAll(selector)].indexOf(node);
}
function nodeAt(root,place) {
  if(!place) return root;
  const [selector,n]=place.split('|');
  return root.querySelectorAll(selector)[n];
}
// A section that opens and closes is known by its heading; counts in it may change in the meantime.
function sectionOf(root,node) {
  const heading=item=>(item.querySelector('summary')?.textContent||'').replace(/[\d,.]+/g,'').replace(/\s+/g,' ').trim().slice(0,80), name=heading(node);
  return name+'|'+[...root.querySelectorAll('details')].filter(item=>heading(item)===name).indexOf(node);
}
/** Keeps the position of the page, of every table or board, and which sections are open in `ref` for each history entry, and restores it on Back,
 * Forward and reload. A new page starts at the top; a changed filter or a save leaves everything where it is. */
export function useWorkspaceScroll(ref,kind='main') {
  const location=useLocation();
  const action=useNavigationType();
  const last=useRef(null);
  useLayoutEffect(()=>{
    const root=typeof ref==='function'?ref():ref.current;
    if(!root)return;
    const before=last.current,same=before?.pathname===location.pathname,page=[root,root.querySelector('.planner-scroll')];
    last.current=location;
    if(same&&action!=='POP') carryEntry(entryKey(before.key,before.pathname),entryKey(location.key,location.pathname),action==='REPLACE');
    if(before&&(action==='PUSH'||!same&&action!=='POP')) for(const node of page) node?.scrollTo(0,0);
    const entry=viewEntry(entryKey(location.key,location.pathname)).scroll, prefix=kind+':';
    // Tables arrive after the page and parts above them later still, so positions are applied again until the screen has settled.
    const open=viewEntry(entryKey(location.key,location.pathname)).open ??= {};
    const sections=new Map(action==='POP'?Object.entries(open).filter(([place])=>place.startsWith(prefix)):[]);
    const waiting=new Map(action==='POP'?Object.entries(entry).filter(([place])=>place.startsWith(prefix)):[]), held=new Set();
    let observer,limit,settled;
    const stop=()=>{
      waiting.clear();sections.clear();observer?.disconnect();clearTimeout(limit);clearTimeout(settled);
      for(const node of held) node.style.overflowAnchor='';
      held.clear();
    };
    const apply=()=>{
      let there=true;
      if(sections.size) for(const node of root.querySelectorAll('details')) {
        const place=prefix+sectionOf(root,node);
        if(!sections.has(place)) continue;
        node.open=sections.get(place);sections.delete(place);
      }
      if(sections.size) there=false;
      for(const [place,[x,y]] of waiting) {
        const node=nodeAt(root,place.slice(prefix.length));
        if(!node) {there=false;continue;}
        if(!held.has(node)) {held.add(node);node.style.overflowAnchor='none';}
        if(Math.abs(node.scrollTop-y)>1 || Math.abs(node.scrollLeft-x)>1) node.scrollTo(x,y);
        if(Math.abs(node.scrollTop-y)>1 || Math.abs(node.scrollLeft-x)>1) there=false;
      }
      clearTimeout(settled);
      if(there) settled=setTimeout(stop,600);
    };
    if(waiting.size||sections.size) {
      observer=new MutationObserver(apply);
      observer.observe(root,{subtree:true,childList:true});
      limit=setTimeout(stop,6000);
      apply();
    }
    const remember=({target})=>{
      if(target.nodeType!==1||/^(input|textarea|select)$/.test(target.localName)) return;
      const place=prefix+placeOf(root,target);
      if(!waiting.has(place)) entry[place]=[Math.round(target.scrollLeft),Math.round(target.scrollTop)];
    };
    // Only what the reader opens or closes is kept; sections that open by themselves stay with the screen.
    const toggled=({target})=>{
      const node=target.closest?.('summary')?.parentElement;
      if(node?.localName==='details') queueMicrotask(()=>setTimeout(()=>{if(node.isConnected) open[prefix+sectionOf(root,node)]=node.open;}));
    };
    // The reader takes over: nothing moves under their hand.
    const hands=['wheel','touchstart','pointerdown','keydown'];
    root.addEventListener('scroll',remember,{passive:true,capture:true});
    root.addEventListener('click',toggled);
    for(const name of hands) root.addEventListener(name,stop,{passive:true});
    return ()=>{
      stop();
      root.removeEventListener('scroll',remember,true);
      root.removeEventListener('click',toggled);
      for(const name of hands) root.removeEventListener(name,stop);
    };
  },[location,action,ref,kind]);
}

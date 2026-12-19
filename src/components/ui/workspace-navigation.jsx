import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router';
import { ArrowLeft } from 'lucide-react';

const historyPositions=new Map();
const appEntries=new Map();
const memoryLimit=150;
const routeOf=location=>location.pathname+location.search+location.hash;
const internal=path=>typeof path==='string'&&/^\/(?![\/\\])/.test(path)&&!path.startsWith('/login');
function rememberPosition(key,node) {
  historyPositions.set(key,{x:node.scrollLeft,y:node.scrollTop});
  if(historyPositions.size>memoryLimit)historyPositions.delete(historyPositions.keys().next().value);
}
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
  const main=document.getElementById('main-content');
  const planner=main?.querySelector('.jki-react-host')?.shadowRoot?.querySelector('.planner-scroll');
  if(main)rememberPosition('main:'+location.key,main);
  if(planner)rememberPosition('planner:'+location.key,planner);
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
export function useWorkspaceScroll(ref,kind='main') {
  const location=useLocation();
  const action=useNavigationType();
  const last=useRef(location.pathname);
  useLayoutEffect(()=>{
    const node=typeof ref==='function'?ref():ref.current;
    if(!node)return;
    const key=kind+':'+location.key;
    const saved=action==='POP'?historyPositions.get(key):null;
    let ended=false, observer,timer;
    const apply=()=>{
      if (ended || !saved) return;
      node.scrollTo(saved.x,saved.y);
      if (node.scrollTop>=saved.y && node.scrollLeft>=saved.x) stopRestore();
    };
    const stopRestore=()=>{ended=true;observer?.disconnect();clearTimeout(timer);};
    if (saved) {
      observer=new MutationObserver(apply);
      observer.observe(node,{subtree:true,childList:true});
      timer=setTimeout(stopRestore,2400);
      apply();
    } else if(last.current!==location.pathname || action==='PUSH') node.scrollTo(0,0);
    last.current=location.pathname;
    const remember=()=>{
      if(saved&&!ended) return;
      rememberPosition(key,node);
    };
    node.addEventListener('scroll',remember,{passive:true});
    node.addEventListener('wheel',stopRestore,{passive:true});
    node.addEventListener('touchstart',stopRestore,{passive:true});
    return ()=>{
      stopRestore();
      node.removeEventListener('scroll',remember);
      node.removeEventListener('wheel',stopRestore);
      node.removeEventListener('touchstart',stopRestore);
    };
  },[location.key,location.pathname,action,ref,kind]);
}

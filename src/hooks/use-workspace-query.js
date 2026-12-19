import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

export function useWorkspaceQuery() {
  const [params,setParams]=useSearchParams();
  const {state}=useLocation();
  function update(values,{replace=true}={}) {
    setParams(current=>{
      const next=new URLSearchParams(current);
      for (const [key,value] of Object.entries(values)) {
        if (value==null||value===''||value===false) next.delete(key);
        else next.set(key,String(value));
      }
      return next;
    },{replace,preventScrollReset:true,state});
  }
  return [params,update];
}

export function useUrlSearch(initial='') {
  const [params,update]=useWorkspaceQuery();
  const search=params.get('q')??initial;
  const page=Math.max(1,Math.trunc(Number(params.get('page'))||1));
  const [draft,setDraft]=useState(search);
  const pending=useRef();
  const ownQuery=useRef(null);
  const latestUpdate=useRef(update);
  latestUpdate.current=update;
  const location=useLocation();
  useEffect(()=>{
    if(ownQuery.current===search) {
      ownQuery.current=null;
      return;
    }
    clearTimeout(pending.current);
    setDraft(search);
  },[search,location.key]);
  useEffect(()=>()=>clearTimeout(pending.current),[]);
  function edit(value) {
    setDraft(value);
    clearTimeout(pending.current);
    const q=value.trim();
    if(q!==search) pending.current=setTimeout(()=>{
      ownQuery.current=q;
      latestUpdate.current({q:q||null,page:null});
    },260);
  }
  return {draft,setDraft:edit,search,page,setPage:value=>update({page:value===1?null:value}),params,update};
}

from pathlib import Path
import re, sys
src=Path(sys.argv[1]).read_text(encoding='utf-8')
out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
def replace(a,b):
 global src
 if a not in src: raise RuntimeError('Missing React port anchor: '+a[:100])
 src=src.replace(a,b)
# Retain all planning views and business requests, replace the bundled Preact renderer/hooks.
src=src[src.index('var Bp = Date.UTC'):]
start=src.index('var ur = 0;'); end=src.index('var Ma = {',start)
src=src[:start]+src[end:]
start=src.index('function ya() {'); end=src.index('  $i = {',start)
src=src[:start]+'''function Ra() { return Lp(PlannerRoute); }
var ci = (path) => navigatePlanner(path),
'''+src[end:]
src=src[:src.index('const nathEmbedded = window.self')]+'''const nathEmbedded = true;
'''
# All subsequent standalone shell, login, theme controls and root render are replaced below.
src=src.replace('window.__NATH','nathSession')
# Route all legacy sign-in links through the existing React authentication page.
src=src.replace('nathEmbedded ? "/planning/jki-dyeing" : location.pathname + location.search + location.hash','location.pathname + location.search')
src=src.replace('location.hash="#/nath"','ci("/nath")').replace('location.hash="#/machine/draft"','ci("/machine/draft")').replace('location.hash="#/machine"','ci("/machine")')
replace('location.origin + "/jki-dyeing/index.html"','location.origin + PLANNER_BASE')
replace('The TV: open the address with #/live?tv=1 at the end - the live board, full screen.','Open Live board → TV mode to view the production board on a TV.')
replace('1. Any phone, tablet or TV browser with internet (mobile data or Wi-Fi).','1. Use a device that can reach this NathColor server. A localhost link works only on this computer; use the deployed domain or reachable LAN address on other devices.')
replace('3. Sign in with the NathColor account once (the planner keeps it 30 days). Tip: ','3. Sign in with your NathColor account. Tip: ')
replace('document.body.appendChild(ti);','plannerRoot?.appendChild(ti);')
replace('document.querySelector(".daychips .chip.on")','plannerRoot?.querySelector(".daychips .chip.on")')
# Enter the React presentation route; its dedicated control can request browser fullscreen.
replace('''      try {
        document.documentElement.requestFullscreen &&
          document.documentElement.requestFullscreen().catch(() => {});
      } catch {}''','''      // Enter the integrated presentation route, not a standalone document.''')
# React effect callbacks may return only undefined or a cleanup function.
# Preact tolerated falsy expression returns; React tries to invoke null on update/unmount.
replace('s(() => n && d(String(n.dayLots)), [n])', 's(() => { if (n) d(String(n.dayLots)); }, [n])')
replace('s(() => o && f(o.keywords.map((e) => ({ ...e }))), [o])', 's(() => { if (o) f(o.keywords.map((e) => ({ ...e }))); }, [o])')
# The TV presentation route owns its controls even while data is loading or unavailable.
replace('o && i(U, { onClick: () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ci("/live"); }, children: "Exit TV mode" })', 'null')
start=src.index('              o\n                ? i(\n                    "button",',src.index('function Ep('))
end=src.index('            ],',start)
src=src[:start]+'''              !o && i(U, { icon: "expand", onClick: v, children: "TV mode" }),
'''+src[end:]
replace('    },\n    c = () => {\n      try {\n        if (document.fullscreenElement) document.exitFullscreen();\n      } catch {}\n      ci("/live");\n    },\n    d = r.dye', '    },\n    d = r.dye')
# Responsive grid scrolls instead of repeatedly shrinking its text to fit the viewport.
replace('i(LvGrid, { lots: (d || upcoming).lots, tv: o })', 'i(LvGrid, { lots: (d || upcoming).lots, tv: false })')
# The application shell owns the single authenticated event stream.
a=src.index('function Ha(p) {');b=src.index('function Tp(p)',a)
src=src[:a]+'''function Ha(p) {
  Tp(liveStatus()==='live');
  const state=watchLive(()=>Tp(liveStatus()==='live'));
  let timer;
  const changes=watchChanges(change=>{
    clearTimeout(timer);
    timer=setTimeout(C,350);
    p?.(change);
  });
  return ()=>{clearTimeout(timer);state();changes();};
}
'''+src[b:]
# Make read queries ignore late responses from previously unmounted screens.
replace('''      d();
    }, [p, o ? r : 0, ...a]),''','''      d();
      return () => { c.current++; };
    }, [p, o ? r : 0, ...a]),''')
# Don't leave a global tooltip after navigating away from the planner.
# For TV mode, fixed full-screen CSS is overridden by the React workspace style.
# Replace hard-coded old CSV relative URL with public asset path.
replace('href: "colour-master-template.csv"','href: "/jki-dyeing/colour-master-template.csv"')
header='''// Generated from the maintained planner views by react_port.py; do not edit directly.
// React 18 owns rendering, hooks and component lifecycle. No Preact renderer or iframe.
import { createElement, cloneElement, isValidElement, Fragment, createContext, useContext, useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from 'react';
import { plannerDestination, plannerHref, PLANNER_BASE } from './navigation.js';
import { liveStatus, watchLive, watchChanges } from '../services/live-connection.js';
const Z=useState, s=useEffect, Ki=useRef, si=useMemo, Ua=useCallback, Rp=createContext, Lp=useContext, X=Fragment;
const PlannerRoute=createContext({page:'',args:[],q:new URLSearchParams()});
let nathSession=null, plannerRoot=null, navigatePlanner=()=>{}, navigateHost=()=>{};
const attrMap={class:'className',for:'htmlFor',tabindex:'tabIndex',autofocus:'autoFocus',readonly:'readOnly',colspan:'colSpan',rowspan:'rowSpan',maxlength:'maxLength',autocomplete:'autoComplete','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin','stroke-dasharray':'strokeDasharray','stroke-dashoffset':'strokeDashoffset','fill-rule':'fillRule','clip-rule':'clipRule','clip-path':'clipPath','text-anchor':'textAnchor','font-size':'fontSize','font-weight':'fontWeight','dominant-baseline':'dominantBaseline','stop-color':'stopColor','stop-opacity':'stopOpacity'};
const isSpaLink = href => /^\\/(?:imports|stock|planning|production|tools|orders|reports|job-cards|search|administration|inventory|master-data|dispatch)(?:[/?#]|$)/.test(href) || href==='/';
function i(type, input, key) {
  const props={...input};
  if(key!==undefined && key!==null) props.key=key;
  if(typeof type==='string') {
    for(const [from,to] of Object.entries(attrMap)) if(from in props){props[to]=props[from];delete props[from];}
    if((type==='input'||type==='textarea'||type==='select') && (props.value!=null||props.checked!=null) && !props.onChange && !props.readOnly && !props.disabled) {
      if(props.onInput) props.onChange=()=>{};
      else if(type!=='select') props.readOnly=true;
    }
    if(type==='a' && typeof props.href==='string') {
      const raw=props.href, internal=raw.startsWith('#/'), same=internal||isSpaLink(raw);
      if(same&&!props.download) {
        if(internal) props.href=plannerDestination(raw);
        if(props.target==='_top') delete props.target;
        const original=props.onClick;
        props.onClick=event=>{
          original?.(event);
          if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||props.target==='_blank') return;
          event.preventDefault();
          internal?navigatePlanner(raw):navigateHost(raw);
        };
      }
    }
  }
  // Preact allowed unkeyed nested arrays. A child without a key is keyed by its place; the "@" keeps that apart from
  // explicit keys, which are often plain numbers too.
  const keyChildren = children => Array.isArray(children) ? children.map((child,index)=>Array.isArray(child)?keyChildren(child):isValidElement(child)&&child.key==null?cloneElement(child,{key:'@'+index}):child) : children;
  if(Array.isArray(props.children)) props.children=keyChildren(props.children);
  return createElement(type,props);
}
'''
footer='''
// TV presentation is a route within the authenticated app. Mark the host only
// while an authorized live board is mounted. The outer shell then releases its space.
function TvWorkspace({user,route}) {
  const [fullscreen,setFullscreen]=Z(false),[notice,setNotice]=Z('');
  const host=plannerRoot?.getRootNode()?.host;
  const leave=()=>ci('/live');
  useLayoutEffect(()=>{
    if(!host)return;
    host.dataset.tvMode='true';
    const sync=()=>setFullscreen(document.fullscreenElement===host);
    const key=event=>{if(event.key==='Escape'&&!document.fullscreenElement){event.preventDefault();leave();}};
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',key);
    sync();
    return()=>{
      delete host.dataset.tvMode;
      document.removeEventListener('fullscreenchange',sync);
      document.removeEventListener('keydown',key);
      if(document.fullscreenElement===host)document.exitFullscreen?.().catch(()=>{});
    };
  },[host]);
  const toggleFullscreen=async()=>{
    setNotice('');
    try{
      if(document.fullscreenElement===host)await document.exitFullscreen();
      else if(document.fullscreenElement) setNotice('Exit the other fullscreen view first.');
      else if(host?.requestFullscreen)await host.requestFullscreen();
      else setNotice('Browser fullscreen is unavailable; TV view is still active.');
    }catch{setNotice('Fullscreen was not allowed by the browser. TV view is still active.');}
  };
  return i('div',{class:'integrated-tv planner-scroll',children:[
    i('div',{class:'tv-controls',children:[
      i('div',{class:'tv-controls-title',children:[i(F,{n:'tv'}),i('strong',{children:'Production TV board'})]}),
      i('div',{class:'tv-control-actions',children:[
        i('button',{type:'button',class:'btn outline',onClick:toggleFullscreen,children:fullscreen?'Exit fullscreen':'Fullscreen'}),
        i('button',{type:'button',class:'btn outline',onClick:leave,children:[i(F,{n:'x'}),'Exit TV mode']})
      ]}),notice&&i('p',{role:'status',class:'tv-control-notice',children:notice})
    ]}),
    i(Ep,{user,route,tv:true})
  ]});
}
// One integrated React workspace, with the existing API role restrictions and routes.
function PlannerShell({user,app,route}) {
  const toast=u(), live=Pa(), [search,setSearch]=Z(route.q.get('q')||''), [counts,setCounts]=Z({});
  const groups=(Ir[user.role]||[]).map(([name,pages])=>[name,name==='Daily'&&pages.includes('nath')?['nath',...pages.filter(id=>id!=='nath')]:pages]);
  const allowed=new Set([...groups.flatMap(([,pages])=>pages),'search','stock']);
  const page=allowed.has(route.page)&&Op[route.page]?route.page:yr[user.role];
  const title=id=>user.role==='merch'&&Gp[id]?Gp[id]:Op[id].t;
  const group=groups.find(([,pages])=>pages.includes(page));
  const tabs=group?.[1]||[];
  s(()=>Ha(change=>{
    if(change.what==='closing'&&user.role==='planner')setCounts(old=>({...old,closingPing:Date.now()}));
    if(change.what==='holdreq'&&user.role==='planner')toast('A merchandiser sent a hold request - see Holds.');
  }),[user.id,user.role]);
  s(()=>{if(user.role==='planner')L('/api/home').then(value=>{if(value.ok!==false)setCounts(old=>({...old,holds:value.holdRequests||0}));});},[page,user.role]);
  useLayoutEffect(()=>{ji();},[page,route.args.join('/'),route.q.toString()]);
  if(!page||!Op[page])return i(S,{title:'Planner access restricted',children:'Contact your administrator.'});
  const tv=page==='live'&&route.q.get('tv')==='1';
  if(tv)return i(up,{children:i(TvWorkspace,{user,route})});
  const link=id=>i('a',{href:'#/'+id,class:'planner-tab'+(page===id?' active':''),'aria-current':page===id?'page':undefined,children:[i(F,{n:Op[id].i}),title(id),id==='holds'&&counts.holds>0?i('span',{class:'cnt',children:counts.holds}):null]},id);
  return i(up,{children:i('div',{class:'planner-scroll',children:[
    i('header',{class:'planner-heading noprint',children:[
      i('div',{class:'planner-title',children:i('h1',{children:title(page)})}),
      i('div',{class:'planner-head-actions',children:[i('span',{class:'planner-live',children:[i('span',{class:'live'+(live?'':' off')}),live?'Live':'Connecting']}),!pn.has(user.role)&&i('form',{class:'search',onSubmit:event=>{event.preventDefault();if(search.trim())ci('/search?q='+encodeURIComponent(search.trim()));},children:[i(F,{n:'search'}),i('input',{value:search,onInput:event=>setSearch(event.target.value),'aria-label':'Search orders and lots',placeholder:'Order ID, job card, customer…'})]}),page==='live'&&i('a',{class:'btn outline planner-tv-link',href:'#/live?tv=1',children:[i(F,{n:'tv'}),'TV board']})]})
    ]}),
    i('div',{class:'planner-nav noprint',children:[i('nav',{'aria-label':'Planner categories',class:'planner-groups',children:groups.map(([name,pages])=>i('button',{type:'button',class:'planner-group'+(group?.[0]===name?' active':''),onClick:()=>ci('/'+(pages.includes(page)?page:pages[0])),'aria-pressed':group?.[0]===name,children:name},name))}),i('nav',{'aria-label':'Planner sections',class:'planner-tabs',children:tabs.map(link)})]}),
    i('main',{class:'content planner-content',children:i(Op[page].c,{user,route:{...route,page},app,counts},page)})
  ]})});
}
export function PlannerRuntime({route,onNavigate,onNavigateHost,root}) {
  const [session,setSession]=Z(null),[error,setError]=Z('');
  const refresh=Ua(async()=>{
    const response=await L('/api/session');
    if(response?.ok===false){setError(response.error||'Unable to load planner session.');setSession(null);return;}
    if(response?.nath)nathMode(response.nath);
    setError('');setSession(response);
  },[]);
  useLayoutEffect(()=>{
    plannerRoot=root;navigatePlanner=onNavigate;navigateHost=onNavigateHost;
    return ()=>{ji();if(ti){ti.remove();ti=null;}for(const event of ['scroll','resize','blur','hashchange','pointercancel'])window.removeEventListener(event,ji,true),window.removeEventListener(event,ji,false);plannerRoot=null;navigatePlanner=()=>{};navigateHost=()=>{};};
  },[root,onNavigate,onNavigateHost]);
  s(()=>{refresh();Qa(refresh);return()=>Qa(()=>{});},[refresh]);
  if(error)return i('div',{class:'planner-request card pad',children:[i('h2',{children:'Planner unavailable'}),i('p',{children:error}),i(U,{onClick:refresh,children:'Retry'})]});
  if(!session)return i(T,{text:'Loading dyeing planner…'});
  if(!session.user)return i('div',{class:'planner-request card pad',children:[i('h2',{children:session.nath?.blocked?'Planner access restricted':'Session expired'}),i('p',{children:session.nath?.blocked||'Sign in again with your NathColor account.'}),!session.nath?.blocked&&i('a',{href:'/login?next='+encodeURIComponent(PLANNER_BASE),class:'btn primary',children:'Sign in'})]});
  return i(PlannerRoute.Provider,{value:route,children:i(Ca,{children:i(PlannerShell,{user:session.user,app:session.app,route})})});
}
'''
(out/'views.js').write_text(header+src+footer,encoding='utf-8')
# CSS is scoped by the shadow root. Rebase document selectors onto the workspace wrapper.
css=Path(sys.argv[3]).read_text(encoding='utf-8')
css=css.replace(':root', '.planner-root').replace('html,body{','.planner-root{')
css=re.sub(r'(?<![\w.-])body(?=\s*\{)', '.planner-root', css).replace('.nath-embedded .planner-root','.planner-root.nath-embedded')
(out/'views.css').write_text(css,encoding='utf-8')

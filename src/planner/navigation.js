export const PLANNER_BASE = '/planning/jki-dyeing';
export const JOBWORK_PATH = '/jobwork';
export function plannerHref(path='') {
  const relative = String(path).replace(/^#/, '').replace(/^\/+/, '');
  // The section is always a route under the authenticated planner, never an external URL.
  return PLANNER_BASE + (relative ? '/' + relative : '');
}
export const dyeingRequirementHref=plannerHref('orders');
export function plannerDestination(path='') {
  const relative=String(path).replace(/^#?\//,'');
  const separator=relative.indexOf('?');
  const section=separator<0?relative:relative.slice(0,separator);
  const query=separator<0?'':relative.slice(separator+1);
  const params=new URLSearchParams(query);
  if (section==='jobwork') return JOBWORK_PATH+(query?'?'+query:'');
  if (section==='search') return '/search'+(params.size?'?'+params:'');
  if (section==='orders') {
    params.delete('view');
    return dyeingRequirementHref+(params.size?'?'+params:'');
  }
  if (section==='stock') {
    params.set('panel','commitments');
    return '/stock/greige?'+params;
  }
  if (section==='today' || section==='nath') {
    params.delete('panel');
    return PLANNER_BASE+(params.size?'?'+params:'')+(section==='today'?'#daily-production':'#data-readiness');
  }
  if (/^stages(?:\/\d+)?$/.test(section)) {
    return plannerHref(section.replace(/^stages/,'greige/make')+(query?'?'+query:''));
  }
  return plannerHref(relative);
}
export function plannerRoute(location) {
  let tail=location.pathname.slice(PLANNER_BASE.length).replace(/^\/+/, '');
  let search=location.search || '';
  if (!tail && location.hash?.startsWith('#/')) {
    [tail, search=''] = location.hash.slice(2).split('?');
  }
  const decode=value=>{try{return decodeURIComponent(value)}catch{return value}};
  const [page='',...args]=tail.split('/').filter(Boolean).map(decode);
  return {page,args,q:new URLSearchParams(search)};
}

export const PLANNER_BASE = '/planning/jki-dyeing';
export const JOBWORK_PATH = '/jobwork';
// Machine Plan is the planner's one workspace. Issue review, calendar, lots and holds open as a panel over the same machine grid and
// keep their own address, so a saved link still works. Plan status (reports and reconciliation) is reached from there;
// Requirements and Pre-plan are the demand that merchandisers also work on.
export const PLANNER_TABS = [['machine','Machine Plan'],['orders','Requirements'],['preplan','Pre-plan']];
export const MACHINE_VIEWS = [['machine','Plan'],['issue','Review & Issue'],['calendar','Calendar'],['lots','All lots'],['holds','Holds'],['status','Plan status']];
export const MACHINE_PANELS = [['issue','Review & Issue'],['preplan','Pre-plan'],['calendar','Calendar'],['lots','All lots'],['holds','Holds']];
export const isPlannerTab = page => [...PLANNER_TABS,...MACHINE_VIEWS].some(([id])=>id===page);
export function plannerHref(path='') {
  const relative = String(path).replace(/^#/, '').replace(/^\/+/, '');
  // The section is always a route under the authenticated planner, never an external URL.
  return PLANNER_BASE + (relative ? '/' + relative : '');
}
export const lotHref=(day,ref)=>'/production/lot?'+new URLSearchParams({day,ref});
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
  // Older links: the daily figures are on the Live Board, the report dates and reconciliation on Plan status.
  if (section==='today' || section==='nath' || section==='status') {
    params.delete('panel');
    return plannerHref(section==='today'?'live':'status')+(params.size?'?'+params:'');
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

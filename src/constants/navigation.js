import { Activity, BarChart3, Boxes, CalendarDays, ClipboardList, FileUp, LayoutDashboard, PackageOpen, Palette, Settings, Truck, Wrench } from 'lucide-react';
import { STAGES } from './production-stages.js';
import { JOBWORK_PATH, plannerHref, PLANNER_BASE } from '../planner/navigation.js';

export const IMPORT_SECTIONS = [
  ['Orders and planning', [
    ['orders-book','Order Book','order'],['pendency','Customer Wise Order Pendency','dyeing'],
    ['dyeing-programs','Dyeing Schedules','dyeing'],['jobwork','Jobwork','dyeing'],
  ]],
  ['Production and dispatch', [
    ['job-cards-opening','Open Job Cards','jobcard'],['job-cards-closing','Closed Job Cards','closing'],
    ['dispatch','Dispatch Register','billing'],
  ]],
  ['Inventory', [
    ['greige-stock-u2','Greige Stock U-2','unit2'],['greige-stock-u3','Greige Stock U-3','unit3'],
    ['yarn-stock','Yarn Stock','yarn'],['knitting-po-planning','PO Planner',['unit3','yarn']],
  ]],
  ['Master data', [['recipes','Recipes','recipe'],['colours','Colour Master','dyeing']]],
];
const importPermissions = {'orders-book':'import.orders',pendency:'import.pendency',jobwork:'plan.manage','dyeing-programs':'import.schedules',
  'knitting-po-planning':'inventory.po',colours:'master.colours'};
export const SOURCE_REPORTS = Object.fromEntries(IMPORT_SECTIONS.flatMap(([,reports]) => reports.map(([kind,title,roles]) => [kind,{title,allowedRoles:[roles].flat(),permission:importPermissions[kind]}])));
export const sourceHref = kind => '/imports/data/' + kind;
export const importHref = kind => '/imports/' + kind;
export const orderHref = id => '/orders/detail/' + encodeURIComponent(id);
export const jobCardHref = number => '/job-cards/detail/' + encodeURIComponent(number);
export const routeAccess = {
  '/administration':{allowedRoles:['admin']},
  '/master-data/order-classification':{allowedRoles:['admin','master']},
  '/tools/refresh-cache':{allowedRoles:['admin']},
  [plannerHref('system')]:{allowedRoles:['admin']},
  [plannerHref('downloads')]:{permission:'export.reports'},
};

const sections = {
  '/orders': [['All Orders','/orders'],['ERP Pendency','/orders/pendency'],['Order Book','/orders/all']],
  [PLANNER_BASE]: [['Overview',PLANNER_BASE],['Dyeing Requirement',plannerHref('orders')],['Pre-plan',plannerHref('preplan')],['Machine plan',plannerHref('machine')],
    ['Lots',plannerHref('lots')],['Issue plan',plannerHref('issue')],['Calendar',plannerHref('calendar')]],
  '/production': [['Live board',plannerHref('live')],['Lot making',plannerHref('greige')],['Lab dip',plannerHref('labdip')],
    ['Dyeing',plannerHref('mes')],['Finishing',plannerHref('finishing')],['Quality',plannerHref('quality')],
    ['Re-dye',plannerHref('redye')],['History','/production/tracker']],
  '/inventory': [['Greige stock','/stock/greige'],['Yarn stock','/stock/yarn'],['PO planner','/unit3/po-planner']],
  '/job-cards': [['All Job Cards','/job-cards'],['Open','/job-cards/open'],['Partially Closed','/job-cards/partial'],['Closed','/job-cards/closed'],['Needs Review','/job-cards/review']],
  '/master-data': [['Master data','/master-data'],['Fabric mapping','/tools/fabric-mapping'],['Recipes','/recipes'],
    ['Machines',plannerHref('machines')],['Colours',plannerHref('colours')],['Planning rules',plannerHref('rules')],['Merchandisers',plannerHref('merch')],['Settings',plannerHref('settings')],
    ['Order classification','/master-data/order-classification']],
  '/tools': [['GSM calculator','/tools/gsm'],['QR labels','/tools/qr'],['Refresh data','/tools/refresh-cache']],
};
export const stageSections = STAGES.map(stage => [stage.title,'/production/' + stage.slug]);
const productionContext={
  dyeing:[['Chemical issue','/production/dyes-issue'],['Jet loading','/production/jet-loading'],
    ['MES execution',plannerHref('mes')],['Dye-house closing',plannerHref('closings')]],
  finishing:[['Finishing actuals',plannerHref('finishing')],['Rope opening','/production/rope-opener'],
    ['Heat setting','/production/heat-setting'],['Stenter loading','/production/stenter-loading']],
  history:[['ERP activity','/production/tracker'],['MES tracker',plannerHref('tracker')],['Daily records','/production/records'],
    ['Record production','/production/stages']],
};
const reportPages=new Set(['/dyeing-programs','/production/in-progress',plannerHref('dashboard'),plannerHref('downloads'),plannerHref('compare')]);

export function workContext(path) {
  if (path.startsWith('/production/stages')) return productionContext.history;
  return Object.values(productionContext).find(links=>links.some(([,href])=>path===href || path.startsWith(href+'/'))) || [];
}

export function activeSection(path) {
  const exact=workContext(path)[0]?.[1];
  if (exact) return exact;
  if (path.startsWith('/orders/detail/')) return '/orders';
  if (path.startsWith('/job-cards/detail/')) return '/job-cards';
  return path.match(/^\/planning\/jki-dyeing\/[^/]+/)?.[0] || path;
}

export const NAV_GROUPS = [
  {label:'Main operations',items:[
    {title:'Dashboard',path:'/',icon:LayoutDashboard},
    {title:'Orders',path:'/orders',icon:ClipboardList},
    {title:'Jobwork',path:JOBWORK_PATH,icon:PackageOpen},
    {title:'Dyeing Planner',path:PLANNER_BASE,icon:CalendarDays},
    {title:'Production',path:'/production',icon:Activity},
    {title:'Inventory',path:'/inventory',icon:Boxes},
    {title:'Job Cards',path:'/job-cards',icon:ClipboardList},
    {title:'Dispatch',path:'/dispatch',icon:Truck},
    {title:'Reports',path:'/reports',icon:BarChart3},
  ]},
  {label:'Data and settings',items:[
    {title:'Data Imports',path:'/imports',icon:FileUp},
    {title:'Master Data',path:'/master-data',icon:Palette},
    {title:'Tools',path:'/tools',icon:Wrench},
    {title:'Administration',path:'/administration',icon:Settings,allowedRoles:['admin']},
  ]},
];
export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap(group => group.items);
export { canAccess } from './permissions.js';

export function findNavItem(pathname) {
  if (workContext(pathname).length) return ALL_NAV_ITEMS.find(item=>item.path==='/production');
  if (reportPages.has(pathname)) return ALL_NAV_ITEMS.find(item=>item.path==='/reports');
  let root = Object.keys(sections).find(path => sections[path].some(([,href]) => href === pathname));
  if (!root && pathname.startsWith(PLANNER_BASE)) {
    const segment = pathname.slice(PLANNER_BASE.length + 1).split('/')[0];
    root = Object.keys(sections).find(path => sections[path].some(([,href]) => href === plannerHref(segment))) || PLANNER_BASE;
    if (['tracker','live'].includes(segment)) root = '/production';
    if (['dashboard','downloads','compare'].includes(segment)) root = '/reports';
    if (['users','system'].includes(segment)) root = '/administration';
  }
  if (pathname.startsWith('/orders/')) root = '/orders';
  if (!root && pathname.startsWith('/production/')) root = '/production';
  if (!root) root = ALL_NAV_ITEMS.find(item => item.path !== '/' && pathname.startsWith(item.path + '/'))?.path || pathname;
  return ALL_NAV_ITEMS.find(item => item.path === root);
}

export function workspaceSections(path) {
  return sections[path] || [];
}

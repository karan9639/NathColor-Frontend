import { Activity, BarChart3, Boxes, CalendarDays, ClipboardList, FileUp, LayoutDashboard, PackageOpen, Palette, Settings, Truck, Wrench } from 'lucide-react';
import { SCAN_STATIONS, stationPath } from './production-stages.js';
import { canAccess } from './permissions.js';
import { mayOpen } from './access.js';
import { JOBWORK_PATH, plannerHref, PLANNER_BASE, PLANNER_TABS, MACHINE_VIEWS } from '../planner/navigation.js';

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
export const SOURCE_REPORTS = Object.fromEntries(IMPORT_SECTIONS.flatMap(([,reports]) => reports.map(([kind,title,roles]) => [kind,{title,report:kind,allowedRoles:[roles].flat(),permission:importPermissions[kind]}])));
export const sourceHref = kind => '/imports/data/' + kind;
export const importHref = kind => '/imports/' + kind;
export const orderHref = id => '/orders/detail/' + encodeURIComponent(id);
export const jobCardHref = number => '/job-cards/detail/' + encodeURIComponent(number);
export const routeAccess = {
  [plannerHref('merch')]:{allowedRoles:['admin','ppc','dyeing','merch']},
  '/administration':{allowedRoles:['admin']},
  [plannerHref('system')]:{allowedRoles:['admin']},
  [plannerHref('downloads')]:{permission:'export.reports'},
};

const sections = {
  '/orders': [['All Orders','/orders'],['ERP Pendency','/orders/pendency'],['Order Book','/orders/all']],
  [PLANNER_BASE]: PLANNER_TABS.map(([page,title])=>[title,plannerHref(page)]),
  '/production': [['Work to do','/production/work'],['Preparation',plannerHref('greige')],['Dyeing',plannerHref('closings')],
    ['Finishing',plannerHref('finishing')],['Quality & Re-dye',plannerHref('quality')],['History','/production/tracker']],
  '/inventory': [['Greige stock','/stock/greige'],['Yarn stock','/stock/yarn'],['PO planner','/unit3/po-planner']],
  '/job-cards': [['All Job Cards','/job-cards'],['Open','/job-cards/open'],['Partially Closed','/job-cards/partial'],['Closed','/job-cards/closed'],['Needs Review','/job-cards/review']],
  '/master-data': [['Master data','/master-data'],['Fabric mapping','/master-data/fabric-mapping'],['Recipes','/recipes'],
    ['Machines',plannerHref('machines')],['Colours',plannerHref('colours')],['Planning rules',plannerHref('rules')],['Customer assignments',plannerHref('merch')],['Settings',plannerHref('settings')]],
  '/tools': [['Calculators','/tools'],['Formulas','/tools/formulas'],['QR labels','/tools/qr']],
};
export const stageSections = SCAN_STATIONS.map(stage => [stage.title,stationPath(stage)]);
// The second row of a workspace: the views of one department. The first link is the view it opens with.
const contexts={
  planning:MACHINE_VIEWS.map(([page,title])=>[title,plannerHref(page)]),
  work:[['To do','/production/work'],['Scan a lot','/production/scan'],['Live board',plannerHref('live')]],
  preparation:[['Lot making',plannerHref('greige')],['Lab dip',plannerHref('labdip')],['Greige receipts',plannerHref('receipts')]],
  dyeing:[['Dye-house Closing',plannerHref('closings')],['Batch times & machines',plannerHref('mes')]],
  finishing:[['Finishing lots',plannerHref('finishing')]],
  quality:[['Quality',plannerHref('quality')],['Re-dye',plannerHref('redye')]],
  history:[['ERP activity','/production/tracker'],['MES tracker',plannerHref('tracker')],['Daily records','/production/records']],
};
// The stations are one scan screen: each keeps its own address for saved links and QR codes.
const STATIONS=SCAN_STATIONS.map(stationPath);
const SCAN='/production/scan';
const reportPages=new Set(['/dyeing-programs','/production/in-progress',plannerHref('dashboard'),plannerHref('downloads'),plannerHref('compare')]);

export function workContext(path) {
  if (path.startsWith('/production/stages')) return contexts.history;
  return Object.values(contexts).find(links=>links.some(([,href])=>contextActive(path,href))) || [];
}
export function contextActive(path,href) {
  return path===href || path.startsWith(href+'/') || href===SCAN && STATIONS.includes(path);
}

export function activeSection(path) {
  const exact=workContext(path)[0]?.[1];
  if (exact) return exact;
  if (path.startsWith('/orders/detail/')) return '/orders';
  if (path.startsWith('/job-cards/detail/')) return '/job-cards';
  const page=path.match(/^\/planning\/jki-dyeing\/([^/]+)/)?.[1];
  return page ? plannerHref(page) : path;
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
    {title:'Tools',path:'/tools',icon:Wrench,allowedRoles:['admin']},
    {title:'Administration',path:'/administration',icon:Settings,allowedRoles:['admin']},
  ]},
];
export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap(group => group.items);
export { canAccess };

export function findNavItem(pathname) {
  const context=workContext(pathname);
  if (context.length) return ALL_NAV_ITEMS.find(item=>item.path===(context===contexts.planning?PLANNER_BASE:'/production'));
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
/** Whether the account may open an address, from a menu, a tab, a search result or a typed link. */
export function opens(address, account) {
  return mayOpen(address,account) && (!routeAccess[address] || canAccess(routeAccess[address],account));
}
/** Where a workspace of the main menu leads for this account: its own address, or the first of its pages that is open to it. */
export function workspaceEntry(item, account) {
  if (!canAccess(item,account)) return '';
  const pages=[item.path,...workspaceSections(item.path).flatMap(([,href])=>[href,...workContext(href).map(([,view])=>view)])];
  return pages.find(href=>opens(href,account)) || '';
}
/** The first page of an account that may not open the dashboard. */
export const firstPage = account => ALL_NAV_ITEMS.map(item=>workspaceEntry(item,account)).find(Boolean) || '';

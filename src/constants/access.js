// Which permission of a configurable role opens which address. The server decides every request (utils/access-catalogue.js);
// this table only keeps menus, tabs, search and buttons to what the account may use. access = null: a department account.
import { SCAN_STATIONS, stationPath } from './production-stages.js';

const planner = '/planning/jki-dyeing', IMPORTS = 'import:';
const SOURCES = {'orders-book':['orders','orders'],pendency:['orders','pendency'],'dyeing-programs':['orders','schedules'],jobwork:['jobwork','jobwork'],
  'job-cards-opening':['jobcards','jobcards'],'job-cards-closing':['jobcards','closures'],dispatch:['dispatch','dispatch'],'greige-stock-u2':['inventory','stock-u2'],
  'greige-stock-u3':['inventory','stock-u3'],'yarn-stock':['inventory','yarn'],'knitting-po-planning':['inventory','po'],recipes:['master','recipes'],colours:['master','colours']};
const PLANNER_PAGES = {production:['greige','labdip','receipts','closings','mes','finishing','quality','redye','tracker','live'],
  master:['machines','colours','rules','settings'],reports:['dashboard','downloads','compare']};
const HOST_PAGES = [[/^\/$/,'dashboard'],[/^\/(orders|search)(\/|$)/,'orders'],[/^\/jobwork(\/|$)/,'jobwork'],[/^\/(production)(\/|$)/,'production'],
  [/^\/(inventory|stock|unit3)(\/|$)/,'inventory'],[/^\/job-cards(\/|$)/,'jobcards'],[/^\/dispatch(\/|$)/,'dispatch'],[/^\/(reports|dyeing-programs)(\/|$)/,'reports'],
  [/^\/(master-data|recipes)(\/|$)/,'master'],[/^\/tools\/fabric-mapping$/,'master'],[/^\/tools(\/|$)/,'tools']];
const station = path => SCAN_STATIONS.find(item => stationPath(item) === path);

export const limited = account => Array.isArray(account?.access);
/** May the account do this? A department account is asked about its roles elsewhere, so the answer for it is yes. */
export const allows = (account, ...keys) => !limited(account) || keys.some(key => account.access.includes(key));
export const allowsAll = (account, ...keys) => !limited(account) || keys.every(key => account.access.includes(key));
/** The page whose permissions apply to an address, e.g. 'planner'. */
export function pageOf(address) {
  const path = address.split(/[?#]/)[0].replace(/\/+$/,'') || '/';
  if (path === planner || path.startsWith(planner+'/')) {
    const page = path.slice(planner.length+1).split('/')[0];
    return Object.keys(PLANNER_PAGES).find(key => PLANNER_PAGES[key].includes(page)) || (['merch','system','users'].includes(page) ? '' : 'planner');
  }
  return HOST_PAGES.find(([pattern]) => pattern.test(path))?.[1] || '';
}
export function mayOpen(address, account) {
  if (/^\/tools(?:[/?#]|$)/i.test(address)) return (Array.isArray(account?.roles) ? account.roles : [String(account?.role||'').trim().toLowerCase()]).includes('admin');
  if (!limited(account)) return true;
  const path = address.split(/[?#]/)[0].replace(/\/+$/,'') || '/', access = account.access;
  if (/^\/account(\/|$)/.test(path)) return true;
  if (path === '/production/scan') return account.stations?.length > 0;
  if (station(path)) return !!account.stations?.includes(station(path).act);
  if (path === '/production/lot') return access.includes('production:view') || access.includes('planner:view');
  if (path === '/imports') return access.some(key => key.startsWith(IMPORTS));
  const source = path.match(/^\/imports\/data\/([^/]+)$/)?.[1], report = path.match(/^\/imports\/([^/]+)$/)?.[1];
  if (source) return !!SOURCES[source] && [SOURCES[source][0]+':view','reports:view',IMPORTS+SOURCES[source][1]].some(key => access.includes(key));
  if (report) return !!SOURCES[report] && access.includes(IMPORTS+SOURCES[report][1]);
  const page = pageOf(path);
  return !!page && access.includes(page+':view');
}
// The station whose permissions a department workbook needs for its File Back.
const FILE_STATIONS = {closing:['closing'],orderlines:['closing'],finishing:['finishing'],lotmaking:['lotmaking'],labdip:['labdip'],chemicals:['dyes'],jet:['jet'],processing:['rope','heat','finish']};
const PLAN_FILES = ['machineplan','issueplan','requirements','preplan','redye','machines','u3'];
/** What the Excel menu of a list offers: the report, and the workbook with its File Back. */
export function workbookAccess(kind, account) {
  if (!limited(account)) return {report:true,edit:true};
  if (kind === 'quality') return {report:allows(account,'production:download'),edit:allows(account,'production:approve')};
  if (kind === 'mapping') return {report:allows(account,'master:download'),edit:allows(account,'master:import')};
  if (PLAN_FILES.includes(kind)) return {report:allows(account,'planner:download'),edit:allows(account,'planner:import')};
  const acts = FILE_STATIONS[kind] || Object.values(FILE_STATIONS).flat();
  return {report:allows(account,'production:download'),edit:allows(account,'production:import') && acts.some(act => allowsAll(account,'scan:'+act,'correct:'+act))};
}
export const mayCorrect = (account, act) => !Array.isArray(account?.corrects) || account.corrects.includes(act);

// How the planner screens show themselves to a configurable role: with the tools of the department whose work it may do there.
const ENTRY = {greige:['lotmaking','greige'],labdip:['labdip','lab'],closings:['closing','dyehouse'],finishing:['finishing','finishing']};
export function plannerRole(page, account) {
  const can = key => account.access.includes(key);
  if (page === 'jobwork') return can('jobwork:edit') ? 'planner' : 'director';
  if (ENTRY[page]) return can('scan:'+ENTRY[page][0]) ? ENTRY[page][1] : 'director';
  if (page === 'quality') return can('production:approve') ? 'quality' : 'director';
  if (page === 'mes' || page === 'receipts') return can('production:edit') ? (page === 'mes' ? 'dyehouse' : 'greige') : 'director';
  const area = pageOf(planner+'/'+page);
  if (area === 'master') return can('master:edit') ? 'planner' : 'director';
  return area === 'planner' && ['planner:create','planner:edit','planner:approve'].some(can) ? 'planner' : 'director';
}

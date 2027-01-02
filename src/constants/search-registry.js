import { ALL_NAV_ITEMS, IMPORT_SECTIONS, SOURCE_REPORTS, importHref, sourceHref, workspaceSections, workContext, routeAccess } from './navigation.js';
import { reportCatalogue } from './report-catalogue.js';
import { JOBWORK_PATH, PLANNER_BASE, dyeingRequirementHref, plannerDestination, plannerHref } from '../planner/navigation.js';
import { canAccess } from './permissions.js';
import { mayOpen } from './access.js';

const metadata = {
  '/': ['Factory dashboard','home overview kpi'],
  '/search': ['Search for operational records and pages','global search lookup'],
  '/job-cards': ['Job Card register and allocations','jc card jobcard manual lot'],
  '/job-cards/open': ['Open Job Cards','open jc opening ojc active'],
  '/job-cards/closed': ['Closed Job Cards','close jc closed jc cjc'],
  '/job-cards/partial': ['Partially Closed Job Cards','part closure jc'],
  '/orders/pendency': ['ERP outstanding dyeing requirements','pending order demand balance pendency'],
  [dyeingRequirementHref]: ['Calculated requirements, existing Job Cards and the saved plan','calculated order lines net dyeing requirement projected demand planning demand'],
  '/reports': ['Browse the available reports and exports','report reports workbook excel download'],
  '/imports': ['ERP report uploads, receipts and history','lud last updated uploaded import history'],
  '/master-data/fabric-mapping': ['Match ERP fabric names to stock','fabric match unmatched fabric aliases map quality'],
  '/stock/greige': ['Reported greige by unit and planner material availability','greige inventory availability u2 u3 stock'],
  [sourceHref('greige-stock-u2')]: ['U-2 stock balances and snapshots','unit 2 u2 u-2 greige warehouse'],
  [sourceHref('greige-stock-u3')]: ['U-3 stock balances and snapshots','unit 3 u3 u-3 greige warehouse'],
  '/stock/greige?panel=commitments': ['U-2 reservations, available stock, affected batches and shortages','stock reservation shortage allocation'],
  '/stock/greige?panel=commitments&status=short': ['U-2 work with shortages and holds','shortage short insufficient greige'],
  '/administration': ['Account roles, access and user status','user management users permissions administrator accounts'],
  [plannerHref('rules?tab=classes')]: ['Kind of work, dye colour and planning of every order','classification domestic brands customer market dye process white base printing swatch already dyed'],
  '/account/password': ['Change your password or PIN and set up another browser','password pin account profile browser setup'],
  '/account/contact': ['Manage email, mobile verification and communication preferences','profile contact phone mobile verification email sms whatsapp'],
  '/tools': ['Fabric, dyeing, yarn and costing calculators with unit conversions','gsm calculator converter kg to mtr metre sqm width roll weight liquor ratio dosage denier tex count shrinkage costing'],
  '/tools/formulas': ['Manage and test business formulas','formula expression calculation version activate restore'],
  '/tools/qr': ['QR labels for job cards, lots and orders, one or many','qr code label print sticker bulk'],
  [plannerHref('machines')]: ['Machine master, downtime and verified profiles','machine master jet stenter capacity profile'],
  [plannerHref('machine')]: ['When and where every lot is dyed','machine slot batch scheduling capacity'],
  [plannerHref('lots')]: ['Every planned lot with its stock state','pending lots unassigned held short future lots'],
  [plannerHref('calendar')]: ['Planned dates, free slots and capacity','calendar capacity free slots'],
  [plannerHref('preplan')]: ['Fixed DYE ON dates and FIRST orders','pre plan preplan first dye on fixed date priority'],
  [plannerHref('holds')]: ['Orders on hold and hold requests','holds and exceptions release hold request'],
  [plannerHref('issue')]: ['Release the lots of the next issue day','issue ready approve material stock short'],
  [plannerHref('status')]: ['Report dates, reconciliation and the last plan','planning data readiness overview today re-plan generate'],
  [JOBWORK_PATH]: ['Jobwork requirements and customer material','job work jobwork outside party'],
  [plannerHref('redye')]: ['Re-dye, reprocess, rejection and confirmed shortages','redye re dye rejection rejected reprocess'],
  [plannerHref('quality')]: ['Quality acceptance and disposition','rejection rejected quality qc disposition'],
  [plannerHref('mes')]: ['Batch start and end, cleaning, machine downtime and the event record','mes execution production batch times trace jet down cleaning'],
  [plannerHref('receipts')]: ['Greige receipts and expected greige','mes greige receipt in-house knitting supplier'],
  '/production/work': ['What every department has to do now','work to do queue pending next step task lot making lab dip jet closing finishing'],
  '/production/scan': ['Scan a lot and record its stage','scan qr lot making lab dip chemical issue dyes jet loading batch closing rope opening heat setting stenter loading finishing station'],
  [plannerHref('live')]: ['Issued work and machine status','production tv live board screen'],
  [plannerHref('labdip')]: ['Lab dip approvals and issued work','labdip lab dip recipe shade'],
  [plannerHref('rules?tab=clubbing')]: ['Which customers and brands may share a lot','clubbing combine customers brands share lot policy adidas'],
  [plannerHref('rules')]: ['Dyeing planning rules','planning rules g1 g2 g3 g4'],
  [plannerHref('closings')]: ['Dye-house closing and carry-forward','close closing done part done carry forward file back'],
  [plannerHref('downloads')]: ['Workbooks and department day packs','reports excel export file back download'],
  '/reports/lud': ['Last successful ERP imports','lud last updated date report import history'],
};
const canonical = path => {
  if (path===PLANNER_BASE) return plannerHref('machine');
  if (path==='/production') return '/production/work';
  if (path==='/inventory') return '/stock/greige';
  if (path.startsWith(PLANNER_BASE+'/')) return plannerDestination(path.slice(PLANNER_BASE.length+1));
  return path;
};
const features=new Map();
function feature(title,path,workspace,keywords='',access=routeAccess[path]) {
  const target=canonical(path);
  if (features.has(target)) return;
  const [description,aliases]=metadata[target]||metadata[path]||[title,''];
  features.set(target,{title,path:target,workspace,category:'Pages and features',description,keywords,aliases,access});
}
for (const workspace of ALL_NAV_ITEMS) {
  for (const [title,path] of workspaceSections(workspace.path)) feature(title,path,workspace.title);
  feature(workspace.title,workspace.path,workspace.title);
}
for (const path of [plannerHref('machine'),plannerHref('greige'),plannerHref('closings'),plannerHref('finishing'),plannerHref('quality'),'/production/tracker']) {
  for (const [title,href] of workContext(path)) feature(title,href,href.startsWith(PLANNER_BASE)&&path===plannerHref('machine')?'Dyeing Planner':'Production');
}
for (const [title,path,workspace] of [
  ['Planner overview and reconciliation',plannerDestination('nath'),'Dyeing Planner'],
  ['Draft Machine Plan',plannerHref('machine/draft'),'Dyeing Planner'],
  ['Reservations and availability','/stock/greige?panel=commitments','Inventory'],
  ['Stock shortages','/stock/greige?panel=commitments&status=short','Inventory'],
  ['Issued lot making',plannerHref('greige/make'),'Production'],
  ['TV mode',plannerHref('live?tv=1'),'Production'],
  ['Brand clubbing',plannerHref('rules?tab=clubbing'),'Master Data'],
  ['Order classification',plannerHref('rules?tab=classes'),'Master Data'],
  ['Planner data and backup',plannerHref('system'),'Administration'],
  ['Change password or PIN','/account/password','Account'],
  ['Account profile','/account/contact','Account'],
]) feature(title,path,workspace);

const reportRecords=reportCatalogue.flatMap(([workspace,reports])=>reports.map(([title,path,description])=>{
  const target=canonical(path);
  return {title,path:target,workspace,description,category:'Reports',keywords:'report reports',aliases:metadata[target]?.[1],access:routeAccess[path]||routeAccess[target]};
}));
const reportedSources=new Set(reportRecords.map(report=>report.path));
for (const [,sources] of IMPORT_SECTIONS) for (const [id,title] of sources) {
  if (!reportedSources.has(sourceHref(id))) reportRecords.push({title:title+' source',path:sourceHref(id),workspace:'Data Imports',
    description:'Imported records and report history',category:'Reports',keywords:'report source data import history'});
  feature('Upload '+title,importHref(id),'Data Imports','import upload '+title,SOURCE_REPORTS[id]);
}
export const searchableReports=reportRecords;
export const searchRegistry=[...features.values(),...reportRecords];

export const searchText=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const compact=text=>text.replaceAll(' ','');
function near(a,b) {
  if (a.length<4||Math.abs(a.length-b.length)>1) return false;
  let errors=0, i=0, j=0;
  while(i<a.length&&j<b.length) {
    if(a[i]===b[j]) {i++;j++;continue;}
    if(++errors>1) return false;
    if(a.length>=b.length) i++;
    if(b.length>=a.length) j++;
  }
  return errors+(a.length-i)+(b.length-j)<=1;
}
function rank(entry, query) {
  const title=searchText(entry.title);
  if (title===query||compact(title)===compact(query)) return 100;
  if (title.startsWith(query)||compact(title).startsWith(compact(query))) return 85;
  const words=searchText([entry.title,entry.keywords,entry.aliases,entry.description,entry.workspace].join(' ')).split(' ');
  const queryWords=query.split(' ');
  if (queryWords.every(word=>words.some(candidate=>candidate.startsWith(word)))) return 65;
  if (queryWords.every(word=>words.some(candidate=>candidate.startsWith(word)||near(word,candidate)))) return 45;
  return 0;
}
export function searchDestinations(term, user, entries=searchRegistry) {
  const query=searchText(term);
  if(!query) return [];
  return entries.filter(entry=>mayOpen(entry.path,user)&&(!entry.access||canAccess(entry.access,user))).map(entry=>[entry,rank(entry,query)])
    .filter(([,score])=>score).sort(([a,x],[b,y])=>y-x||a.title.localeCompare(b.title)).map(([entry])=>entry);
}

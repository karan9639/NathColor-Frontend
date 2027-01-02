import { Suspense } from 'react';
import { lazy } from '@/utils/lazy-page';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { AppShell } from '@/layouts/AppShell';
import { EmptyState, LoadingState } from '@/components/ui/panel';
import { RequireAuth, Guard } from './RouteGuards';
import { JOBWORK_PATH, plannerDestination, plannerHref } from '@/planner/navigation';
import { SCAN_STATIONS } from '@/constants/production-stages';
import { OperatorShell } from '@/layouts/OperatorShell';
const loadLogin = () => import('@/pages/login');
const LoginPage = lazy(() => loadLogin().then(module => ({ default: module.LoginPage })));
const AfterLogin = lazy(() => loadLogin().then(module => ({ default: module.AfterLogin })));
const DashboardPage = lazy(() => import('@/pages/dashboard'));
const JkiDyeingPage = lazy(() => import('@/pages/jki-dyeing'));
const OrdersPage = lazy(() => import('@/pages/orders'));
const OrderTrackerPage = lazy(() => import('@/pages/order-tracker'));
const DyeingProgramsPage = lazy(() => import('@/pages/dyeing-programs'));
const GreigeStockPage = lazy(() => import('@/pages/stock/greige'));
const YarnStockPage = lazy(() => import('@/pages/stock/yarn'));
const JobCards = lazy(() => import('@/pages/job-cards'));
const RecipesPage = lazy(() => import('@/pages/recipes'));
const StageEntryPage = lazy(() => import('@/pages/production/stage-entry'));
const ScanHome = lazy(() => import('@/pages/production/scan-home'));
const InProgressPage = lazy(() => import('@/pages/production/in-progress'));
const WorkPage = lazy(() => import('@/pages/production/work'));
const LotPage = lazy(() => import('@/pages/production/lot'));
const TrackerPage = lazy(() => import('@/pages/production/tracker'));
const Unit3POPlannerPage = lazy(() => import('@/pages/unit3/po-planner'));
const RecordsPage = lazy(() => import('@/pages/production/records'));
const ReportPages = lazy(() => import('@/pages/reports'));
const ImportsRouter = lazy(() => import('@/pages/imports'));
const ToolsPage = lazy(() => import('@/pages/tools/calculators'));
const FormulaPage = lazy(() => import('@/pages/tools/formulas'));
const QrPage = lazy(() => import('@/pages/tools/qr'));
const FabricMappingPage = lazy(() => import('@/pages/tools/fabric-mapping'));
const UnifiedOrders = lazy(() => import('@/pages/unified-orders'));
const JobCardDetail = lazy(() => import('@/pages/job-card-detail'));
const ChangePassword = lazy(() => import('@/pages/change-password'));
const Profile = lazy(() => import('@/pages/profile'));
const CustomerAssignments=lazy(()=>import('@/pages/customer-assignments'));
const Administration = lazy(() => import('@/pages/administration'));
const SourceReport = lazy(() => import('@/pages/source-report'));
const PendencyUpload = lazy(() => import('@/pages/pendency-upload'));
const PlannerOverview = lazy(() => import('@/pages/planner-overview'));
const ReportCatalogue = lazy(() => import('@/pages/report-catalogue'));
const GlobalSearch = lazy(() => import('@/pages/global-search'));
const WorkspaceIndex = lazy(() => import('@/pages/workspaces').then(module => ({default:module.WorkspaceIndex})));
const DataImports = lazy(() => import('@/pages/workspaces').then(module => ({default:module.DataImports})));
// A station operator has one screen; everybody else has the full application.
function Shell() {
    return useAuth().user?.operator ? <OperatorShell/> : <AppShell/>;
}
function LegacyPlannerRedirect() {
    const location=useLocation();
    const section=location.hash.startsWith('#/') ? location.hash.slice(2) : location.pathname.slice('/jki-dyeing'.length).replace(/^\/+/, '');
    return <Navigate to={plannerDestination(section+(section.includes('?')?'':location.search))} state={location.state} replace/>;
}
function PlannerAlias({section}) {
  const {search,hash,state}=useLocation();
  return <Navigate to={plannerDestination(section+search)+hash} state={state} replace/>;
}
function StageAlias() {
  const {day}=useParams();
  return <PlannerAlias section={day?'stages/'+day:'stages'}/>;
}
function PlanningHome() {
  const {user}=useAuth();
  const {hash,search,state}=useLocation();
  if (hash.startsWith('#/')) {
    const section=hash.slice(2);
    return <Navigate to={plannerDestination(section+(section.includes('?')?'':search))} state={state} replace/>;
  }
  const panel=new URLSearchParams(search).get('panel');
  if(panel==='inputs'||panel==='daily') return <Navigate to={plannerDestination((panel==='daily'?'today':'nath')+search)} state={state} replace/>;
  if(hash==='#daily-production') return <Navigate to={plannerHref('live')} state={state} replace/>;
  // A merchandiser starts at the own requirements, everybody else at the plan.
  const home=user?.roles?.length && user.roles.every(role=>role==='merch') ? 'orders' : 'machine';
  return <Navigate to={plannerHref(home)+search+hash} state={state} replace/>;
}
function PendencyWorkspace() {
  const {search,hash,state}=useLocation();
  const params=new URLSearchParams(search);
  if(params.get('view')==='dyeing') {
    params.delete('view');
    return <Navigate to={plannerHref('orders')+(params.size?'?'+params:'')+hash} state={state} replace/>;
  }
  return <UnifiedOrders key="pendency" pendency/>;
}
function RouteAlias({to,defaults={},fixed={}}) {
  const {search,hash,state}=useLocation();
  const params=new URLSearchParams(search);
  for(const [key,value] of Object.entries(defaults)) if(!params.has(key)) params.set(key,value);
  for(const [key,value] of Object.entries(fixed)) params.set(key,value);
  return <Navigate state={state} to={to+(params.size?'?'+params:'')+hash} replace/>;
}
export function App() {
    const { isAuthenticated } = useAuth();
    return (<BrowserRouter>
      <Routes>
        <Route path="/jki-dyeing/*" element={<LegacyPlannerRedirect />} />
        <Route path="/login" element={<Suspense fallback={<LoadingState label="Loading sign-in…" />}>
          {isAuthenticated ? <AfterLogin /> : <LoginPage />}
        </Suspense>}/>
        <Route path="/account/password" element={<RequireAuth><Suspense fallback={<LoadingState/>}><ChangePassword/></Suspense></RequireAuth>}/>
        <Route path="/account/contact" element={<RequireAuth><Suspense fallback={<LoadingState/>}><Profile/></Suspense></RequireAuth>}/>
        <Route element={<RequireAuth>
              <Shell />
            </RequireAuth>}>
          <Route index element={<Guard><DashboardPage /></Guard>}/>
          <Route path="search" element={<Guard><GlobalSearch /></Guard>}/>
          <Route path="orders" element={<Guard><UnifiedOrders key="all" /></Guard>}/>
          <Route path={JOBWORK_PATH} element={<Guard><JkiDyeingPage page="jobwork"/></Guard>}/>
          <Route path="orders/pendency" element={<Guard><PendencyWorkspace /></Guard>}/>
          <Route path="inventory" element={<RouteAlias to="/stock/greige"/>}/>
          <Route path="job-cards" element={<Guard><JobCards key="all" /></Guard>}/>
          <Route path="job-cards/detail/:jobCardNo" element={<Guard><JobCardDetail /></Guard>}/>
          <Route path="job-cards/open" element={<Guard><JobCards key="open" state="Open"/></Guard>}/>
          <Route path="job-cards/partial" element={<Guard><JobCards key="partial" state="Partially closed"/></Guard>}/>
          <Route path="job-cards/closed" element={<Guard><JobCards key="closed" state="Closed"/></Guard>}/>
          <Route path="job-cards/review" element={<Guard><JobCards key="review" state="Needs review"/></Guard>}/>
          <Route path="dispatch" element={<Guard><SourceReport kind="dispatch" title="Dispatch"/></Guard>}/>
          <Route path="production" element={<RouteAlias to="/production/work"/>}/>
          <Route path="production/work" element={<Guard><WorkPage /></Guard>}/>
          <Route path="tools" element={<Guard><ToolsPage /></Guard>}/>
          <Route path="administration" element={<Guard><Administration /></Guard>}/>
          <Route path="reports" element={<Guard><ReportCatalogue /></Guard>}/>
          {['master-data','production/stages'].map(path => <Route key={path} path={path} element={<Guard><WorkspaceIndex /></Guard>}/>)}
          <Route path="imports" element={<Guard><DataImports /></Guard>}/>
          <Route path="imports/pendency" element={<Guard><PendencyUpload /></Guard>}/>
          <Route path="imports/data/:kind" element={<Guard><SourceReport /></Guard>}/>
          <Route path="orders/tracker" element={<Guard><OrderTrackerPage /></Guard>}/>
          <Route path="orders/detail/:orderId" element={<Guard><OrderTrackerPage /></Guard>}/>
          <Route path="orders/all" element={<Guard><OrdersPage key="all" menuKey="SearchOrdersPageKey"/></Guard>}/>
          <Route path="orders/domestic" element={<RouteAlias to="/orders/pendency" fixed={{classification:'domestic'}}/>}/>
          <Route path="orders/brands" element={<RouteAlias to="/orders/pendency" fixed={{classification:'brand'}}/>}/>
          {['master-data/order-classification','planning/jki-dyeing/classes'].map(path=><Route key={path} path={path} element={<RouteAlias to={plannerHref('rules')} fixed={{tab:'classes'}}/>}/>)}
          <Route path="planning/jki-dyeing/merch" element={<Guard><CustomerAssignments/></Guard>}/>
          <Route path="planning/jki-dyeing/users" element={<RouteAlias to="/administration"/>}/>
          <Route path="planning/jki-dyeing/jobwork" element={<RouteAlias to={JOBWORK_PATH}/>}/>
          {['search','today','nath'].map(section=><Route key={section} path={'planning/jki-dyeing/'+section} element={<PlannerAlias section={section}/>}/>)}
          <Route path="planning/jki-dyeing" element={<Guard><PlanningHome/></Guard>}/>
          <Route path="planning/jki-dyeing/status" element={<Guard><PlannerOverview/></Guard>}/>
          <Route path="planning/jki-dyeing/stages/:day?" element={<StageAlias/>}/>
          <Route path="planning/jki-dyeing/stock" element={<PlannerAlias section="stock"/>}/>
          <Route path="planning/jki-dyeing/*" element={<Guard><JkiDyeingPage /></Guard>}/>
          <Route path="planning" element={<RouteAlias to="/planning/jki-dyeing"/>}/>
          <Route path="planning/department-lots" element={<RouteAlias to="/planning/jki-dyeing"/>}/>
          <Route path="department-lots/*" element={<RouteAlias to="/planning/jki-dyeing"/>}/>
          <Route path="dyeing-programs" element={<Guard><DyeingProgramsPage /></Guard>}/>
          <Route path="stock/greige" element={<Guard><GreigeStockPage /></Guard>}/>
          <Route path="stock/yarn" element={<Guard><YarnStockPage /></Guard>}/>
          <Route path="stock/job-card-lots" element={<RouteAlias to="/job-cards" defaults={{view:'allocations'}}/>}/>
          <Route path="recipes" element={<Guard><RecipesPage /></Guard>}/>
          <Route path="production/scan" element={<Guard><ScanHome /></Guard>}/>
          {SCAN_STATIONS.map((stage) => (<Route key={stage.slug} path={`production/${stage.slug}`} element={<Guard><StageEntryPage stage={stage}/></Guard>}/>))}
          <Route path="production/in-progress" element={<Guard><InProgressPage /></Guard>}/>
          <Route path="production/lot" element={<Guard><LotPage /></Guard>}/>
          <Route path="production/tracker" element={<Guard><TrackerPage /></Guard>}/>
          <Route path="unit3/po-planner" element={<Guard><Unit3POPlannerPage /></Guard>}/>
          <Route path="production/records" element={<Guard><RecordsPage /></Guard>}/>
          <Route path="reports/:report" element={<Guard><ReportPages /></Guard>}/>
          <Route path="imports/knitting-completion" element={<RouteAlias to="/imports/knitting-po-planning"/>}/>
          {['jobwork','colours'].map(kind => <Route key={kind} path={`imports/${kind}`} element={<Guard><PendencyUpload key={kind} kind={kind}/></Guard>}/>)}
          <Route path="imports/:kind" element={<Guard><ImportsRouter /></Guard>}/>
          <Route path="tools/gsm" element={<RouteAlias to="/tools"/>}/>
          <Route path="tools/formulas" element={<Guard><FormulaPage /></Guard>}/>
          <Route path="master-data/fabric-mapping" element={<Guard><FabricMappingPage /></Guard>}/>
          <Route path="tools/qr" element={<Guard><QrPage /></Guard>}/>
          <Route path="tools/fabric-mapping" element={<Guard><FabricMappingPage /></Guard>}/>
          <Route path="tools/refresh-cache" element={<RouteAlias to="/tools"/>}/>
          <Route path="*" element={<EmptyState title="Page not found" description="The page you are looking for does not exist."/>}/>
        </Route>
      </Routes>
    </BrowserRouter>);
}

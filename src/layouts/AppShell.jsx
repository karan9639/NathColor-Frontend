import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { navigationChanged } from '@/state/store';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { BrandLogo, BrandMark } from '@/components/brand/brand-logo';
import {OwnerProvider} from '@/components/merch/scope';
import { useAuth } from '@/hooks/useAuth';
import { NAV_GROUPS, activeSection, contextActive, findNavItem, workContext, workspaceSections, routeAccess } from '@/constants/navigation';
import { cn } from '@/utils/format';
import { SCAN_STATIONS, stationPath } from '@/constants/production-stages';
// The stations are one scan screen: the open lot stays when the station is changed.
const SCAN_PATHS = new Set(SCAN_STATIONS.map(stationPath));
import { Sheet } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { config } from '@/config/env';
import { ContextLink, captureReturnState, useWorkspaceScroll } from '@/components/ui/workspace-navigation';
import { startLive, watchChanges } from '@/services/live-connection';
import { JOBWORK_PATH, plannerHref } from '@/planner/navigation';
const APP_NAME = config.appName;
const operationalQueries = new Set(['unified-orders','source-report','import-catalog','planning-overview','workspace-order','order-hold-eligibility','job-cards','job-card-workspace','global-search','greige-stock','stock-commitments','dashboard-overview','dashboard-throughput','dashboard-job-card-counts','production-live','machine-status','report']);
function Brand() {
    return (<div className="flex flex-col gap-1.5 border-b border-border/70 px-4 py-4">
      <BrandLogo markClassName="h-9" wordmarkClassName="h-5"/>
      <p className="text-xs font-medium text-muted-foreground">{APP_NAME}</p>
    </div>);
}
function NavList({ onNavigate, collapsed = false }) {
    const { can } = useAuth();
    const current = findNavItem(useLocation().pathname);
    return (<nav aria-label="Main" className="flex-1 overflow-y-auto px-2 pb-4">
      {NAV_GROUPS.map((group) => {
            const items = group.items.filter(item => can(item));
            if (!items.length)
                return null;
            return (<div key={group.label} className="mt-4 first:mt-0">
            <p className={cn('px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground', collapsed && 'sr-only')}>{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => (<li key={item.path}>
                  <NavLink to={item.path} end aria-current={current?.path === item.path ? 'page' : undefined} onClick={onNavigate} title={collapsed ? item.title : undefined} aria-label={collapsed ? item.title : undefined} className={() => cn('erp-nav-link flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-150', collapsed && 'justify-center px-2', current?.path === item.path ? 'bg-primary-soft font-medium text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground')}>
                    <item.icon className="size-4 shrink-0" aria-hidden="true"/>
                    <span className={collapsed ? 'sr-only' : 'truncate'}>{item.title}</span>
                  </NavLink>
                </li>))}
            </ul>
          </div>);
        })}
    </nav>);
}
function UserFooter() {
    const { username, user, role } = useAuth();
    const displayName = user?.fullname || username || 'Account';
    return (<div className="flex items-center gap-2 border-t border-border bg-brand-soft/30 px-4 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase">{displayName.slice(0, 2)}</span>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-medium">{displayName}</p>
        <Link to="/account/contact" className="text-xs text-primary hover:underline">Account profile</Link>
        {role && <p className="truncate text-xs capitalize text-muted-foreground">{user?.roles?.join(', ') || 'View only'}</p>}
      </div>
    </div>);
}
// A second row with one view says nothing the page does not say.
const several = views => views.length > 1 ? views : [];
export function AppShell() {
    const { logout, isLoggingOut, user,can } = useAuth();
    const [collapsed, setCollapsed] = useState(false);
    const mainScrollRef = useRef(null);
    const dispatch = useDispatch();
    const open = useSelector((state) => state.ui.navigationOpen);
    const setOpen = (value) => dispatch(navigationChanged(value));
    const location = useLocation();
    const navigate=useNavigate();
    const current = findNavItem(location.pathname);
    const plannerWorkspace = !/\/merch$/.test(location.pathname) && (location.pathname===JOBWORK_PATH || /^\/planning\/jki-dyeing\/.+/.test(location.pathname));
    const tvRoute=location.pathname==='/planning/jki-dyeing/live' && new URLSearchParams(location.search).get('tv')==='1';
    const tabs = workspaceSections(current?.path).filter(([,href])=>!routeAccess[href]||can(routeAccess[href]));
    const planning=location.pathname.startsWith(plannerHref('')+'/');
    // The views of Machine Plan are panels of one screen, opened from its own bar; they are no second row of pages.
    const context=planning && workContext(location.pathname)[0]?.[1]===plannerHref('machine') ? [] : several(workContext(location.pathname));
    const cache = useQueryClient();
    const id=user?._id||user?.id||user?.email;
    useEffect(()=>id?startLive(id):undefined,[id]);
    useEffect(() => {
        let update;
        const refresh=()=>void cache.invalidateQueries({predicate:query=>operationalQueries.has(query.queryKey[0])});
        const unsubscribe=watchChanges(()=>{
          clearTimeout(update);
          update=setTimeout(refresh,350);
        });
        return ()=>{clearTimeout(update);unsubscribe();};
    }, [cache]);
    useEffect(()=>{
      const shortcut=event=>{
        if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){
          event.preventDefault();
          if(location.pathname==='/search') document.querySelector('main input[type=search]')?.focus();
          else navigate('/search',{state:captureReturnState(location)});
        }
      };
      window.addEventListener('keydown',shortcut);
      return ()=>window.removeEventListener('keydown',shortcut);
    },[location,navigate]);
    useEffect(() => {
        dispatch(navigationChanged(false));
        // On narrow screens the tab rows scroll sideways: show the open one.
        document.querySelectorAll('.app-shell-root nav [aria-current="page"]').forEach((tab) => {
            const row = tab.closest('nav');
            if (row.scrollWidth > row.clientWidth) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
        });
    }, [location.pathname, dispatch]);
    // The SPA owns scroll restoration; browser document-level restoration can
    // jump when a navigation changes between collapsed/expanded sidebar widths.
    useEffect(() => {
        const previous = window.history.scrollRestoration;
        window.history.scrollRestoration = 'manual';
        return () => { window.history.scrollRestoration = previous; };
    }, []);
    useEffect(() => {
        const desktop = window.matchMedia('(min-width: 64rem)');
        function closeMobileNav() {
            if (desktop.matches) dispatch(navigationChanged(false));
        }
        desktop.addEventListener('change', closeMobileNav);
        return () => desktop.removeEventListener('change', closeMobileNav);
    }, [dispatch]);
    useWorkspaceScroll(mainScrollRef);
    return (
      <div className="app-shell-root flex min-h-0 w-full overflow-hidden">
<a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-white">Skip to content</a>
        <aside className={cn('erp-sidebar no-print hidden h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-border transition-[width] duration-200 lg:flex', collapsed ? 'w-16' : 'w-60')}>
          {collapsed ? <div className="flex h-16 items-center justify-center"><BrandMark className="h-8" /></div> : <Brand />}
          <NavList collapsed={collapsed} />
          {!collapsed && <UserFooter />}
        </aside>

        <Sheet open={open} onOpenChange={setOpen} title="Navigation">
          <Brand />
          <NavList onNavigate={() => setOpen(false)} />
          <UserFooter />
        </Sheet>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <header className="erp-topbar no-print relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-3 backdrop-blur sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setOpen(true)}
                aria-label="Open navigation"
                aria-expanded={open}
                aria-haspopup="dialog"
                className="lg:hidden"
              >
                <Menu aria-hidden="true" />
              </Button>
              <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => setCollapsed(value => !value)}>{collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}</Button>
              <p className="truncate text-sm font-semibold">
                {current?.title ?? (location.pathname==='/search'?'Search':APP_NAME)}
              </p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
              <ContextLink to="/search" aria-label="Search NathColor" title="Search NathColor (Ctrl+K / Cmd+K)" onClick={event=>{
                if(location.pathname==='/search'&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
                  event.preventDefault();document.querySelector('main input[type=search]')?.focus();
                }
              }} className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"><Search className="size-4" aria-hidden="true"/></ContextLink>
              <Button
                variant="outline"
                size="sm"
                loading={isLoggingOut}
                disabled={isLoggingOut}
                onClick={async () => {
                  try {
                    await logout();
                    toast.success("Signed out successfully.");
                  } catch {
                    toast.error("Could not confirm sign-out. Try again before leaving this device.");
                  }
                }}
                aria-label="Log out"
                className={cn(
                  "h-9 gap-2 rounded-lg border-brand/25",
                  "bg-brand-soft px-3.5 font-medium text-primary",
                  "shadow-none transition-all duration-200",
                  "hover:border-primary hover:bg-primary hover:text-white",
                  "focus-visible:ring-2 focus-visible:ring-brand/30",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                )}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden min-[400px]:inline">Sign out</span>
              </Button>
            </div>
          </header>
          {!tvRoute && tabs.length > 0 && <nav aria-label={current.title + ' sections'} className="no-print flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface px-3 sm:px-5">
            {tabs.map(([label,href]) => {
              const active=activeSection(location.pathname)===href;
              return <Link key={href} to={href} aria-current={active?'page':undefined} className={cn('shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm',active?'border-primary font-semibold text-primary':'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>;
            })}
          </nav>}
          {context.length>0 && <nav className="no-print flex shrink-0 gap-2 overflow-x-auto border-b border-border bg-surface px-3 py-1" aria-label="Views of this workspace">
            {context.map(([label,href])=>{const active=contextActive(location.pathname,href);return <Link key={href} to={href} aria-current={active?'page':undefined} className={cn('shrink-0 rounded-md px-2.5 py-2 text-sm',active?'bg-muted font-medium text-foreground':'text-muted-foreground hover:text-foreground')}>{label}</Link>;})}
          </nav>}
          <OwnerProvider key={user?.id}>
          <main ref={mainScrollRef} id="main-content" tabIndex={-1} className={cn("app-content-scroll flex min-h-0 w-full min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto overscroll-contain p-3 [&>*]:shrink-0 sm:p-5 xl:p-6", plannerWorkspace && "jki-host-content")}>
            <ErrorBoundary key={plannerWorkspace && location.pathname!==JOBWORK_PATH ? 'planner' : SCAN_PATHS.has(location.pathname) ? 'scan' : location.pathname}><Outlet /></ErrorBoundary>
          </main></OwnerProvider>
        </div>
      </div>
    );
}

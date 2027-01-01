import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { navigationChanged } from '@/state/store';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { BrandLogo, BrandMark } from '@/components/brand/brand-logo';
import { OwnerPicker, OwnerProvider } from '@/components/merch/scope';
import { useAuth } from '@/hooks/useAuth';
import { NAV_GROUPS, activeSection, contextActive, findNavItem, opens, workContext, workspaceEntry, workspaceSections } from '@/constants/navigation';
import { cn } from '@/utils/format';
import { SCAN_STATIONS, stationPath } from '@/constants/production-stages';
// The stations are one scan screen: the open lot stays when the station is changed.
const SCAN_PATHS = new Set(SCAN_STATIONS.map(stationPath));
import { Sheet } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { config } from '@/config/env';
import { ContextLink, captureReturnState, useWorkspaceScroll } from '@/components/ui/workspace-navigation';
import { startLive, watchSettled } from '@/services/live-connection';
import { SyncNotice } from '@/components/sync-notice';
import { UpdateNotice } from '@/components/update-notice';
import { JOBWORK_PATH, plannerHref } from '@/planner/navigation';
const APP_NAME = config.appName;
// Everything but accounts follows what is saved in production. Only the lists on the open screen load again; the others do so when they are opened.
const KEPT = new Set(['accounts','account-profile','access-role-history','communication-history','customer-assignments','merch-accounts']);
// The brand row is as high as the header beside it, so both lines meet.
function Brand() {
    return (<div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4">
      <BrandLogo className="gap-2" markClassName="h-7" wordmarkClassName="h-4"/>
      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border"/>
      <span className="truncate text-sm font-semibold tracking-tight text-foreground">{APP_NAME}</span>
    </div>);
}
function NavList({ onNavigate, collapsed = false }) {
    const { user } = useAuth();
    const current = findNavItem(useLocation().pathname);
    return (<nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3">
      {NAV_GROUPS.map((group) => {
            const items = group.items.map(item => [item, workspaceEntry(item, user)]).filter(([, href]) => href);
            if (!items.length)
                return null;
            return (<div key={group.label} className={cn('first:mt-0', collapsed ? 'mt-2 border-t border-border pt-2 first:border-0 first:pt-0' : 'mt-4')}>
            <p className={cn('px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground', collapsed && 'sr-only')}>{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map(([item, href]) => (<li key={item.path}>
                  <Link to={href} aria-current={current?.path === item.path ? 'page' : undefined} onClick={onNavigate} title={collapsed ? item.title : undefined} aria-label={collapsed ? item.title : undefined} className={cn('erp-nav-link flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm pointer-coarse:min-h-11', collapsed && 'justify-center px-0', current?.path === item.path ? 'bg-primary-soft font-medium text-primary' : 'text-foreground/80 hover:bg-muted hover:text-foreground')}>
                    <item.icon className="size-[18px] shrink-0" aria-hidden="true"/>
                    <span className={collapsed ? 'sr-only' : 'truncate'}>{item.title}</span>
                  </Link>
                </li>))}
            </ul>
          </div>);
        })}
    </nav>);
}
function UserFooter({ collapsed = false, onNavigate }) {
    const { username, user } = useAuth();
    const displayName = user?.fullname || username || 'Account', roles = [...(user?.roles || []), ...(user?.customRoles || [])].map(role => role.replace(/^op_/, '')).join(', ') || 'View only';
    const avatar = <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold uppercase text-primary">{displayName.slice(0, 2)}</span>;
    return <Link to="/account/contact" onClick={onNavigate} aria-label={'Account profile of ' + displayName} title={collapsed ? displayName : roles}
      className={cn('flex min-h-14 shrink-0 items-center gap-2.5 border-t border-border hover:bg-muted', collapsed ? 'justify-center' : 'px-4 py-2')}>
      {avatar}
      {!collapsed && <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-medium">{displayName}</span>
        <span className="block truncate text-xs capitalize text-muted-foreground">{roles}</span>
      </span>}
    </Link>;
}
// On a phone the pages of a workspace are one list instead of two rows that scroll out of sight.
function SectionPicker({ title, tabs, here, user }) {
    const navigate = useNavigate();
    const views = tabs.map(([label, href]) => [label, href, contextOf(href).filter(([, view]) => opens(view, user))]);
    const options = views.flatMap(([label, href, more]) => more.length > 1 ? more : [[label, href]]);
    const value = options.find(([, href]) => href === here)?.[1] || options.find(([, href]) => contextActive(here, href))?.[1] || options.find(([, href]) => href === activeSection(here))?.[1] || '';
    return <Select aria-label={title + ' pages'} className="h-11 min-w-0 flex-[3] basis-0 font-medium" value={value} onChange={event => navigate(event.target.value)}>
      {!value && <option value="">{title}</option>}
      {views.map(([label, href, more]) => more.length > 1 ? <optgroup key={href} label={label}>{more.map(([name, view]) => <option key={view} value={view}>{name}</option>)}</optgroup>
        : <option key={href} value={href}>{label}</option>)}
    </Select>;
}
const contextOf = href => workContext(href)[0]?.[1] === plannerHref('machine') ? [] : workContext(href);
const COLLAPSED = 'nathcolor:sidebar';
const savedCollapsed = () => { try { return localStorage.getItem(COLLAPSED) === 'small'; } catch { return false; } };
// A second row with one view says nothing the page does not say.
const several = views => views.length > 1 ? views : [];
export function AppShell() {
    const { logout, isLoggingOut, user } = useAuth();
    const [collapsed, setCollapsed] = useState(savedCollapsed);
    const mainScrollRef = useRef(null);
    const dispatch = useDispatch();
    const open = useSelector((state) => state.ui.navigationOpen);
    const setOpen = (value) => dispatch(navigationChanged(value));
    const location = useLocation();
    const navigate=useNavigate();
    const current = findNavItem(location.pathname);
    const plannerWorkspace = !/\/merch$/.test(location.pathname) && (location.pathname===JOBWORK_PATH || /^\/planning\/jki-dyeing\/.+/.test(location.pathname));
    const tvRoute=location.pathname==='/planning/jki-dyeing/live' && new URLSearchParams(location.search).get('tv')==='1';
    const tabs = workspaceSections(current?.path).filter(([,href])=>opens(href,user));
    const planning=location.pathname.startsWith(plannerHref('')+'/');
    // The views of Machine Plan are panels of one screen, opened from its own bar; they are no second row of pages.
    const context=planning && workContext(location.pathname)[0]?.[1]===plannerHref('machine') ? [] : several(workContext(location.pathname).filter(([,href])=>opens(href,user)));
    const cache = useQueryClient();
    const id=user?._id||user?.id||user?.email;
    useEffect(()=>id?startLive(id):undefined,[id]);
    useEffect(() => watchSettled(()=>void cache.invalidateQueries({predicate:query=>!KEPT.has(query.queryKey[0])})), [cache]);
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
          {collapsed ? <div className="flex h-14 shrink-0 items-center justify-center border-b border-border"><BrandMark className="h-7" /></div> : <Brand />}
          <NavList collapsed={collapsed} />
          <UserFooter collapsed={collapsed} />
        </aside>

        <Sheet open={open} onOpenChange={setOpen} title="Navigation">
          <Brand />
          <NavList onNavigate={() => setOpen(false)} />
          <UserFooter onNavigate={() => setOpen(false)} />
        </Sheet>

        <OwnerProvider key={user?.id}>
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
              <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={() => { try { localStorage.setItem(COLLAPSED, collapsed ? '' : 'small'); } catch { /* private window: until the page is closed */ } setCollapsed(!collapsed); }}>{collapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}</Button>
              <p className={cn("text-sm font-semibold lg:hidden", SCAN_PATHS.has(location.pathname) ? "leading-tight" : "truncate")}>
                {current?.title ?? (location.pathname==='/search'?'Search':APP_NAME)}
              </p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {!tvRoute && <OwnerPicker className="hidden w-56 lg:block"/>}
              <ContextLink to="/search" aria-label="Search NathColor" title="Search NathColor (Ctrl+K / Cmd+K)" onClick={event=>{
                if(location.pathname==='/search'&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
                  event.preventDefault();document.querySelector('main input[type=search]')?.focus();
                }
              }} className="inline-flex size-9 items-center justify-center rounded-lg border pointer-coarse:size-11 border-border bg-surface text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"><Search className="size-4" aria-hidden="true"/></ContextLink>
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
                  "gap-2 px-3 max-sm:min-w-11 max-sm:px-2",
                )}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </div>
          </header>
          {!tvRoute && <SyncNotice/>}
          {!tvRoute && <UpdateNotice/>}
          {!tvRoute && <div className="no-print flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 empty:hidden lg:hidden">
            {tabs.length > 1 && <SectionPicker title={current.title} tabs={tabs} here={location.pathname} user={user}/>}
            <OwnerPicker className="min-w-0 flex-[2] basis-0"/>
          </div>}
          {!tvRoute && tabs.length > 1 && <nav aria-label={current.title + ' sections'} className="no-print hidden shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface px-3 lg:flex">
            {tabs.map(([label,href]) => {
              const active=activeSection(location.pathname)===href;
              return <Link key={href} to={href} aria-current={active?'page':undefined} className={cn('shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm',active?'border-primary font-semibold text-primary':'border-transparent text-muted-foreground hover:text-foreground')}>{label}</Link>;
            })}
          </nav>}
          {context.length>0 && <nav className="no-print hidden shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface px-3 py-1 lg:flex" aria-label="Views of this workspace">
            {context.map(([label,href])=>{const active=contextActive(location.pathname,href);return <Link key={href} to={href} aria-current={active?'page':undefined} className={cn('shrink-0 rounded-md px-2.5 py-2 text-sm',active?'bg-muted font-medium text-foreground':'text-muted-foreground hover:text-foreground')}>{label}</Link>;})}
          </nav>}
          <main ref={mainScrollRef} id="main-content" tabIndex={-1} className={cn("app-content-scroll flex min-h-0 w-full min-w-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto overscroll-contain p-3 [&>*]:shrink-0 sm:p-5 xl:p-6", plannerWorkspace && "jki-host-content")}>
            <ErrorBoundary key={plannerWorkspace && location.pathname!==JOBWORK_PATH ? 'planner' : SCAN_PATHS.has(location.pathname) ? 'scan' : location.pathname}><Outlet /></ErrorBoundary>
          </main>
        </div>
        </OwnerProvider>
      </div>
    );
}

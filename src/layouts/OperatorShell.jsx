// The whole application of a station operator: the scan screen of the assigned stations, the account and sign-out.
// The server refuses everything else for these accounts (services/operator-access.js), so no other page is offered here.
import { useEffect, useRef } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { toast } from 'sonner';
import { LogOut } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { BrandLogo } from '@/components/brand/brand-logo';
import { Button } from '@/components/ui/button';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { EmptyState } from '@/components/ui/panel';
import { UpdateNotice } from '@/components/update-notice';
import { useAuth } from '@/hooks/useAuth';
import { stationPath, stationsOf } from '@/constants/production-stages';

export function OperatorShell() {
  const { user, username, logout, isLoggingOut } = useAuth(), { pathname, search } = useLocation(), main = useRef(null), cache = useQueryClient();
  const mine = stationsOf(user), here = mine.find(station => stationPath(station) === pathname);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [pathname]);
  async function signOut() {
    try { await logout(); cache.clear(); toast.success('Signed out successfully.'); }
    catch { toast.error('Could not confirm sign-out. Try again before leaving this device.'); }
  }
  // A link to another station of this person keeps its lot; every other address opens the first station.
  if (!here && mine.length) return <Navigate to={stationPath(mine[0]) + (pathname.startsWith('/production/') ? search : '')} replace/>;
  return <div className="app-shell-root flex min-h-0 w-full flex-col overflow-hidden">
    <header className="no-print flex min-h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:px-5">
      <BrandLogo markClassName="h-7" wordmarkClassName="h-4"/>
      <Link to="/account/contact" className="ml-auto flex min-h-11 min-w-0 items-center py-1 text-right text-sm [overflow-wrap:anywhere] text-primary hover:underline">{user?.fullname || username || 'Account'}</Link>
      <Button variant="outline" size="sm" className="min-h-11 min-w-11 px-2" loading={isLoggingOut} disabled={isLoggingOut} onClick={signOut} aria-label="Sign out"><LogOut className="size-4" aria-hidden="true"/><span className="hidden min-[400px]:inline">Sign out</span></Button>
    </header>
    <UpdateNotice/>
    <main ref={main} id="main-content" tabIndex={-1} className="app-content-scroll flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-3 [&>*]:shrink-0 sm:p-5">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">{here ? <ErrorBoundary key="scan"><Outlet/></ErrorBoundary>
        : <EmptyState title="No station assigned" description="Ask your administrator to assign a scan station to this account."/>}</div>
    </main>
  </div>;
}

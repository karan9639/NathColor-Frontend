import { Suspense, createContext, useContext, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { http } from '@/services/http/client';
import { plannerHref } from '@/planner/navigation';
import { SCAN_STATIONS, stationPath } from '@/constants/production-stages';
import { Button } from '@/components/ui/button';
import { UserRound, Users, UserRoundMinus, UserRoundPlus } from 'lucide-react';
import { lazy } from '@/utils/lazy-page';

const AccountPicker = lazy(() => import('./account-picker'));

// Master data and settings are the same for every merchandiser. A station records one lot at a time, whoever its customer is.
const NOT_BY_MERCHANDISER = new Set([...['merch', 'machines', 'colours', 'rules', 'settings', 'system', 'quality', 'mes', 'compare'].map(page => plannerHref(page)), '/production/stages', '/production/scan', ...SCAN_STATIONS.map(stationPath)]);
const Context = createContext({ owners: 'all' });
export const useOwners = () => useContext(Context);
export function OwnerProvider({ children }) {
  const { user, can } = useAuth(),
    { pathname } = useLocation();
  const [params, update] = useWorkspaceQuery();
  const manager = can({ permission: 'plan.manage' }),
    merch = user?.roles?.includes('merch') && !manager;
  const [saved, set] = useState(merch ? 'mine' : 'all');
  const navigate = useNavigate();
  // Where the choice is not shown it is not used either, so no page is filtered without saying so.
  const owners = merch || !NOT_BY_MERCHANDISER.has(pathname) ? params.get('owners') || saved : 'all';
  useEffect(() => {
    if (!NOT_BY_MERCHANDISER.has(pathname)) set(owners);
  }, [owners, pathname]);
  function apply(value) {
    set(value);
    if (owners === value) return;
    update({ owners: value, page: null, customerId: null, segment: null, team: null });
  }
  const show =
    (merch || manager || user?.roles?.includes('director')) &&
    (/^\/(orders|job-cards|dyeing-programs|production|reports|dispatch|imports\/data|planning\/jki-dyeing)(\/|$)/.test(
      pathname,
    ) ||
      pathname === '/') &&
    !NOT_BY_MERCHANDISER.has(pathname);
  const accounts = useQuery({
    queryKey: ['merch-accounts'],
    enabled: show,
    staleTime: 30000,
    refetchInterval: 60000,
    queryFn: async () => (await http.get('/merch/accounts')).data.data,
  });
  const specific = !['mine', 'all', 'unassigned'].includes(owners);
  const choices = [
    ...(user?.roles?.includes('merch')
      ? [
          {
            value: 'mine',
            label: 'My Account',
            caption: pathname.startsWith('/planning/')
              ? 'My Plans'
              : pathname.startsWith('/orders')
                ? 'My Orders'
                : 'My Account',
            icon: UserRound,
          },
        ]
      : []),
    { value: 'all', label: 'All Merchandisers', icon: Users },
    { value: 'unassigned', label: 'Unassigned customers', icon: UserRoundMinus },
  ];
  return (
    <Context.Provider value={{ owners, merch, manager }}>
      {show && (
        <div className="no-print flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2 sm:px-5">
          <Suspense
            fallback={
              <div
                className="h-9 flex-1 max-w-sm rounded-lg bg-muted"
                role="status"
                aria-label="Loading merchandisers"
              />
            }
          >
            <AccountPicker
              label="Merchandiser view"
              className="max-w-sm flex-1"
              accounts={accounts.data}
              loading={accounts.isPending}
              retry={accounts.isError ? accounts.refetch : null}
              selected={specific ? owners.split(',') : []}
              mode={owners}
              choices={choices.map((c) => ({ ...c, choose: () => apply(c.value) }))}
              change={(ids) => apply(ids.join(',') || 'all')}
            />
          </Suspense>
          {(manager || merch) && (
            <Button
              size="sm"
              variant="ghost"
              aria-label="Assign customers"
              className="ml-auto px-2 sm:px-3"
              onClick={() => navigate(plannerHref('merch'))}
            >
              <UserRoundPlus aria-hidden /> Assign<span className="hidden min-[430px]:inline">customers</span>
            </Button>
          )}
        </div>
      )}
      {children}
    </Context.Provider>
  );
}

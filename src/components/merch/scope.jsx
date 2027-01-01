import { Suspense, createContext, useContext, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { http } from '@/services/http/client';
import { plannerHref } from '@/planner/navigation';
import { SCAN_STATIONS, stationPath } from '@/constants/production-stages';
import { UserRound, Users, UserRoundMinus } from 'lucide-react';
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
  const picker = show && (
    <Suspense fallback={<div className="h-9 w-full rounded-lg bg-muted" role="status" aria-label="Loading merchandisers" />}>
      <AccountPicker
        label="Merchandiser view"
        className="w-full"
        accounts={accounts.data}
        loading={accounts.isPending}
        retry={accounts.isError ? accounts.refetch : null}
        selected={specific ? owners.split(',') : []}
        mode={owners}
        choices={choices.map((c) => ({ ...c, choose: () => apply(c.value) }))}
        change={(ids) => apply(ids.join(',') || 'all')}
        manage={manager || merch ? () => navigate(plannerHref('merch')) : null}
      />
    </Suspense>
  );
  return <Context.Provider value={{ owners, merch, manager, picker }}>{children}</Context.Provider>;
}
/** The merchandiser of the open page, shown in the header. Nothing where a page is the same for everybody. */
export function OwnerPicker({ className }) {
  const { picker } = useOwners();
  return picker ? <div className={className}>{picker}</div> : null;
}

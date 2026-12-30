import { session } from '@/services/auth/session';
import { startPlannerSession } from '@/services/planner-session';
import { startPlannerPart } from '@/planner/parts';

// The large work pages. On a full page load their code comes at the same time as the sign-in check instead of after it.
const planner = () => import('@/pages/jki-dyeing');
const PAGES = [
  [/^\/(?:planning\/jki-dyeing\/(?!merch|users|classes|search|today|nath|status|stock|stages|jobwork)|jobwork\/?$)/, planner, path => {
    startPlannerSession();
    startPlannerPart(path.split('/')[3]);
  }],
  [/^\/$/, () => import('@/pages/dashboard')],
  [/^\/orders(?:\/pendency)?\/?$/, () => import('@/pages/unified-orders')],
  [/^\/job-cards(?:\/(?:open|partial|closed|review))?\/?$/, () => import('@/pages/job-cards')],
  [/^\/stock\/greige\/?$/, () => import('@/pages/stock/greige')],
];
export const earlyPage = path => PAGES.find(([match]) => match.test(path));

export function startPageEarly(path = window.location.pathname) {
  if (!session.getUsername() || session.getUser()?.mustChangePassword) return;
  const page = earlyPage(path);
  if (!page) return;
  page[1]().catch(() => {}); // the page itself reports a part that cannot be loaded
  page[2]?.(path);
}

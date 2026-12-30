// The separate code of a planner screen. It is asked for when the screen opens, next to the data, not after the data came.
const PARTS = {
  issue:() => import('./issue-plan.jsx'),
  lots:() => import('./lots-view.jsx'),
  machine:() => import('./machine-exceptions.jsx'),
  preplan:() => import('./preplan-page.jsx'),
  calendar:() => import('./plan-calendar.jsx'),
  live:() => import('./live-board.jsx'),
};
export const plannerPart = page => PARTS[page]();
export function startPlannerPart(page) {
  if (Object.hasOwn(PARTS,page)) PARTS[page]().catch(() => {}); // the screen itself reports a part that cannot be loaded
}

import { plannerRequest } from './http/http-errors.js';

// Opening a planner page directly: its session is asked for at once, next to the sign-in check, instead of after it.
// The first planner screen takes the answer; it is used once, and never after another sign-in.
const FRESH = 15_000;
let started = null;
export function startPlannerSession() {
  started = {at:Date.now(),answer:plannerRequest('/api/session',{headers:{'x-jki':'1'}})};
}
export function dropPlannerSession() { started = null; }
export async function takePlannerSession(now = Date.now()) {
  const early = started;
  started = null;
  if (!early || now-early.at > FRESH) return null;
  const answer = await early.answer;
  return answer?.user ? answer : null;
}

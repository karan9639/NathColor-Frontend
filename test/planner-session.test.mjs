import assert from 'node:assert/strict';
import test from 'node:test';
import { dropPlannerSession, startPlannerSession, takePlannerSession } from '../src/services/planner-session.js';

const answerWith = body => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}}); };
  return () => calls;
};

test('the early planner session is used once, and never after another sign-in or a long wait', async () => {
  const calls = answerWith({ok:true,user:{id:'1'}});
  assert.equal(await takePlannerSession(),null,'nothing was started');
  startPlannerSession();
  assert.equal((await takePlannerSession()).user.id,'1');
  assert.equal(await takePlannerSession(),null,'the second screen asks again');
  startPlannerSession();
  dropPlannerSession();
  assert.equal(await takePlannerSession(),null,'signed out or signed in again');
  startPlannerSession();
  assert.equal(await takePlannerSession(Date.now()+60_000),null,'too old');
  assert.equal(calls(),3);
});

test('a refused or failed early session leaves the question to the planner itself', async () => {
  answerWith({ok:false,error:'Sign in'});
  startPlannerSession();
  assert.equal(await takePlannerSession(),null);
});

import { plannerHttp } from './http/client';

export async function readOrderHoldEligibility(ids,signal) {
  const params = new URLSearchParams();
  ids.forEach(id=>params.append('id',id));
  return (await plannerHttp.get('/holds/eligibility',{params,signal})).data.orders;
}

export async function saveOrderHold(ids,action,why='') {
  const {data} = await plannerHttp.post('/holds/'+action,{ids,why},{headers:{'x-jki':'1'},timeout:120_000});
  if (!data.ok) throw new Error(data.error);
  return data;
}

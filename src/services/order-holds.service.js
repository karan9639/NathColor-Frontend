import { plannerHttp } from './http/client';

const list = ids => { const params = new URLSearchParams(); ids.forEach(id=>params.append('id',id)); return params; };
const write = {headers:{'x-jki':'1'},timeout:120_000};
async function post(path,body) {
  const {data} = await plannerHttp.post(path,body,write);
  if (!data.ok) throw new Error(data.error);
  return data;
}

export async function readOrderHoldEligibility(ids,signal) {
  return (await plannerHttp.get('/holds/eligibility',{params:list(ids),signal})).data.orders;
}
// Merchandisers cannot read hold rules. They see what each order is, and planning decides.
export async function readOrderLines(ids,signal) {
  const params = new URLSearchParams([['limit','500'],['all','1'],...ids.map(id=>['oid',id])]);
  const {rows=[]} = (await plannerHttp.get('/plan/lines',{params,signal})).data;
  return rows.map(row=>({id:row.oid || 'SO '+row.order,detail:[row.cust,row.fabric,row.colour].filter(Boolean).join(' · ')}));
}
export const saveOrderHold = (ids,action,{why='',release='',note=''}={}) =>
  post('/holds/'+action,{ids,why,note,...(release?{release}:{})});
export const requestOrderHold = (ids,{why='',note=''}={}) => post('/holdreq',{ids,why,note});

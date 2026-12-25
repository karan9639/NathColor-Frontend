// The server lists the planning exceptions (exception-items.js there). Here is only how the panel names and counts them.
export const CATEGORIES = [['approval','Approvals'],['error','Errors'],['warning','Warnings'],['info','Information']];
export const STATES = {acknowledged:'Acknowledged',dismissed:'Dismissed',resolved:'Resolved'};
export const dayText = day => day > 0 ? new Date((day-25569)*86_400_000).toLocaleDateString('en-GB',{timeZone:'UTC'}) : '';

export function exceptionCounts(items) {
  const counts = Object.fromEntries(CATEGORIES.map(([key])=>[key,0]));
  for (const item of items || []) counts[item.category]++;
  return counts;
}

// History: what people reviewed comes first, then what the ERP or the plan resolved, then what is settled.
export function historyItems({reviewed = [], history = []} = {}) {
  const order = ['acknowledged','dismissed','rejected','resolved','settled'];
  return [...reviewed,...history.map((row,i)=>({...row,id:'resolved-'+i,kind:''}))]
    .map(row=>({...row,group:STATES[row.state] || row.group}))
    .sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state) || (b.at||0)-(a.at||0));
}

// The one planner decision (approve, reject, correct, withdraw) a record allows, if any.
export function decisionOf(row) {
  if (!row.kind || row.kind==='hold' || ['acknowledged','dismissed','resolved'].includes(row.state)) return '';
  if (row.rejected) return 'withdraw';
  if (row.kind==='split' && row.automatic) return 'reject';
  if (row.kind==='reference' && row.scheduled) return 'decide';
  if (row.automatic) return '';
  return row.approved ? 'withdraw' : 'decide';
}

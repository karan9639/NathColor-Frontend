import { allows, limited, mayOpen } from './access.js';
export function canAccess(item,account){
 if(!item)return false;
 const roles=Array.isArray(account?.roles) ? account.roles : [String(account?.role || '').trim().toLowerCase()];
 if(roles.includes('admin'))return true;
 if(item.path==='/tools')return false;
 const duties=[...roles,...(account?.duties || [])];
 // A limited account does exactly what its configurable roles list, whatever departments those permissions belong to.
 if(limited(account)&&item.report)return mayOpen('/imports/'+item.report,account);
 if(limited(account)&&item.permission==='plan.manage')return allows(account,'planner:approve');
 if(item.permission)return !!account?.permissions?.includes(item.permission);
 if(Array.isArray(item.allowedRoles))return item.allowedRoles.some(role => duties.includes(role));
 if(Array.isArray(item.allowedUsers))return false;
 return true;
}

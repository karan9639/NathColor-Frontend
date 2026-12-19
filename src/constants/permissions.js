export function canAccess(item,account){
 if(!item)return false;
 const roles=Array.isArray(account?.roles) ? account.roles : [String(account?.role || '').trim().toLowerCase()];
 if(roles.includes('admin'))return true;
 if(item.permission)return !!account?.permissions?.includes(item.permission);
 if(Array.isArray(item.allowedRoles))return item.allowedRoles.some(role => roles.includes(role));
 if(Array.isArray(item.allowedUsers))return false;
 return true;
}

import { ExpandableDetails } from '@/components/ui/expandable-details';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Input, Field, Select } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { Dialog } from '@/components/ui/dialog';
import { ErrorState, PageHeader, Stat } from '@/components/ui/panel';
import { http, errorMessage } from '@/services/http/client';
import { formatDate, formatCell } from '@/utils/format';
import { plannerHref } from '@/planner/navigation';
import { useReportSearch } from './source-report';
import { WorkspaceLink } from './workspaces';
import { AccessRoles, describeAccess } from '@/components/administration/access-roles';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { ContactStatus } from '@/components/contact-status';
import { contactErrors, normalizeEmail, normalizeMobile } from '@contact-policy';
import { loginIdHelp, normalizeLoginId } from '@login-id';

const blank = {fullname:'',loginId:'',email:'',phone:'',employeeId:'',department:'',roles:[],customRoles:[],permissions:[],status:'active'};
const actionLabels = {'account.created':'Account created','account.updated':'Account updated','account.roles.changed':'Roles changed',
  'account.login-id.changed':'Login ID changed',
  'account.customroles.changed':'Custom roles changed','account.permissions.changed':'Permissions changed','account.customers.changed':'Customer assignments changed',
  'account.activated':'Account activated','account.deactivated':'Account deactivated','account.archived':'Account archived',
  'account.restored':'Account restored','password.reset':'Password reset',
  'password.changed':'Password changed','device.code.created':'Browser setup code created',
  'contact.updated':'Contact details updated','contact.email.requested':'Email verification requested',
  'contact.mobile.requested':'Mobile verification requested','contact.email.verified':'Email verified',
  'contact.mobile.verified':'Mobile verified','contact.preferences.updated':'Communication preferences updated',
  'sessions.revoked':'Sessions revoked','account.migrated':'Legacy access migrated'};

function Activity({account}) {
  const [page,setPage]=useState(1);
  const request=useQuery({queryKey:['accounts','activity',account.id,page],queryFn:async ({signal}) =>
    (await http.get('/user/accounts/'+account.id+'/activity',{params:{page,limit:15},signal})).data.data});
  const data=request.data;
  return <>
    {request.isError && <ErrorState message={errorMessage(request.error)} onRetry={request.refetch}/>}
    {request.isPending && <p role="status">Loading activity…</p>}
    {data && <div className="space-y-4 text-sm">
      <section>
        <h3 className="font-semibold">Account history</h3>
        {!data.events.length && <p className="py-2 text-muted-foreground">No account events recorded.</p>}
        {data.events.map(event=><details key={event._id} className="my-2 rounded-lg border border-border p-2">
          <summary className="cursor-pointer">{actionLabels[event.action] || event.action} · {formatDate(event.at,true)} · {event.actorName || event.actor}</summary>
          <dl className="grid gap-2 py-2">
            {Object.keys(event.after || {}).filter(key=>JSON.stringify(event.before?.[key])!==JSON.stringify(event.after[key])).map(key=>
              <div key={key} className="break-words"><dt className="font-medium capitalize">{key}</dt>
                <dd>{event.before ? formatCell(event.before[key])+' → ' : ''}{formatCell(event.after[key])}</dd></div>)}
            <div><dt className="sr-only">Result</dt><dd className="capitalize text-muted-foreground">{event.result}</dd></div>
          </dl>
        </details>)}
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button>
          <span>Page {page}</span>
          <Button variant="outline" size="sm" disabled={page*data.limit>=data.total} onClick={()=>setPage(page+1)}>Next</Button>
        </div>
      </section>
      {data.legacy.length>0 && <details><summary className="cursor-pointer font-semibold">Earlier access changes</summary>
        {data.legacy.map((event,index)=><p key={index}>{formatDate(event.at,true)} · {event.status} · {event.roles.join(', ')} · {event.by}</p>)}</details>}
      {data.imports.length>0 && <details><summary className="cursor-pointer font-semibold">Recent ERP imports</summary>
        {data.imports.map(event=><p key={event._id}>{formatDate(event.importedAt,true)} · {event.module} · {event.count} rows</p>)}</details>}
      {data.planner?.length>0 && <details><summary className="cursor-pointer font-semibold">Recent planner operations</summary>
        {data.planner.map(event=><p key={event.id}>{formatDate(event.at,true)} · {event.action}</p>)}</details>}
      {data.production.length>0 && <details><summary className="cursor-pointer font-semibold">Recent Job Card stage entries</summary>
        {data.production.map((event,index)=><p key={index}>{formatDate(event.date,true)} · {event.jobCardNo} · {event.stage}</p>)}</details>}
    </div>}
  </>;
}

function DeliveryHistory() {
  const [open,setOpen]=useState(false);
  const [page,setPage]=useState(1);
  const [status,setStatus]=useState('');
  const query=useQuery({queryKey:['communication-history',page,status],enabled:open,queryFn:async({signal})=>
    (await http.get('/user/communications/history',{signal,params:{page,limit:15,status}})).data.data});
  return <details className="rounded-lg border border-border p-3" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">Communication delivery history</summary>
    {open&&<div className="mt-3 space-y-3 text-sm">
      <Select aria-label="Delivery status" className="max-w-52" value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}>
        <option value="">All statuses</option>
        {['queued','sending','sent','failed','skipped'].map(item=><option key={item} value={item}>{item}</option>)}
      </Select>
      {query.isError&&<ErrorState message={errorMessage(query.error)} onRetry={query.refetch}/>}
      {query.isPending&&<p role="status">Loading delivery history…</p>}
      {query.data?.messages.length===0&&<p className="text-muted-foreground">No matching deliveries.</p>}
      {query.data?.messages.map(item=><div key={item._id} className="flex flex-wrap gap-x-2 rounded-lg border border-border p-2">
        <span className="font-medium capitalize">{item.status}</span>
        <span>{item.channel} · {item.template} · {formatDate(item.createdAt,true)}</span>
        {item.lastError&&<span className="text-muted-foreground">{item.lastError}</span>}
      </div>)}
      {query.data?.total>15&&<div className="flex gap-2">
        <Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button>
        <Button variant="outline" disabled={page*15>=query.data.total} onClick={()=>setPage(page+1)}>Next</Button>
      </div>}
    </div>}
  </details>;
}

export default function Administration() {
  const cache = useQueryClient();
  const {draft,setDraft,search,page,setPage} = useReportSearch();
  const [address,setAddress] = useWorkspaceQuery(), tab = address.get('tab')==='roles' ? 'roles' : '';
  const [status,setStatus] = useState('active');
  const [role,setRole] = useState('');
  const [department,setDepartment] = useState('');
  const [sort,setSort] = useState(null);
  const [limit,setLimit] = useState(25);
  const [editing,setEditing] = useState(null);
  const [credentials,setCredentials] = useState(null);

  const [confirmed,setConfirmed] = useState(false);
  const [currentPassword,setCurrentPassword] = useState('');
  const [fieldErrors,setFieldErrors] = useState({});
  const [message,setMessage] = useState('');
  const params={page,limit,status,role,department,search,sort:sort?.key,dir:sort?.dir};
  const query = useQuery({queryKey:['accounts',params],queryFn:async ({signal}) =>
    (await http.get('/user/accounts',{params,signal})).data.data});
  const verification = useMutation({
    mutationFn:({id,channel})=>http.post('/user/accounts/'+id+'/contact-verifications',{channel}),
    onSuccess:({data},variables)=>{
      setMessage(data.message);
      setEditing(current=>current?.form.id===variables.id ? {...current,form:{...current.form,[variables.channel+'Status']:'pending'}} : current);
      void cache.invalidateQueries({queryKey:['accounts']});
      void cache.invalidateQueries({queryKey:['merch-accounts']});
      void cache.invalidateQueries({queryKey:['customer-assignments']});
      void cache.invalidateQueries({queryKey:['communication-history']});
    },
  });
  const update = useMutation({
    gcTime:0,
    mutationFn:({mode,form}) => {
      if (mode==='reset') return http.post('/user/accounts/'+form.id+'/reset-password',{
        currentPassword,identityChecked:confirmed,revision:form.revision,
      });
      if (mode==='logout') return http.post('/user/accounts/'+form.id+'/revoke-sessions');
      const payload={...form}; delete payload.customers;
      return form.id ? http.patch('/user/accounts/'+form.id,payload) : http.post('/user/register',payload);
    },
    onSuccess:({data},variables) => {
      const output=data.data;
      if (output?.temporaryPassword) setCredentials({name:variables.form.fullname,
        loginId:output.loginId ?? output.user?.loginId,password:output.temporaryPassword,expiresAt:output.expiresAt});
      setMessage(data.message);
      setCurrentPassword('');
      setEditing(null);
      update.reset();
      void cache.invalidateQueries({queryKey:['accounts']});
      void cache.invalidateQueries({queryKey:['merch-accounts']});
      void cache.invalidateQueries({queryKey:['customer-assignments']});
    },
    onError:error=>{
      if (error.status===409) void cache.invalidateQueries({queryKey:['accounts']});
    },
  });
  const open = (mode,account) => {
    update.reset();
    verification.reset();
    setConfirmed(false);
    setCurrentPassword('');
    setFieldErrors({});

    setEditing({mode,form:account,previous:account});
  };
  const field = (key,value) => {
    setEditing(current=>({...current,form:{...current.form,[key]:value}}));
    setFieldErrors(current=>({...current,[key]:''}));
  };
  const choose = (key,value,event) => field(key,event.target.checked ? [...editing.form[key],value] : editing.form[key].filter(item=>item!==value));
  const preset = query.data?.presets || {};
  const groups = [...new Set(Object.values(preset).map(entry=>entry[0]))];
  const form=editing?.form;
  const mode=editing?.mode;
  const roleName=id=>preset[id]?.[1] || id;
  const custom=query.data?.customRoles || [];
  const rolesOf=row=>[...row.roles.map(roleName),...(row.customRoles || []).map(id=>custom.find(role=>role.id===id)?.name || 'Removed role')].join(', ') || 'View only';
  const confirmation = mode==='reset' || mode==='logout' ||
    mode==='edit' && (form.roles.includes('admin') && !editing.previous.roles.includes('admin') ||
      editing.previous.status==='active' && form.status!=='active');
  const groupOpen=group=>!!editing?.previous.roles.some(id=>preset[id]?.[0]===group);
  function submitAccount(event) {
    event.preventDefault();
    if (update.isPending) return;
    const errors = {};
    if (mode === 'edit') {
      if (!form.fullname.trim()) errors.fullname = 'Enter a name.';
      if (!normalizeLoginId(form.loginId)) errors.loginId = loginIdHelp;
      if (form.email.trim() && (!form.id||form.email!==editing.previous.email) && !normalizeEmail(form.email)) errors.email = contactErrors.email;
      if (form.phone.trim() && (!form.id||form.phone!==editing.previous.phone) && !normalizeMobile(form.phone)) errors.phone = contactErrors.mobile;
    }
    if (mode === 'reset' && !currentPassword) errors.currentPassword = 'Enter your administrator password.';
    if ((confirmation || mode === 'deactivate') && !confirmed) errors.confirmation = 'Confirm this change.';
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById('account-'+first)?.focus();
      return;
    }
    update.mutate({mode,form:quickStatus ? {...form,status:quickStatus} : form});
  }
  const actions = row => <div className="flex items-center gap-2"><Button size="sm" variant="outline" aria-label={'Edit '+row.fullname} onClick={()=>open('edit',row)}>Edit</Button><Select aria-label={'Actions for '+row.fullname} value="" className="min-w-28"
      onChange={event=>{if(event.target.value) open(event.target.value,row);}}>
      <option value="">More…</option>{row.status==='active'&&<option value="reset">Reset password</option>}
      <option value="logout">Revoke sessions</option><option value="activity">View activity</option>
      {row.status!=='active' && <option value="activate">Reactivate</option>}
      {row.status==='active' && <option value="deactivate">Deactivate</option>}
      {row.status==='inactive' && <option value="archive">Archive</option>}
    </Select></div>;
  const columns = [
    {key:'fullname',label:'Employee',render:row=><><strong>{row.fullname}</strong><div className="text-xs text-muted-foreground">{row.loginId}{row.department && ' · '+row.department}</div></>},
    {key:'email',label:'Contact email',render:row=><div className="break-words">{row.email}<div className="text-xs"><ContactStatus status={row.emailStatus}/></div></div>},
    {key:'roles',label:'Roles',sortable:false,render:rolesOf},
    {key:'status',label:'Status',render:row=><span className="capitalize">{row.status}</span>},
    {key:'lastLoginAt',label:'Last login',render:row=>formatDate(row.lastLoginAt,true)},
    {key:'action',label:'Action',sortable:false,render:actions},
  ];
  const quickStatus = {activate:'active',deactivate:'inactive',archive:'archived'}[mode];
  return <>
    <PageHeader title="Administration" actions={tab!=='roles' && <Button onClick={()=>open('edit',blank)}>Create account</Button>}/>
    <div role="tablist" aria-label="Administration" className="flex gap-1 border-b border-border">{[['','Accounts'],['roles','Custom roles']].map(([key,label])=><button key={key} type="button" role="tab" aria-selected={tab===key}
      className={'-mb-px min-h-11 border-b-2 px-4 text-sm font-medium '+(tab===key?'border-primary text-primary':'border-transparent text-muted-foreground hover:text-foreground')} onClick={()=>setAddress({tab:key||null})}>{label}{key && custom.length>0 && ' ('+custom.length+')'}</button>)}</div>
    {tab==='roles' ? <AccessRoles data={query.data} query={query}/> : <>
    <div className="grid grid-cols-3 gap-2 sm:max-w-lg">
      {['active','inactive','archived'].map(key=><Stat key={key} label={key} value={query.data?.summary[key] || 0}/>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <Input aria-label="Search accounts" placeholder="Search name, Login ID or contact" value={draft} onChange={event=>setDraft(event.target.value)}/>
      <Select aria-label="Account status filter" value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}>
        <option value="all">All accounts</option>{['active','inactive','archived'].map(key=><option key={key} value={key}>{key[0].toUpperCase()+key.slice(1)}</option>)}
      </Select>
      <Select aria-label="Role filter" value={role} onChange={event=>{setRole(event.target.value);setPage(1);}}>
        <option value="">All roles</option>{custom.length>0 && <optgroup label="Custom roles">{custom.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</optgroup>}
        {groups.map(group=><optgroup key={group} label={group}>{Object.keys(preset).filter(key=>preset[key][0]===group).map(key=><option key={key} value={key}>{roleName(key)}</option>)}</optgroup>)}
      </Select>
      <Select aria-label="Department filter" value={department} onChange={event=>{setDepartment(event.target.value);setPage(1);}}>
        <option value="">All departments</option>{query.data?.departments.map(key=><option key={key}>{key}</option>)}
      </Select>
    </div>
    <Select aria-label="Sort accounts" className="md:hidden" value={sort ? sort.key+':'+sort.dir : 'fullname:asc'} onChange={event=>{
      const [key,dir]=event.target.value.split(':');setSort({key,dir});setPage(1);
    }}>
      <option value="fullname:asc">Name A–Z</option><option value="fullname:desc">Name Z–A</option>
      <option value="loginId:asc">Login ID A–Z</option>
      <option value="lastLoginAt:desc">Most recent login</option><option value="department:asc">Department A–Z</option>
    </Select>
    {message && <p role="status" className="text-sm font-medium">{message}</p>}
    <DataTable rows={query.data?.users || []} columns={columns} searchable={false}
      isLoading={query.isPending} error={query.isError ? errorMessage(query.error) : undefined} onRetry={query.refetch}
      mobileRow={row=><div className="grid gap-2 p-3 text-sm">
        <div className="flex min-w-0 justify-between gap-2"><strong className="break-words">{row.fullname}</strong><span className="capitalize text-muted-foreground">{row.status}</span></div>
        <p className="break-words">{row.email} <ContactStatus status={row.emailStatus}/></p>
        <p className="break-words">{row.phone} <ContactStatus status={row.mobileStatus}/></p>
        <p className="text-xs text-muted-foreground">{[row.loginId,row.department,rolesOf(row)].filter(Boolean).join(' · ')}</p>
        {row.lastLoginAt && <p className="text-xs text-muted-foreground">Last login {formatDate(row.lastLoginAt,true)}</p>}
        {actions(row)}
      </div>}
      serverSort={sort} onServerSortChange={next=>{setSort(next);setPage(1);}}
      serverPagination={{pagination:{currentPage:page,totalEntries:query.data?.total || 0,limit},onPageChange:setPage,allowAll:false,onPageSizeChange:size=>{setLimit(size);setPage(1);}}}/>
    <WorkspaceLink to={plannerHref('system')}>Planner data and backup</WorkspaceLink>
    <DeliveryHistory/>
    </>}
    <Dialog title={mode==='activity' ? 'Activity for '+form.fullname : mode==='reset' ? 'Reset password' : mode==='logout' ? 'Revoke sessions' :
      quickStatus ? 'Change account status' : form?.id ? 'Edit '+form.fullname : 'Create account'} open={!!editing}
      className={mode==='edit' ? 'max-w-3xl' : ''} closeDisabled={update.isPending} onOpenChange={isOpen=>{
        if (!isOpen&&!update.isPending) {setCurrentPassword('');setEditing(null);}
      }}>
      {mode==='activity' ? <Activity account={form}/> : form && <form noValidate className="space-y-4" onSubmit={submitAccount}>
        {mode==='edit' && <>
          <div className="grid gap-3 sm:grid-cols-2">
            {[['fullname','Full name','text',true],['loginId','Employee ID / Login ID','text',true],
              ['email','Contact email','email',false],['phone','Mobile number','tel',false],
              ['employeeId','Personnel reference','text',false],['department','Department','text',false]].map(([key,label,type,required])=>
              <Field key={key} label={label} htmlFor={'account-'+key} required={required} error={fieldErrors[key]}
                hint={{loginId:loginIdHelp,email:'Optional. Employees can share this address.',phone:'Optional. India (+91) is the default.'}[key]}>
                <Input id={'account-'+key} value={form[key]} type={type}
                onChange={event=>field(key,event.target.value)}/></Field>)}
            <Field label="Account status" htmlFor="account-status"><Select id="account-status" value={form.status} onChange={event=>field('status',event.target.value)}>
              <option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option>
            </Select></Field>
          </div>
          {form.id&&<div className="space-y-2 rounded-lg border border-border p-3 text-sm">
            {[['email','Email','email'],['mobile','Mobile','phone']].map(([channel,label,key])=>{
              const contactStatus=form[channel+'Status'];
              const canVerify=form.status==='active'&&!form.mustChangePassword&&form[key]&&form[key]===editing.previous[key]&&
                contactStatus!=='verified'&&query.data?.verification[channel];
              return <div key={channel} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium">{label}</span>
                {form[key]!==editing.previous[key]?'Save to update contact details.':<ContactStatus status={contactStatus}/>}
                {canVerify&&<Button type="button" variant="outline" size="sm" disabled={verification.isPending}
                  onClick={()=>verification.mutate({id:form.id,channel})}>{contactStatus==='pending'?'Resend '+label.toLowerCase()+' code':'Verify '+label.toLowerCase()}</Button>}
              </div>;
            })}
            {verification.isError&&<p role="alert" className="text-danger">{errorMessage(verification.error)}</p>}
            {verification.isSuccess&&<p role="status" className="text-muted-foreground">Verification queued for the employee.</p>}
            <p className="text-muted-foreground">Notifications enabled {['email','sms','whatsapp'].filter(channel=>form.communication?.[channel]).join(', ')||'None'}</p>
          </div>}
          {custom.length>0 && <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">Custom roles</legend>
            {custom.map(item=><label key={item.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.customRoles.includes(item.id)} onChange={event=>choose('customRoles',item.id,event)}/>
              <span><strong className="font-medium">{item.name}{!item.active && ' (switched off)'}</strong><span className="block text-xs text-muted-foreground">{item.description || describeAccess(query.data?.catalogue,item.access).map(([name])=>name).join(', ')}</span></span>
            </label>)}
          </fieldset>}
          {groups.map(group=><details className="rounded-lg border border-border px-3" key={group} open={groupOpen(group)}>
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-semibold">{group}<span className="text-xs font-normal text-muted-foreground">{Object.keys(preset).filter(id=>preset[id][0]===group&&form.roles.includes(id)).map(roleName).join(', ')}</span></summary>
            <div className="grid gap-2 pb-3 sm:grid-cols-2">
            {Object.entries(preset).filter(([,entry])=>entry[0]===group).map(([id,entry])=><label key={id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={form.roles.includes(id)} onChange={event=>choose('roles',id,event)}/>
              <span><strong className="font-medium">{entry[1]}</strong><span className="block text-xs text-muted-foreground">{entry[2]}</span></span>
            </label>)}</div>
          </details>)}
          <ExpandableDetails className="rounded-lg border border-border p-3" expand={form.permissions.length>0}>
            <summary className="cursor-pointer font-medium">Additional operational permissions</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {Object.entries(query.data?.permissions || {}).map(([key,label])=><label className="flex items-center gap-2 text-sm" key={key}>
                <input type="checkbox" checked={form.permissions.includes(key)} onChange={event=>choose('permissions',key,event)}/>{label}
              </label>)}
            </div>
          </ExpandableDetails>
          {form.roles.includes('merch') && <p className="text-sm">Save this account first, then use <a className="text-primary underline" href="/planning/jki-dyeing/merch">Customer assignments</a>.</p>}
          <p className="text-sm text-muted-foreground">{form.customRoles.length>0 && form.roles.every(id=>id.startsWith('op_')) ? 'This account opens only what its custom roles and stations list.' : 'This account can view all operational pages and does what the selected roles allow.'} {!form.id && 'A temporary password will be shown once after saving.'}</p>
        </>}
        {quickStatus && <p className="text-sm">Change {form.fullname} to <strong>{quickStatus}</strong>. Existing ERP and production references are preserved.</p>}
        {mode==='reset' && <>
          <p className="text-sm">Reset access for <strong>{form.fullname}</strong> ({form.loginId}{form.department ? ' · '+form.department : ''}). Verify the employee in person or through an independently confirmed company identity check. A shared inbox or mobile number cannot establish their identity.</p>
          <Field label="Your administrator password" htmlFor="account-currentPassword" required error={fieldErrors.currentPassword}>
            <PasswordInput id="account-currentPassword" autoComplete="current-password" value={currentPassword}
              onChange={event=>setCurrentPassword(event.target.value)}/>
          </Field>
        </>}
        {mode==='logout' && <p className="text-sm">Sign {form.fullname} out of every active session.</p>}
        {(confirmation || mode==='deactivate') && <div>
          <label className="flex items-center gap-2 text-sm">
            <input id="account-confirmation" type="checkbox" checked={confirmed} required
              aria-invalid={!!fieldErrors.confirmation} aria-describedby={fieldErrors.confirmation ? 'confirmation-error' : undefined}
              onChange={event=>{setConfirmed(event.target.checked);setFieldErrors(current=>({...current,confirmation:''}));}}/>
            {mode==='reset'?'I verified the employee’s identity and will deliver the temporary password privately.':'Confirm this change for '+form.fullname}
          </label>
          {fieldErrors.confirmation && <p id="confirmation-error" role="alert" className="mt-1 text-sm text-danger">{fieldErrors.confirmation}</p>}
        </div>}
        {update.isError && <ErrorState message={errorMessage(update.error)}/>}
        <Button type="submit" loading={update.isPending}>{mode==='reset' ? 'Reset password' : mode==='logout' ? 'Revoke sessions' : 'Save account'}</Button>
      </form>}
    </Dialog>
    <Dialog title="Temporary password" open={!!credentials} onOpenChange={isOpen=>!isOpen && setCredentials(null)}>
      {credentials && <div className="space-y-3">
        <p className="text-sm">Give this password directly to {credentials.name} ({credentials.loginId}) after verifying their identity. They must change it at first sign-in. It expires {credentials.expiresAt ? formatDate(credentials.expiresAt,true) : 'in 24 hours'}.</p>
        <PasswordInput aria-label="Temporary password" value={credentials.password} readOnly onFocus={event=>event.target.select()} autoComplete="off"/>
        <Button onClick={()=>setCredentials(null)}>Done</Button>
      </div>}
    </Dialog>
  </>;
}

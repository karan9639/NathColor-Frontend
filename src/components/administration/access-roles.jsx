// The configurable roles: what each allows, page by page and station by station. The list of permissions comes from the server.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Copy, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Badge, ErrorState } from '@/components/ui/panel';
import { errorMessage, http } from '@/services/http/client';
import { formatDate } from '@/utils/format';

const EMPTY = { name: '', description: '', access: [], active: true };
const box = 'size-4 pointer-coarse:size-6';

/** What a role allows, in words: "Dispatch: View, Download". */
export function describeAccess(catalogue, access = []) {
  if (!catalogue) return [];
  const pages = catalogue.pages.map(page => [page.label, page.actions.filter(action => access.includes(page.id + ':' + action)).map(action => catalogue.actions[action])]);
  const stations = catalogue.stations.filter(station => access.includes('scan:' + station.id)).map(station => station.label + (access.includes('correct:' + station.id) ? ' (with corrections)' : ''));
  const reports = catalogue.reports.filter(report => access.includes('import:' + report.id)).map(report => report.label);
  return [...pages, ['Scan stations', stations], ['ERP uploads', reports]].filter(([, list]) => list.length);
}

function Check({ checked, onChange, label, disabled }) {
  return <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm pointer-coarse:min-h-11"><input type="checkbox" className={box} checked={checked} disabled={disabled} onChange={onChange}/>{label}</label>;
}

// The whole catalogue as check boxes. Taking a page away takes its actions with it; choosing an action brings its page.
function Matrix({ catalogue, access, change }) {
  const has = key => access.includes(key), without = keys => access.filter(key => !keys.includes(key));
  const page = (id, action, actions) => event => {
    if (event.target.checked) change([...new Set([...access, id + ':view', id + ':' + action])]);
    else change(without(action === 'view' ? actions.map(item => id + ':' + item) : [id + ':' + action]));
  };
  const station = (id, kind) => event => {
    if (event.target.checked) change([...new Set([...access, 'scan:' + id, kind + ':' + id])]);
    else change(without(kind === 'scan' ? ['scan:' + id, 'correct:' + id] : ['correct:' + id]));
  };
  const report = id => event => change(event.target.checked ? [...access, 'import:' + id] : without(['import:' + id]));
  const row = 'grid gap-x-4 px-3 py-1.5 sm:grid-cols-[11rem_1fr] sm:items-center', group = 'divide-y divide-border rounded-lg border border-border';
  return <div className="space-y-4">
    <fieldset><legend className="mb-1.5 text-sm font-semibold">Pages</legend><div className={group}>
      {catalogue.pages.map(({ id, label, actions }) => <div key={id} role="group" aria-label={label} className={row}><span className="text-sm font-medium">{label}</span>
        <span className="flex flex-wrap gap-x-4">{actions.map(action => <Check key={action} label={catalogue.actions[action]} checked={has(id + ':' + action)} onChange={page(id, action, actions)}/>)}</span></div>)}
    </div></fieldset>
    <fieldset><legend className="mb-1.5 text-sm font-semibold">Scan stations</legend><div className={group}>
      {catalogue.stations.map(({ id, label }) => <div key={id} role="group" aria-label={label} className={row}><span className="text-sm font-medium">{label}</span>
        <span className="flex flex-wrap gap-x-4"><Check label="Scan and record" checked={has('scan:' + id)} onChange={station(id, 'scan')}/><Check label="Correct saved entries" checked={has('correct:' + id)} onChange={station(id, 'correct')}/></span></div>)}
    </div></fieldset>
    <fieldset><legend className="mb-1.5 text-sm font-semibold">ERP reports to upload</legend><div className="grid gap-x-4 rounded-lg border border-border px-3 py-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {catalogue.reports.map(({ id, label }) => <Check key={id} label={label} checked={has('import:' + id)} onChange={report(id)}/>)}
    </div></fieldset>
  </div>;
}

function History({ id, catalogue }) {
  const [open, setOpen] = useState(false);
  const events = useQuery({ queryKey: ['access-role-history', id], enabled: open, queryFn: async ({ signal }) => (await http.get('/user/access-roles/' + id + '/history', { signal })).data.data });
  const flat = value => new Set(describeAccess(catalogue, value?.access).flatMap(([name, list]) => list.map(item => name + ': ' + item)));
  return <details className="rounded-lg border border-border px-3 text-sm" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex min-h-10 cursor-pointer items-center font-medium">Change history</summary>
    {events.isPending && open && <p role="status" className="pb-3">Loading…</p>}
    {events.isError && <ErrorState message={errorMessage(events.error)} onRetry={events.refetch}/>}
    <ul className="divide-y divide-border">{events.data?.map(event => {
      const before = flat(event.before), after = flat(event.after), added = [...after].filter(item => !before.has(item)), removed = [...before].filter(item => !after.has(item));
      return <li key={event.id} className="py-2"><p className="font-medium">{{ 'role.created': 'Created', 'role.updated': 'Changed', 'role.removed': 'Removed' }[event.action] || event.action} · {formatDate(event.at, true)}{event.by && ' · ' + event.by}</p>
        {event.before && event.after && event.before.name !== event.after.name && <p>Name: {event.before.name} → {event.after.name}</p>}
        {event.before && event.after && event.before.active !== event.after.active && <p>{event.after.active ? 'Switched on' : 'Switched off'}</p>}
        {added.length > 0 && <p className="text-success">Added: {added.join(', ')}</p>}{event.after && removed.length > 0 && <p className="text-danger">Removed: {removed.join(', ')}</p>}</li>;
    })}</ul>
  </details>;
}

function RoleDialog({ role, catalogue, onClose }) {
  const cache = useQueryClient(), [form, setForm] = useState(role), [error, setError] = useState(''), [removing, setRemoving] = useState(false);
  const done = message => { toast.success(message); void cache.invalidateQueries({ queryKey: ['accounts'] }); onClose(); };
  const save = useMutation({
    mutationFn: () => { const { name, description, access, active, revision } = form, body = { name, description, access, active }; return role.id ? http.patch('/user/access-roles/' + role.id, { ...body, revision }) : http.post('/user/access-roles', body); },
    onSuccess: () => done(role.id ? 'Role saved. It applies from the next click of its people.' : 'Role created.'),
  });
  const remove = useMutation({ mutationFn: () => http.delete('/user/access-roles/' + role.id), onSuccess: () => done('Role removed.') });
  const busy = save.isPending || remove.isPending, failed = save.error || remove.error;
  function submit(event) {
    event.preventDefault();
    const problem = !form.name.trim() ? 'Enter a name for the role.' : !form.access.length ? 'Choose at least one page, station or report.' : '';
    setError(problem);
    if (!problem && !busy) save.mutate();
  }
  return <Dialog open onOpenChange={open => !open && !busy && onClose()} closeDisabled={busy} title={role.id ? 'Edit role' : 'New role'} className="max-w-3xl" dismissOnOutside={false}
    footer={<>{role.id && (removing ? <span className="mr-auto flex items-center gap-2 text-sm">Remove this role?<Button size="sm" variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>Remove</Button><Button size="sm" variant="outline" onClick={() => setRemoving(false)}>Keep</Button></span>
      : <Button variant="ghost" className="mr-auto text-danger" disabled={busy || role.people > 0} title={role.people > 0 ? 'Give its people another role first, or switch it off.' : undefined} onClick={() => setRemoving(true)}>Remove</Button>)}
      <Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" form="access-role" loading={save.isPending}>Save role</Button></>}>
    <form id="access-role" className="space-y-4" onSubmit={submit} noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Role name" required><Input maxLength={60} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="Night shift supervisor"/></Field>
        <Field label="Description"><Input maxLength={200} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}/></Field>
      </div>
      {role.id && <Check label={'Active' + (role.people ? ` · used by ${role.people} ${role.people === 1 ? 'account' : 'accounts'}` : '')} checked={form.active} onChange={event => setForm({ ...form, active: event.target.checked })}/>}
      <Matrix catalogue={catalogue} access={form.access} change={access => { setError(''); setForm(old => ({ ...old, access })); }}/>
      {role.id && <History id={role.id} catalogue={catalogue}/>}
      {(error || failed) && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error || errorMessage(failed)}</p>}
    </form>
  </Dialog>;
}

export function AccessRoles({ data, query }) {
  const [editing, setEditing] = useState(null), roles = data?.customRoles || [], catalogue = data?.catalogue;
  const text = role => describeAccess(catalogue, role.access).map(([name, list]) => name + ': ' + list.join(', '));
  const actions = role => <div className="flex gap-2"><Button size="sm" variant="outline" aria-label={'Edit ' + role.name} onClick={() => setEditing(role)}>Edit</Button>
    <Button size="sm" variant="ghost" aria-label={'Copy ' + role.name} title="Start a new role from this one" onClick={() => setEditing({ ...EMPTY, name: role.name + ' copy', description: role.description, access: role.access })}><Copy aria-hidden="true"/></Button></div>;
  const status = role => role.active ? <Badge tone="success">Active</Badge> : <Badge>Switched off</Badge>;
  return <>
    <DataTable rows={roles} isLoading={query.isPending} error={query.isError ? errorMessage(query.error) : undefined} onRetry={query.refetch} searchable={roles.length > 8}
      emptyTitle="No custom roles" emptyDescription="Create one to combine pages, stations and actions for a person or a team."
      toolbar={<Button size="sm" disabled={!catalogue} onClick={() => setEditing(EMPTY)}><Plus aria-hidden="true"/>New role</Button>}
      columns={[{ key: 'name', label: 'Role', render: role => <><strong>{role.name}</strong>{role.description && <div className="text-xs text-muted-foreground">{role.description}</div>}</> },
        { key: 'access', label: 'Allows', sortable: false, render: role => <ul className="max-w-xl whitespace-normal text-xs">{text(role).map(line => <li key={line}>{line}</li>)}</ul> },
        { key: 'people', label: 'Accounts', align: 'right' }, { key: 'active', label: 'Status', render: status }, { key: 'edit', label: 'Action', sortable: false, render: actions }]}
      mobileRow={role => <div className="grid gap-2 p-3 text-sm"><div className="flex justify-between gap-2"><strong className="min-w-0 break-words">{role.name}</strong>{status(role)}</div>
        <ul className="text-xs text-muted-foreground">{text(role).map(line => <li key={line}>{line}</li>)}</ul><p className="text-xs">{role.people} {role.people === 1 ? 'account' : 'accounts'}</p>{actions(role)}</div>}/>
    {editing && <RoleDialog key={editing.id || 'new'} role={editing} catalogue={catalogue} onClose={() => setEditing(null)}/>}
  </>;
}

import { useEntryState } from '@/hooks/use-entry-state';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Search, UserMinus, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { http, errorMessage } from '@/services/http/client';
import AccountPicker, { accountLabels } from '@/components/merch/account-picker';
import { useAuth } from '@/hooks/useAuth';
import { Input, Select } from '@/components/ui/field';
import { Button } from '@/components/ui/button';
import { PageHeader, ErrorState, LoadingState, Badge, Panel } from '@/components/ui/panel';
import { DataTable } from '@/components/ui/data-table';
import { cn } from '@/utils/format';

export default function CustomerAssignments() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const [aliasId, chooseAlias] = useState(''),
    [reason, explain] = useState('');
  const [selected, setSelected] = useEntryState('assignments:picked', []),
    [users, choose] = useState([]);
  const [query, search] = useState(''),
    [selection, filter] = useState('');
  function select(ids) {
    setSelected(ids);
    chooseAlias('');
    explain('');
  }
  const read = useQuery({
    queryKey: ['customer-assignments'],
    queryFn: async () => (await http.get('/merch/customers')).data.data,
    refetchInterval: 60000,
  });
  const write = useMutation({
    mutationFn: async ({ bulk, ...body }) => (await http.post('/merch/customers', body)).data.data,
    onSuccess: async (result, variables) => {
      toast.success(
        result.changed
          ? result.changed === 1
            ? 'Change saved'
            : result.changed + ' changes saved'
          : 'No changes needed',
      );
      if (variables.bulk || variables.customerId) select([]);
      await cache.invalidateQueries();
      if (variables.action === 'review' && !cache.getQueryData(['customer-assignments'])?.review.length)
        filter((value) => (value === 'review' ? 'all' : value));
    },
  });
  if (read.isError) return <ErrorState message={errorMessage(read.error)} onRetry={read.refetch} />;
  if (!read.data) return <LoadingState label="Loading customers…" />;
  const { customers, accounts, review, manage } = read.data;
  const mode = selection || (manage ? 'all' : 'mine');
  const account = accountLabels(accounts);
  const flags = new Map();
  for (const item of review) {
    const key = item.customer.trim().replace(/\s+/g, ' ').toUpperCase();
    flags.set(key, [flags.get(key), item.merch].filter(Boolean).join(' · '));
  }
  const active = users.filter((id) => account.has(id));
  const targets = manage ? active : [user.id];
  const selectedSet = new Set(selected);
  const term = query.trim().toLowerCase();
  const matches = customers.filter(
    (c) =>
      !term || [c.name, ...c.aliases.map((a) => a.name)].some((name) => name.toLowerCase().includes(term)),
  );
  const filters = [
    { value: 'all', label: 'All', test: () => true },
    ...(!manage || account.has(user.id)
      ? [{ value: 'mine', label: 'My Customers', test: (c) => c.owners.includes(user.id) }]
      : []),
    { value: 'assigned', label: 'Assigned', test: (c) => c.owners.length > 0 },
    { value: 'empty', label: 'Unassigned', test: (c) => !c.owners.length },
    ...(manage
      ? [{ value: 'review', label: 'Needs Verification', test: (c) => flags.has(c.name.toUpperCase()) }]
      : []),
    ...(manage && active.length
      ? [
          {
            value: 'selected',
            label: 'Selected merchandisers',
            test: (c) => c.owners.some((id) => active.includes(id)),
          },
        ]
      : []),
  ];
  const currentFilter = filters.find((f) => f.value === mode) || filters[0];
  const rows = matches.filter(currentFilter.test);
  const current = selected.length === 1 && rows.find((c) => c.id === selected[0]);
  const unlink = current && current.aliases.some((a) => a.id === aliasId);
  const busy = write.isPending;
  const locked = busy || !selected.length || !targets.length || (manage && active.length !== users.length);
  const change = (action, customerIds, userIds, bulk = false) =>
    write.mutate({ action, customerIds, userIds, bulk });
  function show(value) {
    if (value !== mode) select([]);
    filter(value);
  }
  const inResults = rows.filter((c) => selectedSet.has(c.id)).length;
  const allChecked = rows.length > 0 && inResults === rows.length;
  const tooMany = !allChecked && rows.length + selected.length - inResults > 500;
  const toggleAll = () => {
    const resultIds = new Set(rows.map((c) => c.id));
    select(
      allChecked ? selected.filter((id) => !resultIds.has(id)) : [...new Set([...selected, ...resultIds])],
    );
  };
  const checkbox = (c) => (
    <input
      type="checkbox"
      className="size-4 shrink-0 cursor-pointer rounded accent-primary"
      aria-label={'Select ' + c.name}
      checked={selectedSet.has(c.id)}
      disabled={busy || (!selectedSet.has(c.id) && selected.length >= 500)}
      onChange={(e) => select(e.target.checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))}
    />
  );
  const name = (c) => (
    <div className="min-w-0 break-words text-sm font-medium">
      {c.name}
      {!!c.aliases.length && (
        <p className="mt-0.5 text-xs font-normal text-muted-foreground">
          Also known as {c.aliases.map((a) => a.name).join(', ')}
        </p>
      )}
      {flags.has(c.name.toUpperCase()) && (
        <p className="mt-1 text-xs font-normal text-accent">
          Verify legacy assignment · {flags.get(c.name.toUpperCase())}
        </p>
      )}
    </div>
  );
  const badges = (c) =>
    c.owners.length ? (
      <div className="flex flex-wrap gap-1.5">
        {c.owners.map((id) => {
          const owner = account.get(id);
          return (
            <span
              key={id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-muted/70 py-0.5 pr-1 pl-2.5 text-xs font-medium"
            >
              <span className="min-w-0 break-words">{owner}</span>
              {manage ? (
                <button
                  type="button"
                  aria-label={'Remove ' + owner + ' from ' + c.name}
                  title={'Remove ' + owner}
                  className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger"
                  disabled={busy}
                  onClick={() => change('remove', [c.id], [id])}
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              ) : id === user.id ? (
                <span className="pr-1 text-primary">You</span>
              ) : (
                <span />
              )}
            </span>
          );
        })}
      </div>
    ) : (
      <Badge>Unassigned</Badge>
    );
  function actions(c) {
    const mine = c.owners.includes(user.id);
    const remaining = targets.filter((id) => !c.owners.includes(id));
    const addLabel =
      manage && remaining.length
        ? 'Add ' + remaining.map((id) => account.get(id)).join(', ') + ' to ' + c.name
        : 'Already assigned to ' + c.name;

    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        {!manage ? (
          <Button
            variant={mine ? 'outline' : 'secondary'}
            size="sm"
            className="h-8 text-xs"
            disabled={busy}
            onClick={() => change(mine ? 'remove' : 'assign', [c.id], [user.id])}
          >
            {mine ? (
              <>
                <UserMinus aria-hidden />
                Remove me
              </>
            ) : (
              <>
                <UserPlus aria-hidden />
                Assign to me
              </>
            )}
          </Button>
        ) : active.length ? (
          <Button
            size="sm"
            className="h-8 text-xs"
            variant="outline"
            aria-label={addLabel}
            title={addLabel}
            disabled={busy || !remaining.length || active.length !== users.length}
            onClick={() => change('assign', [c.id], remaining)}
          >
            {remaining.length ? (
              <>
                <UserPlus aria-hidden />
                Add ({remaining.length})
              </>
            ) : (
              <>
                <Check aria-hidden />
                Assigned
              </>
            )}
          </Button>
        ) : (
          <AccountPicker
            key={c.id}
            label={'Assign to ' + c.name}
            labels={account}
            accounts={accounts.filter((a) => !c.owners.includes(a.id))}
            disabled={busy || c.owners.length === accounts.length}
            onAdd={(id) => change('assign', [c.id], [id])}
          />
        )}
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Customer assignments"
        actions={
          manage &&
          flags.size > 0 && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg bg-accent-soft py-1 pl-3 pr-1 text-xs font-medium text-accent"
            >
              <AlertCircle className="size-4" aria-hidden />
              {flags.size} {flags.size === 1 ? 'customer needs' : 'customers need'} verification
              <Button
                size="sm"
                className="h-7 bg-surface px-2 text-xs text-accent"
                variant="ghost"
                onClick={() => {
                  show('review');
                  search('');
                }}
              >
                Review
              </Button>
            </div>
          )
        }
      />
      <Panel className="flex flex-col gap-2.5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_14rem]">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Find customer"
              className="h-9 pl-9"
              placeholder="Search customers"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          {manage && (
            <AccountPicker
              label="Choose merchandisers"
              className="min-w-0 flex-[1_1_15rem]"
              accounts={accounts}
              labels={account}
              selected={users}
              disabled={busy}
              change={(ids) => {
                choose(ids);
                if (mode === 'selected') {
                  select([]);
                  if (!ids.length) filter('all');
                }
              }}
            />
          )}
          <div className={cn('flex-wrap items-center gap-2', selected.length ? 'flex' : 'hidden md:flex')}>
            <Button size="sm" disabled={locked} onClick={() => change('assign', selected, targets, true)}>
              <UserPlus aria-hidden />
              {manage ? 'Assign' : 'Assign to me'}
              {!!selected.length && ' (' + selected.length + ')'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={locked}
              onClick={() => change('remove', selected, targets, true)}
            >
              <UserMinus aria-hidden />
              {manage ? 'Unassign' : 'Remove me'}
            </Button>
          </div>
        </div>
        <div role="group" aria-label="Filter customers" className="flex flex-wrap items-center gap-1">
          {filters.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={currentFilter === f}
              onClick={() => show(f.value)}
              className={cn(
                'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium hover:bg-muted',
                currentFilter === f
                  ? 'bg-primary-soft text-primary hover:bg-primary-soft'
                  : 'text-muted-foreground',
              )}
            >
              {f.label}
              <span className="tabular text-[11px] opacity-80">{matches.filter(f.test).length}</span>
            </button>
          ))}
        </div>
        {(!!selected.length || mode === 'review' || tooMany) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
            {!!selected.length && (
              <>
                <span className="font-medium text-foreground">
                  {selected.length} selected
                  {inResults < selected.length && ' · ' + (selected.length - inResults) + ' outside results'}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  disabled={busy}
                  onClick={() => select([])}
                >
                  Clear selection
                </Button>
              </>
            )}
            {tooMany && <span>Narrow your search to select up to 500 customers.</span>}
            {manage && mode === 'review' && (
              <>
                <span>Check the legacy name and assign the correct account before marking reviewed.</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  disabled={busy || !selected.length}
                  onClick={() => change('review', selected, [], true)}
                >
                  Mark reviewed
                </Button>
              </>
            )}
          </div>
        )}
        {write.isError && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage(write.error)}
          </p>
        )}
      </Panel>
      {read.data.verify && current && (
        <details key={current.id} className="rounded-xl border border-border bg-surface p-4 text-sm">
          <summary className="cursor-pointer font-medium">Verify ERP names for {current.name}</summary>
          <p className="mt-2">
            Only link names confirmed to be the same customer. Linked names use this customer’s assignments.
            Detaching restores the separate unassigned ID.
          </p>
          <div className="flex flex-wrap items-end gap-2 pt-3">
            <Select
              aria-label="ERP name"
              className="max-w-full sm:max-w-xs"
              value={aliasId}
              onChange={(e) => {
                chooseAlias(e.target.value);
                explain('');
              }}
            >
              <option value="">Choose an ERP name</option>
              <optgroup label="Verified aliases">
                {current.aliases.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Unassigned customers">
                {customers
                  .filter((c) => c.id !== current.id && c.canLink && !c.aliases.length)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            </Select>
            <Input
              aria-label="Verification evidence"
              placeholder="Source or reason for verification"
              className="sm:max-w-xs"
              maxLength={300}
              value={reason}
              onChange={(e) => explain(e.target.value)}
            />
            <Button
              disabled={!aliasId || !reason.trim() || write.isPending}
              onClick={() =>
                write.mutate({
                  action: unlink ? 'unlinkAlias' : 'linkAlias',
                  customerId: current.id,
                  aliasId,
                  reason,
                })
              }
            >
              {unlink ? 'Detach alias' : 'Verify and link alias'}
            </Button>
          </div>
        </details>
      )}
      {!!rows.length && (
        <div className="flex items-center justify-between -my-1 text-xs text-muted-foreground md:hidden">
          <span>
            {rows.length} {rows.length === 1 ? 'customer' : 'customers'}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-xs"
            disabled={busy || tooMany}
            onClick={toggleAll}
          >
            {allChecked ? 'Deselect results' : 'Select results'}
          </Button>
        </div>
      )}
      <DataTable
        searchable={false}
        rows={rows}
        filterKey={[currentFilter.value, query, mode === 'selected' ? active.join(',') : ''].join('|')}
        columns={[
          {
            key: 'pick',
            label: (
              <input
                type="checkbox"
                className="size-4 cursor-pointer accent-primary"
                aria-label="Select results"
                title={'Select all ' + rows.length + ' matching customers'}
                ref={(node) => {
                  if (node) node.indeterminate = !!inResults && !allChecked;
                }}
                checked={allChecked}
                disabled={busy || tooMany}
                onChange={toggleAll}
              />
            ),
            className: 'w-10',
            sortable: false,
            render: checkbox,
          },
          { key: 'name', label: 'Customer', className: 'whitespace-normal', render: name },
          {
            key: 'owners',
            label: 'Merchandisers',
            className: 'whitespace-normal',
            sortValue: (c) => c.owners.map((id) => account.get(id)).join(', '),
            render: badges,
          },
          {
            key: 'actions',
            label: 'Actions',
            align: 'right',
            className: 'w-36',
            sortable: false,
            render: actions,
          },
        ]}
        mobileRow={(c) => (
          <div className="flex items-start gap-2.5 p-3">
            {checkbox(c)}
            <div className="min-w-0 flex-1 space-y-2">
              {name(c)}
              {badges(c)}
            </div>
            {actions(c)}
          </div>
        )}
        emptyTitle="No matching customers"
        emptyDescription={
          mode === 'mine'
            ? 'Choose All to find a customer and assign yourself.'
            : 'Try a different filter or clear your search.'
        }
      />
    </div>
  );
}

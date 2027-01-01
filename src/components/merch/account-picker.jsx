import { useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { Check, ChevronDown, Search, UserPlus, Users, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { cn } from '@/utils/format';

export function accountLabels(accounts) {
  const counts = new Map();
  for (const { name } of accounts) counts.set(name, (counts.get(name) || 0) + 1);
  return new Map(
    accounts.map(({ id, name, loginId }) => [id, counts.get(name) > 1 ? name + ' · ' + loginId : name]),
  );
}

// Filter choices change the current view. Assignment pickers only accept explicit account IDs.
export default function AccountPicker({
  accounts = [],
  labels = accountLabels(accounts),
  selected = [],
  change,
  choices = [],
  mode,
  label,
  loading,
  retry,
  disabled,
  onAdd,
  manage,
  className,
}) {
  const [open, setOpen] = useState(false);
  const [query, search] = useState('');
  const input = useRef(null);
  const anchor = useRef(null);
  const term = query.trim().toLowerCase();
  const visible = term
    ? accounts.filter((a) => (a.name + ' ' + a.loginId).toLowerCase().includes(term))
    : accounts;
  const choice = choices.find((c) => c.value === mode);
  const caption = choice?.caption || choice?.label || 'Choose merchandisers';
  const remove = (id) => change(selected.filter((value) => value !== id));
  const limit = choices.length ? Infinity : 100;
  function toggle(next) {
    setOpen(next);
    if (!next) search('');
  }
  function pick(id) {
    if (onAdd) {
      toggle(false);
      onAdd(id);
      return;
    }
    if (selected.includes(id)) remove(id);
    else change([...selected, id]);
    input.current?.focus({ preventScroll: true });
    if (term) search('');
  }
  function navigate(event) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = [...event.currentTarget.querySelectorAll('[data-option]:not(:disabled)')];
    const offset = options.indexOf(event.target);
    const next = event.key === 'ArrowDown' ? offset + 1 : offset < 0 ? options.length - 1 : offset - 1;
    event.preventDefault();
    (options[next] || input.current)?.focus();
  }
  const row =
    'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-offset-[-2px]';
  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      {onAdd ? (
        <Popover.Trigger asChild>
          <Button size="sm" variant="outline" className="h-8 text-xs" disabled={disabled} aria-label={label}>
            <UserPlus aria-hidden />
            Assign
          </Button>
        </Popover.Trigger>
      ) : (
        <Popover.Anchor asChild>
          <div
            ref={anchor}
            className={cn(
              'relative flex min-h-9 min-w-0 items-center gap-1.5 rounded-lg border border-field bg-surface px-2 text-sm transition-colors hover:border-primary/40 focus-within:border-primary',
              open && 'border-primary',
              className,
            )}
          >
            <Popover.Trigger
              type="button"
              disabled={disabled}
              aria-label={label}
              aria-description={selected.length ? selected.map((id) => labels.get(id)).join(', ') : caption}
              className={cn(
                selected.length ? 'w-4 shrink-0' : 'min-w-0 flex-1',
                'flex min-h-[34px] cursor-pointer items-center gap-2 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary disabled:cursor-default',
              )}
            >
              <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              {!selected.length && (
                <span className={cn('min-w-0 flex-1 truncate', !mode && 'text-muted-foreground')}>
                  {caption}
                </span>
              )}
              {!!selected.length && <span className="sr-only">{selected.length} selected</span>}
            </Popover.Trigger>
            {!!selected.length && (
              <div
                onClick={(e) => {
                  if (!disabled && !e.target.closest('button')) toggle(!open);
                }}
                className="relative flex max-h-20 min-w-0 flex-1 flex-wrap gap-1 overflow-y-auto py-1 cursor-pointer"
              >
                {selected.map((id) => {
                  const name = labels.get(id) || (loading ? 'Loading…' : 'Unavailable');
                  return (
                    <span
                      key={id}
                      className="inline-flex max-w-full items-center gap-0.5 rounded-md bg-primary-soft pl-2 text-xs font-medium text-primary"
                    >
                      <span className="truncate" title={name}>
                        {name}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label={'Remove ' + name}
                        onClick={() => remove(id)}
                        className="pointer-events-auto grid size-6 shrink-0 cursor-pointer place-items-center rounded-md hover:bg-primary/10"
                      >
                        <X aria-hidden className="size-3.5" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <ChevronDown
              aria-hidden
              className={cn(
                'pointer-events-none size-4 shrink-0 text-muted-foreground',
                open && 'rotate-180',
              )}
            />
          </div>
        </Popover.Anchor>
      )}
      <Popover.Portal>
        <Popover.Content
          align={onAdd ? 'end' : 'start'}
          sideOffset={5}
          collisionPadding={10}
          aria-label={label}
          onInteractOutside={(event) => {
            if (anchor.current?.contains(event.target)) event.preventDefault();
          }}
          onKeyDown={navigate}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            input.current?.focus({ preventScroll: true });
          }}
          className="z-[80] flex max-h-[min(24rem,var(--radix-popover-content-available-height))] w-[max(19rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-20px)] flex-col rounded-xl border border-border bg-surface p-1.5 text-foreground shadow-xl"
        >
          {onAdd && (
            <p className="px-2 py-1 text-xs font-medium text-muted-foreground break-words">{label}</p>
          )}
          <div className="relative m-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Search merchandisers"
              placeholder="Search merchandisers"
              ref={input}
              className="h-9 pl-8"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.nativeEvent.isComposing &&
                  !disabled &&
                  term &&
                  visible.length === 1 &&
                  (selected.length < limit || selected.includes(visible[0].id))
                )
                  pick(visible[0].id);
              }}
            />
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {!term && !!choices.length && (
              <div className="mb-1 border-b border-border py-1">
                {choices.map((c) => (
                  <button
                    key={c.value}
                    data-option
                    type="button"
                    aria-pressed={mode === c.value}
                    className={cn(row, 'font-medium', mode === c.value && 'bg-primary-soft text-primary')}
                    onClick={() => {
                      toggle(false);
                      c.choose();
                    }}
                  >
                    <c.icon aria-hidden className="size-4" />
                    {c.label}
                    {mode === c.value && <Check aria-hidden className="ml-auto size-4" />}
                  </button>
                ))}
              </div>
            )}
            {loading ? (
              <p role="status" className="p-3 text-sm">
                Loading accounts…
              </p>
            ) : retry ? (
              <Button variant="ghost" size="sm" onClick={() => retry()}>
                Retry loading accounts
              </Button>
            ) : !visible.length ? (
              <p role="status" className="p-3 text-sm text-muted-foreground">
                No matching merchandisers
              </p>
            ) : (
              visible.map((a) => {
                const checked = selected.includes(a.id);
                return onAdd ? (
                  <button
                    key={a.id}
                    type="button"
                    data-option
                    className={row}
                    disabled={disabled}
                    onClick={() => pick(a.id)}
                  >
                    {labels.get(a.id)}
                  </button>
                ) : (
                  <label key={a.id} className={cn(row, checked && 'bg-primary-soft/60')}>
                    <input
                      type="checkbox"
                      data-option
                      className="size-4 shrink-0 accent-primary"
                      checked={checked}
                      disabled={disabled || (!checked && selected.length >= limit)}
                      onChange={() => pick(a.id)}
                    />
                    <span className="min-w-0 break-words">{labels.get(a.id)}</span>
                  </label>
                );
              })
            )}
          </div>
          {!onAdd && !!selected.length && (
            <div className="mt-1 flex items-center justify-between border-t border-border px-2 pt-1 text-xs text-muted-foreground">
              <span aria-live="polite">
                {selected.length} selected{selected.length === limit && ' · limit reached'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-primary"
                disabled={disabled}
                onClick={() => {
                  change([]);
                  search('');
                  input.current?.focus();
                }}
              >
                Clear all
              </Button>
            </div>
          )}
          {manage && (
            <button
              type="button"
              className="mt-1 flex min-h-9 items-center gap-2 border-t border-border px-2 pt-1 text-left text-sm text-primary hover:underline"
              onClick={() => {
                toggle(false);
                manage();
              }}
            >
              <UserPlus aria-hidden className="size-4" />
              Assign customers
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

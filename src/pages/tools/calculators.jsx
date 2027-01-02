// The Tools page: find a calculator, fill it in, copy the result. A calculation informs only and is never saved anywhere.
import { useFormulas } from "./use-formulas";
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, RotateCcw, Search, Star } from 'lucide-react';
import { useWorkspaceQuery } from '@/hooks/use-workspace-query';
import { useEntryState } from '@/hooks/use-entry-state';
import { cn } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, PageHeader, Panel } from '@/components/ui/panel';
import { CALCULATORS, CATEGORIES, customCalculators, calculate, findCalculators, resultText, shownFields, startValues } from '@/tools/calculators';
import { UNITS, convert } from '@/tools/units';

const KEY = 'nathcolor:tools', installed = new Map(CALCULATORS.map(calc => [calc.id, calc]));
function readLists() {
  try { const saved = JSON.parse(localStorage.getItem(KEY)) || {}, known = list => Array.isArray(list) ? list.filter(id => installed.has(id) || String(id).startsWith('custom-')) : []; return { favourites: known(saved.favourites), recent: known(saved.recent) }; }
  catch { return { favourites: [], recent: [] }; }
}
function useLists() {
  const [lists, setLists] = useState(readLists);
  const change = update => setLists(old => { const next = { ...old, ...update(old) }; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: until the page is closed */ } return next; });
  return { ...lists, used: id => change(old => ({ recent: [id, ...old.recent.filter(item => item !== id)].slice(0, 5) })),
    star: id => change(old => ({ favourites: old.favourites.includes(id) ? old.favourites.filter(item => item !== id) : [...old.favourites, id] })) };
}

function Entry({ field, item, error, change }) {
  const name = 'calc-' + field.key;
  if (field.options) return field.options.length <= 3 ? <fieldset className="min-w-0 sm:col-span-2"><legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
    <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">{field.options.map(([id, label]) => <label key={id} className={cn('flex min-h-9 flex-1 cursor-pointer items-center justify-center rounded-md px-3 py-1 text-center text-sm focus-within:outline-2 focus-within:outline-primary pointer-coarse:min-h-11', item.value === id ? 'bg-surface font-medium shadow-sm' : 'text-muted-foreground')}>
      <input type="radio" className="sr-only" name={name} checked={item.value === id} onChange={() => change({ ...item, value: id })}/>{label}</label>)}</div></fieldset>
    : <Field label={field.label} htmlFor={name}><Select id={name} value={item.value} onChange={event => change({ ...item, value: event.target.value })}>{field.options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>;
  const units = field.kind && UNITS[field.kind];
  // Another unit keeps the quantity: 60 inch become 152.4 cm.
  const unit = next => change({ unit: next, value: item.value !== '' && Number.isFinite(Number(item.value)) ? String(Number(convert(field.kind, item.unit, next, Number(item.value)).toPrecision(8))) : item.value });
  return <Field label={field.label + (field.optional ? ' (optional)' : '')} htmlFor={name} error={error} hint={field.hint}>
    <div className="flex items-center gap-2"><Input id={name} type="number" step="any" inputMode="decimal" value={item.value} onChange={event => change({ ...item, value: event.target.value })} onFocus={event => event.target.select()}/>
      {units && Object.keys(units).length > 1 ? <Select aria-label={'Unit of ' + field.label} className="w-28 shrink-0" value={item.unit} onChange={event => unit(event.target.value)}>{Object.entries(units).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}</Select>
        : field.suffix && <span className="w-10 shrink-0 text-sm text-muted-foreground">{field.suffix}</span>}</div></Field>;
}

function Calculator({ calc, starred, star, close, used }) {
  const [entry, setEntry] = useEntryState('tool:' + calc.id, () => startValues(calc)), [copied, setCopied] = useState(''), touched = useRef(false);
  const registry=useFormulas();
  const { results, errors, problem, applied } = useMemo(() => registry.data && !registry.error ?
    calculate(calc,entry,registry.data.active) : {errors:{},problem:registry.error?.message || 'Loading formulas…'},[calc,entry,registry.data,registry.error]);
  useEffect(() => { if (!copied) return undefined; const timer = setTimeout(() => setCopied(''), 1800); return () => clearTimeout(timer); }, [copied]);
  const set = key => item => { if (!touched.current) { touched.current = true; used(calc.id); } setEntry(old => ({ ...old, [key]: item })); };
  async function copy(key, text) { try { await navigator.clipboard.writeText(text); setCopied(key); } catch { setCopied('failed'); } }
  const lines = results?.map(item => item.label + ': ' + resultText(item)) || [];
  return <Panel className="flex min-w-0 flex-col">
    <div className="flex items-center gap-1 border-b border-border px-3 py-2">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="All tools" onClick={close}><ArrowLeft aria-hidden="true"/></Button>
      <h2 className="min-w-0 flex-1 truncate text-base font-semibold lg:px-1">{calc.title}</h2>
      <Button variant="ghost" size="icon" aria-pressed={starred} aria-label={starred ? 'Remove from favourites' : 'Add to favourites'} title={starred ? 'Remove from favourites' : 'Add to favourites'} onClick={() => star(calc.id)}><Star aria-hidden="true" className={starred ? 'fill-accent text-accent' : 'text-muted-foreground'}/></Button>
      <Button variant="ghost" size="sm" onClick={() => setEntry(startValues(calc))}><RotateCcw aria-hidden="true"/>Reset</Button>
    </div>
    <div className="grid min-w-0 gap-5 p-4 2xl:grid-cols-2">
      <div className="grid min-w-0 content-start gap-x-4 gap-y-3 sm:grid-cols-2 2xl:grid-cols-1">
        {shownFields(calc, entry).map(field => <Entry key={field.key} field={field} item={entry[field.key] || { value: '' }} error={errors[field.key]} change={set(field.key)}/>)}
      </div>
      <section aria-label="Result" className="min-w-0 self-start rounded-xl bg-primary-soft/60 p-1.5">
        {results ? <><dl aria-live="polite">{results.map((item, n) => <div key={n} className={cn('flex min-h-11 items-center gap-2 px-2.5 py-1', n > 0 && 'border-t border-primary/10')}>
          <dt className="min-w-0 flex-1 text-sm text-muted-foreground">{item.label}</dt>
          <dd className={cn('tabular min-w-0 text-right font-semibold [overflow-wrap:anywhere]', n === 0 ? 'text-xl text-primary' : 'text-sm', item.tone === 'good' && 'text-success', item.tone === 'bad' && 'text-danger')}>{resultText(item)}</dd>
          <button type="button" aria-label={'Copy ' + item.label} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface hover:text-primary" onClick={() => copy(n, resultText(item))}>{copied === n ? <Check className="size-4 text-success" aria-hidden="true"/> : <Copy className="size-4" aria-hidden="true"/>}</button></div>)}</dl>
          <div className="flex items-center justify-between gap-2 border-t border-primary/10 px-2.5 pt-1.5"><span role="status" className="text-xs text-muted-foreground">{copied === 'failed' ? 'The browser did not allow copying.' : copied !== '' ? 'Copied' : ''}</span>
            <Button variant="ghost" size="sm" onClick={() => copy('all', calc.title + '\n' + lines.join('\n'))}><Copy aria-hidden="true"/>Copy all</Button></div></>
          : <p role="status" className="px-3 py-6 text-center text-sm text-muted-foreground">{problem || (Object.keys(errors).length ? 'Correct the marked figures.' : 'Fill in the figures to see the result.')}</p>}
      </section>
      {(calc.formula || calc.note) && <p className="text-xs text-muted-foreground 2xl:col-span-2">{[applied?.length ? applied.map(k=>registry.data.active[k].name+' = '+registry.data.active[k].expression).join(' · ') : calc.formula, calc.note].filter(Boolean).join('. ').replace(/\.\. /g, '. ')}</p>}
    </div>
  </Panel>;
}

export default function ToolsPage() {
  const [params, update] = useWorkspaceQuery(), { favourites, recent, used, star } = useLists(), [term, setTerm] = useState(''), [category, setCategory] = useState('');
  const registry=useFormulas();
  const custom=useMemo(()=>customCalculators(registry.error?{}:registry.data?.active),[registry.data,registry.error]);
  const byId=new Map([...installed,...custom.map(calc=>[calc.id,calc])]);
  const categories=custom.length?[...CATEGORIES,'Custom']:CATEGORIES;
  const open = byId.get(params.get('tool')), shown = open || byId.get(favourites[0] || recent[0]) || CALCULATORS[0], found = [...findCalculators(term),...custom.filter(c=>(c.title+' '+c.note).toLowerCase().includes(term.trim().toLowerCase()))].filter(calc => !category || calc.category === category);
  const pick = id => { update({ tool: id }, { replace: !!open }); used(id); };
  const item = calc => <li key={calc.id} className="flex items-center"><button type="button" aria-current={shown === calc ? 'true' : undefined} onClick={() => pick(calc.id)} className={cn('min-h-9 min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-left text-sm pointer-coarse:min-h-11', shown === calc ? 'bg-primary-soft font-medium text-primary max-lg:bg-transparent max-lg:font-normal max-lg:text-foreground' : 'hover:bg-muted')}>{calc.title}</button>
    <button type="button" aria-pressed={favourites.includes(calc.id)} aria-label={(favourites.includes(calc.id) ? 'Remove from favourites: ' : 'Add to favourites: ') + calc.title} onClick={() => star(calc.id)} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-muted"><Star aria-hidden="true" className={cn('size-4', favourites.includes(calc.id) ? 'fill-accent text-accent' : 'text-border')}/></button></li>;
  const block = (title, list) => list.some(Boolean) && <section key={title}><h2 className="px-2.5 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2><ul>{list.filter(Boolean).map(item)}</ul></section>;
  const browsing = !term.trim() && !category;
  return <>
    <PageHeader title="Tools"/>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <Panel className={cn('min-w-0 p-3', open && 'max-lg:hidden')}>
        <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/>
          <Input type="search" aria-label="Search tools" placeholder="Search tools" className="pl-9" value={term} onChange={event => setTerm(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && found[0]) pick(found[0].id); }}/></div>
        <Select aria-label="Category" className="mt-2" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(name => <option key={name}>{name}</option>)}</Select>
        <div className="lg:max-h-[calc(100dvh-19rem)] lg:overflow-y-auto">
          {browsing && block('Favourites', favourites.map(id => byId.get(id)))}
          {browsing && block('Recently used', recent.filter(id => !favourites.includes(id)).map(id => byId.get(id)))}
          {categories.map(name => block(name, found.filter(calc => calc.category === name)))}
          {!found.length && <EmptyState title="No tool found" description="Try another word."/>}
        </div>
      </Panel>
      <div className={cn('min-w-0', !open && 'max-lg:hidden')}><Calculator key={shown.id} calc={shown} starred={favourites.includes(shown.id)} star={star} used={used} close={() => update({ tool: null })}/></div>
    </div>
  </>;
}

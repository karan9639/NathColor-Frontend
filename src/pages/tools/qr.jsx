import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Printer } from 'lucide-react';
import { toolsService } from '@/services/tools.service';
import { errorMessage, http } from '@/services/http/client';
import { plannerRequest } from '@/services/http/http-errors';
import { useAuth } from '@/hooks/useAuth';
import { useEntryState } from '@/hooks/use-entry-state';
import { allows } from '@/constants/access';
import { formatDate, formatNumber } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { PageHeader, Panel } from '@/components/ui/panel';
import { LABEL_KINDS, LABEL_SIZES, MAX_LABELS, labelDocument, parseLabels } from '@/tools/labels';

const isoOf = day => new Date((day - 25569) * 864e5).toISOString().slice(0, 10);
const line = (number, ...info) => [number, ...info.map(part => String(part ?? '').trim()).filter(Boolean)].join(' | ');

// Fills the list from saved records: the lots of an issued date, or a search of Job Cards or orders.
function FromRecords({ kind, add }) {
  const { user } = useAuth(), [term, setTerm] = useState(''), [day, setDay] = useState('');
  const allowed = kind === 'card' ? allows(user, 'jobcards:view') : kind === 'order' ? allows(user, 'orders:view') : kind === 'lot' && allows(user, 'planner:view', 'production:view');
  const days = useQuery({ queryKey: ['label-days'], enabled: kind === 'lot' && allowed, staleTime: 60000, queryFn: async () => (await plannerRequest('/api/issued')).days || [] });
  const load = useMutation({
    mutationFn: async () => {
      if (kind === 'lot') {
        const answer = await plannerRequest('/api/issued/' + (day || days.data[0].day));
        if (!answer.lots) throw new Error(answer.error || 'The lots could not be loaded.');
        return answer.lots.map(lot => line(lot.ref, [lot.mc, lot.colour].filter(Boolean).join(' · '), lot.fabric, formatNumber(lot.kg, 2) + ' KG'));
      }
      const path = kind === 'card' ? '/workspaces/job-cards' : '/workspaces/orders', { rows } = (await http.get(path, { params: { search: term.trim(), limit: 100 } })).data.data;
      return rows.map(row => kind === 'card' ? line(row.jobCardNo, row.manualLotNo && 'Lot ' + row.manualLotNo, row.itemName, row.color) : line(row.orderId, row.orderNumber && 'Order ' + row.orderNumber, row.customer, [row.fabric, row.colour].filter(Boolean).join(' · ')));
    },
    onSuccess: rows => { if (rows.length) add(rows); else toast.info('Nothing was found.'); },
    onError: error => toast.error(errorMessage(error)),
  });
  if (!allowed) return null;
  const list = [...(days.data || [])].reverse(), ready = kind === 'lot' ? list.length > 0 : term.trim().length > 1;
  return <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); if (ready) load.mutate(); }}>
    <Field className="flex-1" label={kind === 'lot' ? 'Add the lots of an issued date' : kind === 'card' ? 'Add Job Cards' : 'Add orders'}>
      {kind === 'lot' ? <Select value={day || list[0]?.day || ''} disabled={!list.length} onChange={event => setDay(event.target.value)}>{list.map(item => <option key={item.day} value={item.day}>{formatDate(isoOf(item.day))} · {item.lots} lots</option>)}</Select>
        : <Input type="search" value={term} onChange={event => setTerm(event.target.value)} placeholder={kind === 'card' ? 'Number, lot, customer or colour' : 'Order, customer or colour'}/>}
    </Field>
    <Button type="submit" variant="outline" disabled={!ready} loading={load.isPending}><Plus aria-hidden="true"/>Add</Button>
  </form>;
}

export default function QrPage() {
  const [kind, setKind] = useEntryState('labels:kind', 'card'), [text, setText] = useEntryState('labels:text', ''), [sizeId, setSize] = useEntryState('labels:size', '70x40');
  const frame = useRef(null), [codes, setCodes] = useState({}), [error, setError] = useState('');
  const labels = useMemo(() => parseLabels(text, kind, window.location.origin), [text, kind]);
  const good = labels.filter(label => !label.problem).slice(0, MAX_LABELS), problems = labels.filter(label => label.problem), wanted = JSON.stringify(good.map(label => label.code));
  // The codes come from the server once the typing stops. A code that is already here is not asked for again.
  useEffect(() => {
    const missing = JSON.parse(wanted).filter(code => !codes[code]);
    if (!missing.length) return undefined;
    let open = true;
    const timer = setTimeout(async () => {
      try { const list = await toolsService.qrCodes(missing); if (open) { setError(''); setCodes(old => ({ ...old, ...Object.fromEntries(missing.map((code, n) => [code, list[n]])) })); } }
      catch (problem) { if (open) setError(errorMessage(problem)); }
    }, 350);
    return () => { open = false; clearTimeout(timer); };
  }, [wanted, codes]);
  const ready = good.length > 0 && good.every(label => codes[label.code]);
  const page = useMemo(() => ready ? labelDocument(good, good.map(label => codes[label.code]), sizeId) : '', [ready, wanted, text, sizeId]);
  const add = rows => setText(old => [...new Set([...old.split('\n').filter(item => item.trim()), ...rows])].join('\n'));
  const count = good.length + (good.length === 1 ? ' label' : ' labels');
  return <>
    <PageHeader title="QR labels" actions={<Button disabled={!ready} onClick={() => { frame.current?.contentWindow.focus(); frame.current?.contentWindow.print(); }}><Printer aria-hidden="true"/>Print {good.length > 0 && count}</Button>}/>
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <Panel className="flex flex-col gap-4 p-4">
        <div className="grid gap-3 min-[400px]:grid-cols-2">
          <Field label="Label for"><Select value={kind} onChange={event => setKind(event.target.value)}>{LABEL_KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
          <Field label="Label size"><Select value={sizeId} onChange={event => setSize(event.target.value)}>{Object.entries(LABEL_SIZES).map(([id, size]) => <option key={id} value={id}>{size.label}</option>)}</Select></Field>
        </div>
        <FromRecords key={kind} kind={kind} add={add}/>
        <Field label="Labels, one per line" hint="Text after | is printed under the number.">
          <Textarea className="min-h-44 font-mono text-sm" spellCheck={false} value={text} onChange={event => setText(event.target.value)} placeholder={{ card: '150451 | Lot 4409/5 (3) | Navy', lot: '1812-J-1-B2 | J-1 · Navy', order: '188268 | Adidas', text: 'Rack A-12' }[kind]}/></Field>
        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground"><span role="status">{count}{labels.length - problems.length > MAX_LABELS && `. Print the other ${labels.length - problems.length - MAX_LABELS} afterwards.`}</span>
          <Button variant="ghost" size="sm" disabled={!text} onClick={() => setText('')}>Clear</Button></div>
        {problems.length > 0 && <div role="alert" className="rounded-lg bg-accent-soft p-3 text-sm"><p className="font-medium">{problems.length} {problems.length === 1 ? 'line is' : 'lines are'} left out</p><ul className="max-h-32 overflow-y-auto">{problems.slice(0, 20).map(item => <li key={item.number}>{item.number}: {item.problem}</li>)}</ul></div>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </Panel>
      <Panel className="flex min-h-80 min-w-0 flex-col overflow-hidden">
        {page ? <iframe ref={frame} title="Print preview" srcDoc={page} className="h-[60dvh] w-full flex-1 bg-muted lg:h-auto lg:min-h-[65dvh]"/>
          : <p className="m-auto p-6 text-center text-sm text-muted-foreground">{good.length ? 'Preparing the labels…' : 'The print preview appears here.'}</p>}
      </Panel>
    </div>
  </>;
}

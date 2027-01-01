import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronDown, History, QrCode, ScanLine } from 'lucide-react';
import { stationPath } from '@/constants/production-stages';
import { qrIdentities, readBehind } from '@/utils/job-card-qr';
import { LotLink } from '@/planner/lot-detail';
import { Button } from '../ui/button';
import { Input } from '../ui/field';

function Station({ stage, stations, disabled }) {
  const navigate = useNavigate();
  if (!stations.includes(stage) || stations.length < 2) return <>
    <h1 className="min-w-0 flex-1 text-lg font-semibold leading-tight">{stage.title}</h1>
    {!stations.includes(stage) && stations.length > 0 &&
      <Link className="py-3 text-sm text-primary" to={stationPath(stations[0])}>My stations</Link>}
  </>;
  return <label className="relative flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 font-semibold leading-tight focus-within:ring-2 focus-within:ring-primary">
    <span aria-hidden="true">{stage.title}</span>
    <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-primary"/>
    <select className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Station"
      value={stage.slug} disabled={disabled} onChange={e=>navigate(stationPath(stations.find(s=>s.slug===e.target.value)),{replace:true})}>
      {stations.map(s=><option key={s.slug} value={s.slug}>{s.title}</option>)}
    </select>
  </label>;
}

export function ScanHistory({ recent, operator, reopen, disabled }) {
  const lots = new Set(recent.filter(item=>item.ref).map(item=>item.day+'|'+item.ref));
  const cards = new Set(recent.filter(item=>!item.ref).map(item=>item.no));
  return <details className="group border-t border-border text-sm">
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2">
      <History className="size-4 text-muted-foreground" aria-hidden="true"/>
      <span className="grow">Saved this session</span>
      <strong className="text-primary">{lots.size} {lots.size===1?'lot':'lots'}{cards.size>0 && ' · '+cards.size+(cards.size===1?' card':' cards')}</strong>
      <ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true"/>
    </summary>
    {!recent.length ? <p className="pb-2 text-muted-foreground">No entries yet.</p> :
      <ul className="max-h-64 divide-y divide-border overflow-y-auto">
        {recent.map((r,i)=><li key={i} className="flex min-h-12 items-center justify-between gap-2 py-1">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            {r.ref && !operator ? <LotLink day={r.day} lotRef={r.ref} className="inline-flex min-h-11 items-center font-medium text-primary"/> :
              <button type="button" className="min-h-11 text-left font-medium text-primary" disabled={disabled}
                onClick={()=>reopen(r)}>{r.ref || r.no}</button>}
            <span className="ml-2 text-xs text-muted-foreground">{[r.station, r.ref && r.no!==r.ref && r.no].filter(Boolean).join(' · ')}</span>
          </div>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{r.at}</span>
        </li>)}
      </ul>}
  </details>;
}

// Camera, keyboard and USB readers feed the same lookup and production forms.
export function LotScanner({ stage, stations, actions, inputRef, value, onChange, find, scan,
  busy, searching, cameraOpen, feedback, found }) {
  const timer = useRef(), burst = useRef({time:0,count:0,before:''});
  useEffect(()=>{
    const input=inputRef.current;
    if (!window.matchMedia('(pointer: coarse)').matches && !cameraOpen && !found) input?.focus({preventScroll:true});
    // A hardware reader can start typing before a phone user touches the field.
    function start(event) {
      if (cameraOpen || busy || found || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
          event.key?.length!==1 || event.key===' ' || document.querySelector('[role=dialog]') ||
          event.target.closest?.('input,select,textarea,[contenteditable=true]')) return;
      if (document.activeElement !== input) input?.focus();
    }
    window.addEventListener('keydown', start);
    return ()=>{window.removeEventListener('keydown',start);clearTimeout(timer.current);};
  },[stage,inputRef,cameraOpen,busy,found]);

  function search(raw) {
    clearTimeout(timer.current);
    const number=raw.trim(), ids=qrIdentities(number);
    burst.current={time:0,count:0,before:''};
    if (number) find(ids[0] || number,undefined,ids.length ? ids : undefined);
  }
  // A reader types behind whatever the field still holds: its own number is what came after that text.
  function typed(raw) {
    return burst.current.count>=4 ? readBehind(raw,burst.current.before) : raw;
  }
  function edit(event) {
    const raw=event.target.value, now=event.timeStamp;
    clearTimeout(timer.current);
    onChange(raw);
    // Readers without an Enter suffix send a rapid sequence of keystrokes.
    const count=now-burst.current.time<55 ? burst.current.count+1 : 1;
    burst.current={time:now,count,before:count===1 ? value : burst.current.before};
    const number=typed(raw);
    if (count>=4 && !event.nativeEvent.isComposing && qrIdentities(number).length) timer.current=setTimeout(()=>{onChange(number);search(number);},240);
  }
  return <>
    <div className="sticky top-0 z-10 flex min-w-0 flex-wrap items-center gap-2 bg-background py-1">
      <Station stage={stage} stations={stations} disabled={busy || searching}/>
      {actions}
    </div>
    <form className="flex min-w-0 flex-col gap-2.5 sm:flex-row" onSubmit={e=>{e.preventDefault();if(!searching&&!busy){const number=typed(value);onChange(number);search(number);}}}>
      <Button size="lg" className="h-14 w-full rounded-xl text-lg sm:h-12 sm:w-44 [&_svg]:size-6" disabled={busy||searching}
        onClick={()=>{clearTimeout(timer.current);scan();}}><QrCode aria-hidden="true"/>Scan QR</Button>
      <div className="flex min-w-0 flex-1 items-center rounded-lg border border-border bg-surface focus-within:ring-2 focus-within:ring-primary">
        <ScanLine className="ml-3 size-5 shrink-0 text-muted-foreground" aria-hidden="true"/>
        <Input id="jobcard" ref={inputRef} autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search"
          aria-label="Job Card, Manual Lot No. or lot" placeholder="Job card or lot no." readOnly={busy}
          value={value} onChange={edit} className="h-11 flex-1 border-0 px-2 text-base focus:outline-none"/>
        <Button type="submit" variant="secondary" className="h-11 rounded-l-none px-4" disabled={!value.trim()||busy||searching} loading={searching}>Find</Button>
      </div>
    </form>
    {searching ? <p role="status" className="text-sm text-muted-foreground">Looking up {value}…</p> :
      feedback ? <p role={feedback.error?'alert':'status'} className={'break-words text-sm font-medium '+(feedback.error?'text-danger':'text-success')}>{feedback.text}</p> :
      !found && <p className="text-xs text-muted-foreground">Enter a job card, manual lot number or lot reference. USB scanners work here too.</p>}
  </>;
}

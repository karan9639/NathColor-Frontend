import { http } from './http/client.js';

// Live updates for the signed-in shell and its embedded planner. A browser allows only six connections per server on
// HTTP/1, so all tabs of one account share a single stream: the tab holding the lock keeps it open and passes every event
// on. Without that support (an old browser, plain http on a network address) a tab keeps its own stream while it is visible.
const SILENT=55_000, CHECK=15_000, HIDDEN_CLOSE=30_000, RETRY=2_000, LONGEST_RETRY=60_000;
const states=new Set(), events=new Set(), waiting=new Map();
let status='connecting', account;
let source, started=0, watchdog, sessionCheck, closeLater, openLater, failures=0;
let channel, release, waitForLock, leading=false, joined=false;
// connected: this tab was live before, so a new connection may have missed changes. heard: last sign of life.
let connected=false, live=false, heard=0;

export const liveStatus=()=>status;
export const watchLive=listener=>{states.add(listener);return ()=>states.delete(listener);};
export const watchChanges=listener=>{events.add(listener);return ()=>events.delete(listener);};
/** One save is announced by several events: the listener hears them once, when they have settled. */
export function watchSettled(listener, concerns=()=>true) {
  let timer;
  const stop=watchChanges(change=>{if(concerns(change)){clearTimeout(timer);timer=setTimeout(listener,350);}});
  return ()=>{clearTimeout(timer);stop();};
}
/** Every open list loads again, as after a lost connection. */
export const refreshNow=()=>{for (const listener of events) listener({what:'reconnected'});};
const shares=()=>typeof BroadcastChannel!=='undefined' && !!globalThis.navigator?.locks;
const hidden=()=>globalThis.document?.visibilityState==='hidden';
const post=message=>{if(leading)channel?.postMessage(message);};

// A hidden tab reloads once when it is looked at again, instead of with every change.
function deliver(change) {
  if (hidden()) waiting.set(change.what,change);
  else for (const listener of events) listener(change);
}
function setStatus(value) {
  if (status===value) return;
  status=value;
  clearTimeout(sessionCheck);
  // A stream cannot report the HTTP status. Let the standard client confirm the account once if it stays away.
  if (value==='reconnecting') {
    const signedIn=account;
    sessionCheck=setTimeout(()=>{
      if (account && account===signedIn && status==='reconnecting') void http.get('/user/me',{timeout:5000}).catch(()=>{});
    },2000);
  }
  for (const notify of states) notify();
}
function show(value) {
  setStatus(value);
  post({type:'status',status:value});
}
function nowLive() {
  heard=Date.now();
  if (!live && connected) deliver({what:'reconnected'});
  live=connected=true;
  failures=0;
  setStatus('live');
}

// ---- the stream itself, in the one tab that owns it
function closeStream() {
  clearTimeout(openLater);
  source?.close();
  source=undefined;
}
function openStream() {
  clearTimeout(openLater);
  if (source || !account || !joined || (shares() && !leading)) return;
  if (!navigator.onLine) {show('offline');return;}
  if (typeof EventSource==='undefined') {show('offline');return;}
  show(connected?'reconnecting':'connecting');
  const stream=new EventSource('/api/events');
  source=stream;
  started=heard=Date.now();
  live=false;
  const alive=()=>{
    if (source!==stream) return false;
    nowLive();
    return true;
  };
  stream.addEventListener('hello',()=>{
    // The other tabs may have missed changes too.
    if (source===stream) post({type:'change',change:{what:'reconnected'}});
    if (alive()) post({type:'status',status:'live'});
  });
  // The server is there, its database is not: the stream stays open, but what is shown is no longer being updated.
  stream.addEventListener('away',()=>{
    if (source!==stream) return;
    heard=Date.now();
    live=false;
    show('reconnecting');
  });
  stream.addEventListener('ping',()=>{if(alive())post({type:'status',status:'live'});});
  stream.addEventListener('change',event=>{
    if (!alive()) return;
    let change;
    try {change=JSON.parse(event.data);} catch {change={what:'changed'};}
    deliver(change);
    post({type:'change',change});
  });
  stream.onerror=()=>{
    if (source!==stream) return;
    live=false;
    show(navigator.onLine?'reconnecting':'offline');
    // The browser would repeat a broken stream every three seconds for as long as the server is away, and give up after an
    // error answer. Here the pause grows, and differs between people so that they do not all come back in the same second.
    closeStream();
    const pause=Math.min(LONGEST_RETRY,RETRY*2**failures++);
    openLater=setTimeout(openStream,pause*(0.75+Math.random()/2));
  };
}

// ---- sharing between tabs
const lockName=()=>'nathcolor-live:'+account;
function lead(steal=false) {
  const mine=new AbortController(), forAccount=account;
  waitForLock?.abort();
  waitForLock=mine;
  const own=()=>{
    if (!joined || account!==forAccount || waitForLock!==mine) return;
    leading=true;
    openStream();
    return new Promise(resolve=>{release=resolve;});
  };
  navigator.locks.request(lockName(),steal?{steal:true}:{signal:mine.signal},own).catch(()=>{
    // Another tab took over because this one was asleep.
    if (waitForLock!==mine || !joined) return;
    leading=false;
    closeStream();
    lead();
  });
}
function receive({data}) {
  if (!joined) return;
  if (data.type==='who') {if(leading)post({type:'status',status});return;}
  if (leading) return;
  if (data.type==='change') {
    // The reload this tab does for its own first contact covers the shared one.
    if (data.change.what==='reconnected') {if(connected){live=true;deliver(data.change);}}
    else deliver(data.change);
    nowLive();
  } else if (data.status==='live') nowLive();
  else {
    heard=Date.now();
    live=false;
    setStatus(data.status);
  }
}
function join() {
  if (joined || !account) return;
  joined=true;
  live=false;
  heard=Date.now();
  if (shares()) {
    channel=new BroadcastChannel(lockName());
    channel.onmessage=receive;
    lead();
    channel.postMessage({type:'who'});
  } else if (!hidden()) openStream();
  watchdog=setInterval(()=>{
    const owner=!shares() || leading, silent=Date.now()-Math.max(heard,started);
    if (status!=='live') post({type:'status',status});
    if (silent<(owner?SILENT:SILENT*2)) return;
    if (owner) {
      if (source) {closeStream();openStream();}
    } else if (!hidden() && navigator.onLine) {
      // The leading tab was put to sleep by the browser: the tab in use takes over.
      heard=Date.now();
      lead(true);
    }
  },CHECK);
}
function leave() {
  joined=leading=live=false;
  clearInterval(watchdog);
  clearTimeout(sessionCheck);
  clearTimeout(closeLater);
  closeStream();
  waitForLock?.abort();
  waitForLock=undefined;
  release?.();
  release=undefined;
  channel?.close();
  channel=undefined;
}
export function startLive(id) {
  account=id;
  connected=false;
  const offline=()=>{closeStream();live=false;show('offline');};
  const online=()=>{
    if (shares() && !leading) channel?.postMessage({type:'who'});
    else {failures=0;openStream();}
  };
  const visible=()=>{
    clearTimeout(closeLater);
    if (hidden()) {
      if (!shares()) closeLater=setTimeout(closeStream,HIDDEN_CLOSE);
      return;
    }
    const changes=[...waiting.values()];
    waiting.clear();
    for (const change of changes) deliver(change);
    if (!shares()) openStream();
  };
  const listeners=[[globalThis,'offline',offline],[globalThis,'online',online],[globalThis,'pagehide',leave],
    [globalThis,'pageshow',join],[globalThis.document,'visibilitychange',visible]];
  for (const [target,name,run] of listeners) target?.addEventListener(name,run);
  join();
  return ()=>{
    account=null;
    leave();
    waiting.clear();
    for (const [target,name,run] of listeners) target?.removeEventListener(name,run);
    setStatus('connecting');
  };
}

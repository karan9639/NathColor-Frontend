import { http } from './http/client.js';

// One authenticated stream for the signed-in shell and its embedded planner.
const states=new Set(), events=new Set();
let source, status='connecting', connected=false;
let account, lastPing=0, watchdog, sessionCheck, paused=false;
const setStatus=value=>{
  if (status===value) return;
  status=value;
  for (const notify of states) notify();
};
const notify=change=>{for(const listener of events) listener(change);};
export const liveStatus=()=>status;
export const watchLive=listener=>{states.add(listener);return ()=>states.delete(listener);};
export const watchChanges=listener=>{events.add(listener);return ()=>events.delete(listener);};
function close() {
  source?.close();
  source=undefined;
  clearInterval(watchdog);
  clearTimeout(sessionCheck);
}
function connect() {
  if (source || !account || paused) return;
  if (!navigator.onLine) {setStatus('offline');return;}
  setStatus(connected?'reconnecting':'connecting');
  if (typeof EventSource==='undefined') {setStatus('offline');return;}
  const stream=new EventSource('/api/events');
  source=stream;
  const alive=()=>{if(source===stream){clearTimeout(sessionCheck);lastPing=Date.now();setStatus('live');}};
  stream.addEventListener('hello',()=>{
    if(source!==stream)return;
    alive();
    if(connected) notify({what:'reconnected'});
    connected=true;
  });
  stream.addEventListener('ping',alive);
  stream.addEventListener('change',event=>{
    if(source!==stream)return;
    alive();
    try {notify(JSON.parse(event.data));} catch {notify({what:'changed'});}
  });
  stream.onerror=()=>{
    if(source!==stream)return;
    setStatus(navigator.onLine?'reconnecting':'offline');
    clearTimeout(sessionCheck);
    const signedIn=account;
    // EventSource cannot report the HTTP status. Let the standard client confirm
    // the account once if the stream has not recovered on its own.
    if(navigator.onLine)sessionCheck=setTimeout(()=>{
      if(source===stream&&account===signedIn&&status!=='live')void http.get('/user/me',{timeout:5000}).catch(()=>{});
    },2000);
  };
  const started=Date.now();
  lastPing=0;
  watchdog=setInterval(()=>{
    if(source!==stream || Date.now()-(lastPing||started)<55_000) return;
    close();
    connect();
  },15_000);
}
export function startLive(id) {
  account=id;
  connected=false;
  paused=false;
  const offline=()=>{close();setStatus('offline');};
  const hide=()=>{paused=true;close();};
  const show=()=>{paused=false;connect();};
  addEventListener('offline',offline);
  addEventListener('online',connect);
  addEventListener('pagehide',hide);
  addEventListener('pageshow',show);
  connect();
  return ()=>{
    account=null;
    close();
    removeEventListener('offline',offline);
    removeEventListener('online',connect);
    removeEventListener('pagehide',hide);
    removeEventListener('pageshow',show);
    setStatus('connecting');
  };
}

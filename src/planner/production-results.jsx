import { useEffect, useState } from 'react';
import { plannerRequest } from '../services/http/http-errors.js';
import { productionService } from '../services/production.service.js';
import { watchChanges } from '../services/live-connection.js';
import { formatDate } from '../utils/format.js';
import './production-results.css';

const serialDate = day => day ? formatDate(new Date((day-25569)*86400000).toISOString().slice(0,10)) : '—';
const lotKey = lot => [lot.day,lot.ref].join('|');

// The parent keeps its date and the original input mounted. Only the expanded
// row loads an editor, using the issued day of the match for reads and writes.
export function ProductionResults({query,scope,mc='',brand='',status='',renderLot,onSelect,refreshKey}) {
  const term=query.trim();
  const [cursor,setCursor]=useState({});
  const [response,setResponse]=useState(null);
  const [expanded,expand]=useState(null);
  const [version,reload]=useState(0);
  const filter=new URLSearchParams({scope,q:term,mc,brand,status}).toString();
  const page=cursor.filter===filter ? cursor.page : 1;
  const request=filter+'&page='+page;
  const data=response?.key===request ? response.result : null;
  useEffect(()=>{
    expand(null);
  },[request]);
  useEffect(()=>{
    if (!term) return;
    return watchChanges(()=>reload(n=>n+1));
  },[!!term]);
  useEffect(()=>{
    if (!term) return;
    let active=true;
    const timer=setTimeout(async()=>{
      try {
        const result=scope==='floor' ? await productionService.findLots(term,page)
          : await plannerRequest('/api/production/search?'+request);
        if (active) setResponse({key:request,result});
      } catch (err) {
        if (active) setResponse({key:request,result:{error:err.message}});
      }
    },250);
    return ()=>{active=false;clearTimeout(timer);};
  },[request,term,scope,page,version,refreshKey]);
  if (!term) return null;
  if (!data || !data.ok || !data.total)
    return <p className="production-feedback" role="status">{!data?'Searching all dates…':data.error||'No matching production records.'}</p>;
  return <section className="production-results" aria-label="Production matches">
    <div className="production-paging">
      <span role="status">{data.total} across all dates</span>
      {data.pages>1 && <>
        <button type="button" disabled={data.page===1} onClick={()=>setCursor({filter,page:data.page-1})}>Previous</button>
        <span>{data.page} / {data.pages}</span>
        <button type="button" disabled={data.page===data.pages} onClick={()=>setCursor({filter,page:data.page+1})}>Next</button>
      </>}
    </div>
    {data.rows.map(lot=>{
      const key=lotKey(lot);
      const open=expanded===key;
      const marker={greige:lot.greige,lab:lot.lab,closing:lot.closing,finishing:lot.finishedOn&&serialDate(lot.finishedOn)}[scope];
      return <article key={key}>
        <button className="production-match" type="button" aria-expanded={open}
          onClick={()=>{expand(open?null:key);if(!open && scope!=='quality')onSelect?.(lot);}}>
          <span><b>{formatDate(lot.date)}</b><br/>{lot.ref}{lot.kg!=null && <small>{lot.kg} kg planned</small>}</span>
          <span>{[lot.mc,lot.batch&&'B'+lot.batch,lot.manual.join(', ')].filter(Boolean).join(' · ')}<br/>
            {[lot.orders.join(', '),lot.jobCards.length?'JC '+lot.jobCards.join(', '):''].filter(Boolean).join(' · ')}</span>
          <span>{lot.cust}<br/>{[lot.fabric,lot.colour].filter(Boolean).join(' · ')}</span>
          <span>{lot.stage}{marker?' · '+marker:''}
            {lot.carriedTo && <small>Carried to {serialDate(lot.carriedTo)}</small>}
            {lot.actualKg!=null && <small>{lot.actualKg} kg dyed</small>}
          </span>
        </button>
        {open && <div className="production-detail">
          <p>{[!!lot.slipDays?.length && 'Chemical slip '+lot.slipDays.map(serialDate).join(', '),lot.erpClosedOn&&'ERP card closed '+serialDate(lot.erpClosedOn),lot.greige&&'Lot making '+lot.greige,lot.lab&&'Lab '+lot.lab,
            lot.closing,lot.dyedOn&&'Dyed '+serialDate(lot.dyedOn),lot.finishedOn&&'Finished '+serialDate(lot.finishedOn)].filter(Boolean).join(' · ')}</p>
          {scope==='quality' && lot.orders.map(oid=><button key={oid} type="button" className="btn outline" onClick={()=>onSelect(oid)}>
            Open order {oid} {lot.quality?.[oid]}</button>)}
          {renderLot?.(lot,()=>reload(n=>n+1))}
        </div>}
      </article>;
    })}
  </section>;
}

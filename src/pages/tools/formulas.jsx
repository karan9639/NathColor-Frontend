import {LotLink} from "@/planner/lot-detail";
import {useState,useRef} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Button} from '@/components/ui/button';
import {Input,Select} from '@/components/ui/field';
import {formulas,useFormulas} from './use-formulas';

const blank={name:'',category:'Custom',description:'',expression:'weight',inputs:{weight:'KG'},sample:{weight:1},output:'KG',precision:2,rounding:'none',modules:['Tools'],policy:'tool'};
const date=at=>at?new Date(at).toLocaleString():'Installed default';
const number=value=>value===''?null:Number(value);
function editor(key,spec,revision){
  return {key,spec,revision,variables:Object.entries(spec.inputs).map(([name,unit])=>({name,unit,value:spec.sample[name]}))};
}

export default function FormulaPage(){
  const query=useFormulas(),client=useQueryClient(),data=query.data;
  const [draft,setDraft]=useState(),[search,setSearch]=useState(''),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[result,setResult]=useState(null);
  const [history,setHistory]=useState({date:'',ref:''});
  const lock=useRef(false);
  if(query.error||!data) return <p role="status">{query.error?.message||'Loading formulas…'}</p>;
  const current=draft||editor('metreWeight',data.records.metreWeight.versions.at(-1),data.revision);
  const {key,spec,variables,revision}=current;
  const record=Object.hasOwn(data.records,key)?data.records[key]:null;
  const protectedRule=spec.policy==="protected";
  const fixed=spec.version && !spec.custom;
  const stale=revision!==data.revision;
  const choose=(id,version=data.records[id]?.versions.at(-1)||blank)=>{
    setHistory({date:'',ref:''});setDraft(editor(id,version,data.revision));setNotice('');setResult(null);
  };
  const update=patch=>{setDraft({...current,...patch,dirty:true});setResult(null);setNotice('');};
  const change=patch=>update({spec:{...spec,...patch}});
  const variable=(i,patch)=>update({variables:variables.map((row,j)=>i===j?{...row,...patch}:row)});
  async function send(action){
    if(lock.current) return;
    lock.current=true;setBusy(action);setNotice('');setResult(null);
    try{
      if(!spec.version && record) throw Error('Choose an unused identifier.');
      const inputs=Object.fromEntries(variables.map(v=>[v.name,v.unit]));
      if(Object.keys(inputs).length!==variables.length) throw Error('Use distinct variable names.');
      const sample=Object.fromEntries(variables.map(v=>[v.name,number(String(v.value??''))]));
      const response=await formulas({key,action,revision,history,previewPlan:action==='activate'?result?.impact?.planId??null:undefined,version:spec.version,spec:{...spec,inputs,sample}});
      if(response.records){
        client.setQueryData(['admin-formulas'],response);
        const saved=response.records[key];
        setDraft(editor(key,['save','restore'].includes(action)?saved.versions.at(-1):saved.versions[spec.version-1],response.revision));
        setNotice(({save:'Draft saved. Preview before activation.',restore:'Previous version copied to a new draft.',activate:'Activated. Eligible drafts refreshed.',deactivate:'Deactivated. Built-in calculations use their installed defaults.'})[action]);
        if(['activate','deactivate'].includes(action)) client.invalidateQueries();
      } else setResult(response);
    }catch(error){setNotice(error.message);query.refetch();}
    finally{lock.current=false;setBusy('');}
  }
  const units=data.units.map(u=><option key={u}>{u}</option>);
  const entries=Object.entries(data.records).filter(([id,r])=>[id,r.versions.at(-1).name,r.versions.at(-1).category,...r.versions.at(-1).modules].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-4 p-3 sm:p-5">
    <h1 className="text-xl font-semibold">Formula management</h1>
    <fieldset disabled={!!busy} className="grid min-w-0 gap-4 lg:grid-cols-[16rem_1fr]">
      <aside className="space-y-2">
        <Button onClick={()=>choose('',blank)}>New formula</Button>
        <Input type="search" aria-label="Search formulas" placeholder="Search name or module" value={search} onChange={e=>setSearch(e.target.value)}/>
        <div className="max-h-48 overflow-auto lg:max-h-[70vh]">{entries.map(([id,r])=>
          <button key={id} aria-pressed={id===key} className={'block w-full rounded-lg p-2 text-left '+(id===key?'bg-primary-soft text-primary':'')} onClick={()=>choose(id)}>
            {r.versions.at(-1).name}<small className="block">{r.active?'Active v'+r.active:'Inactive'} · {r.versions.at(-1).category}</small>
          </button>)}</div>
      </aside>
      <section className="min-w-0 space-y-4 rounded-xl border border-border bg-surface p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{spec.version?(protectedRule?'Protected v':'Edit v')+spec.version+' · '+(record?.active===spec.version?'Active':'Inactive'):'New Tools calculator'}</strong>
          <span>{spec.by} {spec.by&&date(spec.at)}</span>
        </div>
        <p>Used in {spec.modules.join(', ')}. {spec.policy==='physical'?'Physical conversions must preserve the standard scale.':''}</p>
        {data.dependencies?.[key]&&<details className="space-y-2">
          <summary className="cursor-pointer">Linked workflows and APIs</summary>
          <div className="flex flex-wrap gap-3">{data.dependencies[key].calculators.map(id=>
            <a key={id} className="text-primary underline" href={'/tools?tool='+encodeURIComponent(id)}>{id}</a>)}</div>
          {data.dependencies[key].endpoints.map(path=><code key={path} className="block break-all">{path}</code>)}
        </details>}
        {!spec.version&&<label>Identifier<Input value={key} onChange={e=>update({key:e.target.value})}/></label>}
        <div className="grid gap-3 sm:grid-cols-2">
          {[['name','Formula name'],['category','Category'],['description','Purpose'],['expression','Expression']].map(([k,label])=>
            <label key={k}>{label}<Input disabled={protectedRule} value={spec[k]} onChange={e=>change({[k]:e.target.value})}/></label>)}
        </div>
        <p>Use variable names, parentheses and + - * / with decimal numbers. Enter percentages as whole percentages.</p>
        {variables.map((v,i)=><div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-4">
          <label>Variable<Input disabled={!!fixed} value={v.name} onChange={e=>variable(i,{name:e.target.value})}/></label>
          <label>Unit<Select disabled={!!fixed} value={v.unit} onChange={e=>variable(i,{unit:e.target.value})}>{units}</Select></label>
          <label>Test input<Input type="number" step="any" value={v.value??''} onChange={e=>variable(i,{value:e.target.value})}/></label>
          {!fixed&&<Button variant="ghost" onClick={()=>update({variables:variables.filter((_,j)=>i!==j)})}>Remove</Button>}
        </div>)}
        {!fixed&&variables.length<12&&<Button variant="outline" onClick={()=>update({variables:[...variables,{name:'',unit:'KG',value:1}]})}>Add variable</Button>}
        <div className="grid gap-3 sm:grid-cols-4">
          <label>Output unit<Select disabled={!!fixed} value={spec.output} onChange={e=>change({output:e.target.value})}>{units}</Select></label>
          <label>Rounding<Select value={spec.rounding} disabled={spec.policy!=='tool'} onChange={e=>change({rounding:e.target.value})}>{['none','nearest','up','down'].map(k=><option key={k}>{k}</option>)}</Select></label>
          <label>Decimals<Input type="number" min="0" max="10" disabled={spec.rounding==='none'} value={spec.precision??''} onChange={e=>change({precision:number(e.target.value)})}/></label>
          <label>Expected result<Input type="number" step="any" value={spec.expected??''} onChange={e=>change({expected:number(e.target.value)})}/></label>
        </div>
        {spec.modules.some(m=>m!=='Tools')&&<details>
          <summary className="cursor-pointer">Review an issued lot</summary>
          <p>Preview compares the test inputs above using the recorded and proposed formulas. Saved quantities stay unchanged.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Issue date<Input type="date" value={history.date} onChange={e=>{setHistory({...history,date:e.target.value});setResult(null);}}/></label>
            <label>Lot reference<Input value={history.ref} onChange={e=>{setHistory({...history,ref:e.target.value});setResult(null);}}/></label>
          </div>
        </details>}
        {record?.active===spec.version && !!spec.version && !spec.custom && !protectedRule && <p>Deactivating this formula returns the linked calculations to the installed version.</p>}
        {stale&&<Button onClick={()=>choose(key)}>Reload changed registry</Button>}
        <fieldset disabled={stale} className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={()=>send('test')}>Test Formula</Button>
          <Button variant="outline" onClick={()=>send('preview')}>Preview Impact</Button>
          <Button disabled={protectedRule||!current.dirty} onClick={()=>send('save')}>Save draft</Button>
          {!protectedRule&&!current.dirty&&record&&<>
            {record.active===spec.version?<Button variant="outline" onClick={()=>send('deactivate')}>Deactivate</Button>:
            <Button disabled={!result?.impact||!result.matches} onClick={()=>send('activate')}>Activate v{spec.version}</Button>}
            {spec.version<record.versions.length&&<Button variant="outline" onClick={()=>send('restore')}>Restore as draft</Button>}
          </>}
        </fieldset>
        <div role="status" className="space-y-2">
          {busy?'Processing…':notice}
          {result&&<p>Calculated <b>{result.calculated} {spec.output}</b> · {result.matches?'Matches expected result':'Check the expected result'}</p>}
          {result?.impact?.history&&<Review lot={result.impact.history}/>}
          {result?.impact&&<p>Current result {result.impact.current??'unavailable'} · {result.impact.before?
            'Draft changes from '+result.impact.before.lots+' lots / '+result.impact.before.kg+' KG to '+result.impact.after.lots+' lots / '+result.impact.after.kg+' KG.':'No eligible draft affected.'} {result.impact.protectedDays} issued days protected.</p>}
        </div>
        {record&&<details><summary className="cursor-pointer">Version history · {record.versions.length}</summary>
          {record.versions.slice().reverse().map(v=><button className="block w-full border-b border-border py-2 text-left [overflow-wrap:anywhere]" key={v.version} onClick={()=>choose(key,v)}>
            v{v.version} {record.active===v.version?'· Active ':''}· {v.by} · {date(v.at)} · {v.expression}
          </button>)}
          {data.events.filter(e=>e.key===key).reverse().map(e=><p key={e.revision}>{date(e.at)} · {e.by} · {e.action} · {e.previous||'inactive'} → {e.active||'inactive'}</p>)}
        </details>}
      </section>
    </fieldset>
  </div>;
}

function Review({lot}){
  return <div className="rounded-lg bg-primary-soft p-3">
    <p>{lot.ref} · Planned {lot.planned} KG · Actual {lot.actual??'—'} KG · {lot.status||'Not recorded'}</p>
    <p>{lot.version?'Issued v'+lot.version+' on test inputs = '+lot.comparison:'No formula version recorded for this historical lot.'}</p>
    <LotLink day={lot.day} lotRef={lot.ref}>Open lot for review or authorized correction</LotLink>
  </div>;
}

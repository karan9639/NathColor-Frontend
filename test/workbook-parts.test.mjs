import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {orderedParts,uploadParts,downloadParts} from '../src/planner/workbook-parts.js';

test('split downloads preserve selection and sequence and never offer a partial archive',async()=>{
  const paths=[];
  async function request(url){
    const q=new URL(url).searchParams;
    assert.equal(q.get('status'),'pending,made');
    paths.push(q.get('part'));
    if(!q.has('part'))return Response.json({manifest:true,parts:2,snapshot:'rev'});
    assert.equal(q.get('snapshot'),'rev');
    return new Response('file'+q.get('part'),{headers:{'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}});
  }
  const url='http://localhost/api/work-file/lotmaking.xlsx?status=pending,made';
  const result=await downloadParts(url,'lotmaking',()=>{},request);
  assert.deepEqual(paths,[null,'1','2']);
  assert.equal(Object.keys(unzipSync(new Uint8Array(await result.blob.arrayBuffer()))).length,2);
  await assert.rejects(downloadParts(url,'lotmaking',()=>{},u=>u.includes('part=2')?Response.json({error:'changed'},{status:422}):request(u)),/changed/);
});
test('preflight refuses mixed, missing, repeated and wrong department parts',()=>{
  const part=(batch,kind='lotmaking')=>({batch,kind});
  const order=items=>orderedParts(items,'lotmaking');
  const snapshot='a'.repeat(64),a=part(snapshot+'.1.2'),b=part(snapshot+'.2.2');
  assert.deepEqual(order([b,a]),[a,b]);
  for(const files of [[a],[a,a],[a,part('other.2.2')],[a,part(snapshot+'.2.2','closing')]])assert.throws(()=>order(files));
});
test('an interrupted write stops the batch and retains acknowledged results without automatic retry',async()=>{
  const sent=[];
  const result=await uploadParts(['a','b','c'].map(name=>({name})),async file=>{
    sent.push(file.name);
    if(file.name==='b')throw Error('network lost');
    return {ok:true,updated:3,details:[{lot:'A'}]};
  },()=>{});
  assert.deepEqual(sent,['a','b']);
  assert.equal(result.updated,3);assert.equal(result.ok,false);
  assert.match(result.error,/network lost/);
  assert.match(result.details[0].lot,/a · A/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {loadPart} from '../src/utils/lazy-page.js';

const gone=()=>{throw new TypeError('Failed to fetch dynamically imported module: /assets/machine-exceptions-1.js');};
test('a page part that is missing for a moment is loaded again without a reload',async()=>{
  let calls=0;
  const part=await loadPart(async()=>++calls===1?gone():{default:'part'},{pause:0,reload:()=>assert.fail('no reload')});
  assert.deepEqual([part.default,calls],['part',2]);
});
test('a part of an older version reloads the page once; a second failure is reported',async()=>{
  let reloads=0;
  const pending=loadPart(async()=>gone(),{pause:0,reload:()=>++reloads===1});
  assert.equal(await Promise.race([pending,new Promise(done=>setTimeout(done,20,'waiting'))]),'waiting');
  await assert.rejects(loadPart(async()=>gone(),{pause:0,reload:()=>++reloads===1}),/dynamically imported/);
  await assert.rejects(loadPart(async()=>{throw new Error('a real defect');},{pause:0,reload:()=>assert.fail('no reload')}),/real defect/);
});

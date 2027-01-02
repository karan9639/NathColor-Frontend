import assert from 'node:assert/strict';
import test from 'node:test';
import { closingDraft, lotNumber } from '../src/planner/lot-defaults.js';

test('known numbers win over missing-value labels in every form', () => {
  for (const source of ['checkedLot','unverifiedLot','manualLot','openLots']) {
    assert.equal(lotNumber({entry:{lots:'N/A'}, [source]:'4758/7'}),'4758/7');
  }
  assert.equal(lotNumber({manualLot:'4758/7 (unverified)'}),'4758/7');
  assert.equal(lotNumber({manualLot:'N/A'}),'');
});

test('single lot defaults to DONE without making a plan or report an actual', () => {
  const lot={kg:29,reportedKg:35,manualLot:'4758/7',day:45000};
  assert.deepEqual(closingDraft(lot),{lots:'4758/7',status:'done',kg:'',dyedOn:'',releaseOn:'',remarks:''});
  for (const patch of [{greige:'SHORT'},{lab:'NOTOK'},{byLine:true}])
    assert.equal(closingDraft({...lot,...patch}).status,'');
  assert.equal(closingDraft(lot,true).status,'');
});

test('saved corrections outrank MES and ERP across daily, all dates and scan responses', () => {
  const evidence={batchEnd:'2024-01-02T14:00',erpLot:{closedKg:30,closedOn:45292}};
  const saved=[
    {entry:{kg_done:25,dyed_on:45294},closingKey:'part'},
    {entry:{kg:25,on:'2024-01-03',key:'part'}},
    {kgDone:25,dyedOn:45294,state:'part'},
    {quantity:{dyed:25},dates:{dyed:'2024-01-03'},closing:{state:'part'}},
  ];
  for (const patch of saved) {
    const draft=closingDraft({...evidence,...patch});
    assert.deepEqual([draft.status,draft.kg,draft.dyedOn],['part',25,'2024-01-03']);
  }
  assert.equal(closingDraft(evidence).dyedOn,'2024-01-02');
  assert.equal(closingDraft(evidence).kg,30);
  assert.equal(closingDraft({batchEnd:'2099-01-01T12:00'}).dyedOn,'');
  assert.equal(closingDraft({closingKey:'hold',entry:{status:'Not done'}}).status,'hold');
});

test('station corrections reuse verified machine and time, new passes respect available machines',async()=>{
  const {stationDraft}=await import('../src/planner/lot-defaults.js');
  const stage={act:'jet',fields:[{name:'time',type:'datetime'},{name:'jetno'}]};
  const lot={machines:[{name:'J-1',planned:true,free:false},{name:'J-2',planned:true,free:true}]};
  assert.deepEqual(stationDraft(stage,lot,{machine:'J-9',at:'2026-12-12T10:20:00'},'now'),{jetno:'J-9',time:'2026-12-12T10:20'});
  assert.deepEqual(stationDraft(stage,lot,null,'now'),{jetno:'J-2',time:'now'});
  assert.equal(stationDraft(stage,{machines:lot.machines.slice(0,1)},null,'now').jetno,'');
});

test('legacy status and reason pairs initialize like the server even without a mapped key',()=>{
  for(const [reason,key] of [['Hold','hold'],['Greige not ready','greige'],['Lab dip not OK','labdip'],['Shade not OK - re-dye','shade'],['Machine breakdown','other']])
    assert.equal(closingDraft({entry:{status:'Not done',reason}}).status,key);
  assert.equal(closingDraft({status:'Partly done'}).status,'part');
});

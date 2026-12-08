import test from 'node:test';
import assert from 'node:assert/strict';
import { batchProgress } from '../production-progress.js';

const order={reference:'PRO-X',status:'Ready',planningStatus:'Confirmed',authorized:true,automaticMaterials:true,receiptAcknowledged:false,materials:[{name:'Flour',unit:'kg',required:10,available:10,issued:0}]};
const active={...order,status:'In progress',startedAt:'2026-12-08T01:00:00Z',receiptAcknowledged:true,materials:[{...order.materials[0],issued:10}]};
const draft={reference:'RES-X',revision:1,actual:100,accepted:90,defective:10,defectReason:'Misshapen',savedAt:'2026-12-08T02:00:00Z',materials:[{ingredientKey:'Flour|kg',consumed:5,waste:1,wasteReason:'Spillage'}]};

test('timeline advances only from recorded events and never invents baking stages or timestamps',()=>{
  assert.equal(batchProgress(order).action.type,'start');
  const held=batchProgress({...order,status:'On hold',materials:[{...order.materials[0],available:9}]});
  assert.equal(held.steps[0].state,'blocked');assert.equal(held.action.type,'shortage');
  const started=batchProgress(active);
  assert.equal(started.stage,'Production in progress');assert.equal(started.action.label,'Record results');
  assert.equal(started.steps[1].at,active.startedAt);assert.equal(started.steps[2].state,'current');
  const saved=batchProgress(active,draft);
  assert.equal(saved.action.section,'transfer');assert.equal(saved.steps[2].at,draft.savedAt);
  assert.equal(saved.steps[3].state,'current');assert.equal(saved.submitted,false);
  const before=structuredClone(draft);batchProgress(active,draft);assert.deepEqual(draft,before);
  const cancelled=batchProgress({...active,cancellationRequest:{status:'Pending'}},draft);
  assert.equal(cancelled.action.type,'none');assert.equal(cancelled.stage,'Awaiting cancellation review');
  const historical=batchProgress({...active,status:'Completed',startedAt:undefined},{...draft,revision:undefined,finalized:true});
  assert.equal(historical.steps[3].state,'historical');assert.equal(historical.steps[5].at,undefined);
});

test('partial submissions and receipts never advance the batch to completed',()=>{
  const record=structuredClone(draft);
  record.inventoryReport={submittedAt:'2026-12-08T03:00:00Z'};
  assert.equal(batchProgress(active,record).stage,'Submission incomplete');
  record.transfer={quantity:90,status:'Awaiting Inventory',submittedAt:'2026-12-08T03:01:00Z'};
  assert.equal(batchProgress(active,record).submitted,false,'Unused return still needs submission');
  record.materialReturn={submittedAt:'2026-12-08T03:02:00Z'};
  let progress=batchProgress(active,record);
  assert.equal(progress.submitted,true);assert.equal(progress.steps[3].at,record.materialReturn.submittedAt);
  assert.equal(progress.stage,'Awaiting Inventory');assert.equal(progress.steps[4].state,'current');
  record.inventoryReport.receivedAt='2026-12-08T04:00:00Z';
  record.transfer.status='Received';record.transfer.receipt={reference:'IGR-X',quantity:89,receivedAt:'2026-12-08T04:01:00Z'};
  record.materialReturn.receivedAt='2026-12-08T04:02:00Z';
  assert.equal(batchProgress(active,record).confirmed,false);
  record.transfer.receipt.quantity=90;
  progress=batchProgress(active,record);assert.equal(progress.action.type,'finalize');
  assert.equal(progress.steps[5].state,'current');assert.equal(progress.steps[4].at,record.materialReturn.receivedAt);
  record.finalized=true;record.finalizedAt='2026-12-08T05:00:00Z';
  progress=batchProgress({...active,status:'Completed'},record);
  assert.equal(progress.steps[5].state,'done');assert.equal(progress.steps[5].at,record.finalizedAt);
});

test('zero accepted output does not require a fabricated finished-goods transfer',()=>{
  const record={...draft,accepted:0,defective:100,materials:[{ingredientKey:'Flour|kg',consumed:10,waste:0,wasteReason:''}],inventoryReport:{submittedAt:'2026-12-08T03:00:00Z',receivedAt:'2026-12-08T04:00:00Z'}};
  const progress=batchProgress(active,record);
  assert.equal(progress.goodsNeeded,false);assert.equal(progress.returnsNeeded,false);
  assert.equal(progress.action.type,'finalize');
});

test('step titles follow state, so the current step reads as the next action and never as done',()=>{
  const ready=batchProgress(order);
  assert.equal(ready.stage,'Ready to start');
  assert.deepEqual(ready.steps.map(step=>step.title),['Checks passed','Start batch','Results','Submission','Inventory confirmation','Completion']);
  const held=batchProgress({...order,status:'On hold',materials:[{...order.materials[0],available:9}]});
  assert.equal(held.steps[0].title,'Checks blocked');
  const saved=batchProgress({...active,startedBy:'Alex Reyes'},{...draft,savedBy:'Alex Reyes'});
  assert.equal(saved.steps[1].title,'Started');assert.equal(saved.steps[1].by,'Alex Reyes');
  assert.equal(saved.steps[2].by,'Alex Reyes');assert.equal(saved.steps[3].title,'Submit to Inventory');
  assert.equal(saved.steps[3].by,undefined,'Pending steps never claim an actor');
});

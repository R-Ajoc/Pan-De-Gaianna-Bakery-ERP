import test from 'node:test';
import assert from 'node:assert/strict';

test('one batch submission saves report, goods and returns atomically, retries safely and waits for Inventory',async()=>{
  const saved=new Map();let outboxWrites=0;
  const persist=(key,value)=>{if(key==='pan-de-gaianna.operations.handoffs.v2')outboxWrites++;saved.set(key,value);};
  globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:persist};
  try {
    const store=await import('../production-results-store.js');
    const {readHandoffs,handoffStorageKey}=await import('../handoff-store.js');
    const {receiveHandoff}=await import('../mock-receiver.js');
    const order=store.getProductionResultSnapshot().orders.find(item=>item.reference==='PRO-002');
    const draft={actual:500,accepted:490,defective:10,defectReason:'Misshapen',materials:order.materials.map((line,index)=>({ingredientKey:`${line.name}|${line.unit}`,consumed:line.issued-(index===0?0.3:0),waste:index===0?0.1:0,wasteReason:index===0?'Spillage':''}))};
    store.saveProductionResult(order.reference,draft);
    assert.ok(store.getProductionResultSnapshot().records[order.reference].savedAt);
    globalThis.localStorage.setItem=(key,value)=>{if(key===handoffStorageKey)throw new Error('Outbox full');persist(key,value);};
    assert.throws(()=>store.submitBatchResults(order.reference),/Outbox full/);
    assert.equal(readHandoffs().length,0);
    assert.equal(store.getProductionResultSnapshot().records[order.reference].inventoryReport,undefined);
    globalThis.localStorage.setItem=persist;
    store.submitBatchResults(order.reference);store.submitBatchResults(order.reference);
    const requests=readHandoffs();assert.equal(requests.length,3);assert.equal(outboxWrites,1);
    assert.equal(new Set(requests.map(item=>item.submittedAt)).size,1);
    assert.deepEqual(requests.map(item=>item.kind),['production-report','finished-goods','unused-return']);
    let progress=store.getProductionResultSnapshot().orders.find(item=>item.reference===order.reference).progress;
    assert.equal(progress.stage,'Awaiting Inventory');assert.equal(progress.confirmed,false);
    assert.throws(()=>store.finalizeProductionResult(order.reference),/acknowledge/);
    for(const request of requests)receiveHandoff(request.reference,'acknowledge');
    progress=store.getProductionResultSnapshot().orders.find(item=>item.reference===order.reference).progress;
    assert.equal(progress.action.type,'finalize');
    store.finalizeProductionResult(order.reference);
    store.finalizeProductionResult(order.reference);
    assert.equal(readHandoffs().filter(item=>item.destination==='Finance').length,0);
    const record=store.getProductionResultSnapshot().records[order.reference];
    assert.ok(record.finalizedAt);assert(Date.parse(record.finalizedAt)>=Date.parse(record.savedAt));
    assert.equal(store.getProductionResultSnapshot().orders.find(item=>item.reference===order.reference).progress.steps[5].state,'done');
  } finally {delete globalThis.localStorage;}
});

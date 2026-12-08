import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningSeed } from '../planning-seed.js';
import { derivePlanning } from '../planning-model.js';
import { buildProductionOrders } from '../production-orders-model.js';
import { createResultSeed } from '../production-result-seed.js';
import { resultStatus, resultEditBlocker, validateResult, finalizeBlocker, listProductionResults, resultTotals, resultMaterialKey, resultCsv } from '../production-results-model.js';

const orders=buildProductionOrders(derivePlanning(createPlanningSeed()).plans);
const active=orders[1];
const draft=()=>({actual:500,accepted:490,defective:10,defectReason:'Ten misshapen pieces.',materials:active.materials.map(material=>({ingredientKey:resultMaterialKey(material),consumed:material.issued,waste:0,wasteReason:''}))});

test('the completed seed batch has coherent output, consumption and a full Inventory receipt',()=>{
  const records=createResultSeed();
  for(const order of orders.filter(order=>order.status==='Completed')){
    const record=records[order.reference];assert(record);validateResult(order,record);
    assert.equal(record.accepted+record.defective,record.actual);
    assert.equal(record.transfer.quantity,record.accepted);
    assert.equal(record.transfer.receipt.quantity,record.accepted);
    assert.equal(resultStatus(record),'Completed');
    assert.match(resultEditBlocker(order,record),/read-only/);
  }
});

test('quality and material validation rejects inconsistent quantities and missing reasons',()=>{
  validateResult(active,draft());
  for(const value of [-1,0.5,NaN,Infinity,1000001])assert.throws(()=>validateResult(active,{...draft(),actual:value}));
  assert.throws(()=>validateResult(active,{...draft(),accepted:499}),/must equal/);
  assert.throws(()=>validateResult(active,{...draft(),defectReason:' '}),/defective products/);
  assert.throws(()=>validateResult(active,{...draft(),materials:[]}),/every issued/);
  let value=draft();value.materials[1]=value.materials[0];assert.throws(()=>validateResult(active,value),/once/);
  value=draft();value.materials[0].consumed=16;assert.throws(()=>validateResult(active,value),/exceed/);
  value=draft();value.materials[0].consumed=14;value.materials[0].waste=1;assert.throws(()=>validateResult(active,value),/waste reason/);
  value.materials[0].wasteReason='Spillage.';validateResult(active,value);
  value=draft();value.materials.forEach(line=>line.consumed=0);assert.throws(()=>validateResult(active,value),/requires recorded/);
});

test('finalization requires actual receipt for accepted goods, never a transfer draft or partial receipt',()=>{
  const record={...draft(),finalized:false};
  assert.match(finalizeBlocker(active,undefined),/Save/);
  assert.match(finalizeBlocker(active,record),/Inventory must confirm/);
  record.transfer={reference:'FGT-002',quantity:490,status:'Pending Inventory handoff'};
  assert.match(finalizeBlocker(active,record),/Inventory must confirm/);
  record.transfer={...record.transfer,status:'Received',receipt:{reference:'IGR-002',quantity:489}};
  assert.match(finalizeBlocker(active,record),/Inventory must confirm/);
  record.transfer.receipt.quantity=490;
  assert.equal(finalizeBlocker(active,record),'');
  assert.equal(resultStatus(record),'Ready to finalize');
  record.transfer.quantity=489;assert.match(finalizeBlocker(active,record),/Inventory must confirm/);assert.equal(resultStatus(record),'Awaiting Inventory');record.transfer.quantity=490;
  assert.match(finalizeBlocker({...active,cancellationRequest:{status:'Pending'}},record),/active order/);
  assert.match(finalizeBlocker({...active,receiptAcknowledged:false},record),/ingredient allocation/);
  const failed={actual:0,accepted:0,defective:0,defectReason:'',materials:active.materials.map(material=>({ingredientKey:resultMaterialKey(material),consumed:0,waste:material.issued,wasteReason:'Batch spoiled before shaping.'})),finalized:false};
  assert.equal(finalizeBlocker(active,failed),'');
});

test('history filters, totals and CSV provide saved output and per-unit consumption without formula injection',()=>{
  const records=createResultSeed();
  const rows=listProductionResults(orders,records);assert.equal(rows.length,2);
  assert.equal(listProductionResults(orders,records,{query:'  pRd-001  ',status:'Completed',date:orders[0].date}).length,1);
  assert.equal(listProductionResults(orders,records,{status:'Not recorded'})[0].order.reference,'PRO-002');
  assert.deepEqual(resultTotals(rows),{actual:490,accepted:480,defective:10});
  assert.deepEqual(listProductionResults([],{}),[]);
  const csv=resultCsv(orders[0],{...records['PRO-001'],defectReason:'=HYPERLINK("bad")'});
  assert(csv.includes('"Variance","-10"'));
  assert(csv.includes("'=HYPERLINK"));
  assert(csv.includes('"Bread flour","kg","15","14.8","0.2","0","Spillage during weighing."'));
});

test('local results persist, transfers are idempotent and receipt-gated finalization updates the shared order only',async()=>{
  const saved=new Map();const persist=(key,value)=>saved.set(key,value);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>saved.get(key)||null,setItem:persist}});
  try {
    const store=await import('../production-results-store.js');
    const state=await import('../production-results-state.js');
    const planning=await import('../planning-store.js');
    const stockBefore=planning.getPlanningSnapshot();
    assert.throws(()=>store.saveProductionResult('PRO-003',draft()),/must be started/);
    assert.throws(()=>store.saveProductionResult('PRO-001',draft()),/read-only/);
    store.saveProductionResult('PRO-002',draft());store.saveProductionResult('PRO-002',draft());
    let snapshot=store.getProductionResultSnapshot();assert.equal(snapshot.records['PRO-002'].reference,'RES-002');
    const before=structuredClone(snapshot);globalThis.localStorage.setItem=()=>{throw new Error('Quota exceeded');};
    assert.throws(()=>store.saveProductionResult('PRO-002',draft()),/not saved/);
    assert.deepEqual(store.getProductionResultSnapshot(),before);globalThis.localStorage.setItem=persist;
    store.prepareFinishedGoodsTransfer('PRO-002');store.prepareFinishedGoodsTransfer('PRO-002');
    snapshot=store.getProductionResultSnapshot();assert.equal(snapshot.records['PRO-002'].transfer.reference,'FGT-002');
    assert.equal(snapshot.records['PRO-002'].transfer.quantity,490);
    assert.equal(resultStatus(snapshot.records['PRO-002']),'Transfer prepared');
    assert.equal(snapshot.orders.find(order=>order.reference==='PRO-002').stage,'Results saved');
    // Preparation remains editable, and saving revised quantities discards its draft transfer.
    store.saveProductionResult('PRO-002',draft());
    assert.equal(store.getProductionResultSnapshot().records['PRO-002'].transfer,undefined);
    store.prepareFinishedGoodsTransfer('PRO-002');
    store.submitProductionReport('PRO-002');
    assert.throws(()=>store.saveProductionResult('PRO-002',draft()),/locked/);
    assert.throws(()=>store.finalizeProductionResult('PRO-002'),/acknowledge/);
    store.submitFinishedGoods('PRO-002');
    snapshot=store.getProductionResultSnapshot();
    assert.equal(resultStatus(snapshot.records['PRO-002']),'Awaiting Inventory');
    const handoffs=await import('../handoff-store.js');
    const receiver=await import('../mock-receiver.js');
    const report=handoffs.readHandoffs().find(item=>item.kind==='production-report');
    const goods=handoffs.readHandoffs().find(item=>item.kind==='finished-goods');
    assert.throws(()=>receiver.receiveHandoff(goods.reference,'acknowledge'),/report/);
    receiver.receiveHandoff(report.reference,'acknowledge');
    receiver.receiveHandoff(goods.reference,'acknowledge');
    const reloaded=await import('../production-results-state.js?reload-test');
    assert.deepEqual(reloaded.readResultRecords(),store.getProductionResultSnapshot().records);
    store.finalizeProductionResult('PRO-002');snapshot=store.getProductionResultSnapshot();
    assert.equal(snapshot.records['PRO-002'].finalized,true);
    assert.equal(snapshot.orders.find(order=>order.reference==='PRO-002').status,'Completed');
    assert.deepEqual(planning.getPlanningSnapshot(),stockBefore,'Results cannot write Inventory or Planning quantities');
  }finally{delete globalThis.localStorage;}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { derivePlanning } from '../planning-model.js';
import { createPlanningSeed } from '../planning-seed.js';
import { buildProductionOrders, filterProductionOrders, startBlocker } from '../production-orders-model.js';

const plans=derivePlanning(createPlanningSeed()).plans;
const orders=buildProductionOrders(plans);

test('orders share unique batch/plan/recipe references and reconcile to planning quantities',()=>{
  assert.equal(new Set(orders.map(order=>order.reference)).size,orders.length);
  assert.equal(new Set(orders.map(order=>order.batchReference)).size,orders.length);
  for(const order of orders){assert.equal(order.planningStatus,'Confirmed');assert.equal(order.materials.length>0,true);}
  for(const plan of plans.filter(plan=>plan.executionLinked))for(const target of plan.targets){
    const batches=orders.filter(order=>order.planReference===plan.reference&&order.recipeReference===target.recipeReference);
    assert.equal(batches.length,target.batches);
    assert.equal(batches.reduce((total,batch)=>total+batch.quantity,0),target.quantity);
    for(const material of plan.materials){
      const required=orders.filter(order=>order.planReference===plan.reference).flatMap(order=>order.materials).filter(item=>item.name===material.name&&item.unit===material.unit).reduce((total,item)=>total+item.required,0);
      assert(Math.abs(required-material.required)<1e-8);
    }
  }
  assert.throws(()=>buildProductionOrders(plans.map(plan=>({...plan,planningStatus:'Draft'}))),/confirmed/);
});

test('start checks require authorization, actual issuance and receipt, and reject closed/pending orders',()=>{
  assert.match(startBlocker(orders[0]),/closed/);
  assert.match(startBlocker(orders[1]),/already started/);
  assert.match(startBlocker(orders[2]),/issue all required/);
  const ready={...orders[1],status:'Ready'};
  assert.equal(startBlocker(ready),'');
  assert.match(startBlocker({...ready,authorized:false}),/authorization/);
  assert.match(startBlocker({...ready,receiptAcknowledged:false}),/Acknowledge/);
  assert.match(startBlocker({...ready,materials:[]}),/issue all required/);
  assert.match(startBlocker({...ready,materials:[{required:10,issued:9}]}),/issue all required/);
  assert.match(startBlocker({...ready,cancellationRequest:{status:'Awaiting Manager review'}}),/cancellation/);
  assert.match(startBlocker({...ready,status:'Cancelled'}),/closed/);
});

test('order search and date/status filters work together without changing source records',()=>{
  assert.equal(filterProductionOrders(orders,{query:'  pRd-003  '})[0].reference,'PRO-003');
  assert.equal(filterProductionOrders(orders,{query:'PLN-002',status:'On hold',date:orders[2].date}).length,2);
  assert.equal(filterProductionOrders(orders,{query:'STAR BREAD'}).length,3);
  assert.equal(filterProductionOrders(orders,{status:'Cancelled'}).length,0);
  assert.deepEqual(filterProductionOrders([]),[]);
  assert.equal(orders.length,4);
});

test('Baker requests persist and are idempotent; cancellation never changes status or inventory',async()=>{
  const saved=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)}});
  try {
    const store=await import('../production-orders-store.js');
    const planningBefore=structuredClone(plans);
    assert.throws(()=>store.startOrder('PRO-004'),/Insufficient ingredients/);
    assert.throws(()=>store.acknowledgeOrderReceipt('PRO-003'),/incomplete/);
    assert.throws(()=>store.requestOrderMaterials('PRO-001'),/Closed/);
    store.requestOrderMaterials('PRO-003','Please prepare for the scheduled batch.');
    store.requestOrderMaterials('PRO-003','A repeat click');
    let order=store.getProductionOrders().find(order=>order.reference==='PRO-003');
    assert.equal(order.materialRequest.reference,'MIR-003');
    assert.equal(order.materialRequest.status,'Pending Inventory handoff');
    assert.equal(order.materials.every(material=>material.issued===0),true);
    assert.equal(order.status,'Ready');
    assert.throws(()=>store.requestOrderCancellation('PRO-003','no'),/between 5 and 500/);
    assert.throws(()=>store.requestOrderCancellation('PRO-001','Do not produce'),/Closed/);
    store.requestOrderCancellation('PRO-003','Customer request changed.');
    store.requestOrderCancellation('PRO-003','Duplicate request.');
    order=store.getProductionOrders().find(order=>order.reference==='PRO-003');
    assert.equal(order.cancellationRequest.status,'Awaiting Manager review');
    assert.equal(order.cancellationRequest.reason,'Customer request changed.');
    assert.equal(order.status,'Ready');
    store.requestOrderCancellation('PRO-002','Schedule requires review.');
    assert.equal(store.getProductionOrders()[1].cancellationRequest.materialReturn,'Inventory return review required');
    assert.deepEqual(derivePlanning(createPlanningSeed()).plans,planningBefore);
    const reloaded=await import('../production-orders-store.js?reload');
    assert.deepEqual(reloaded.getProductionOrders(),store.getProductionOrders());
    const before=store.getProductionOrders();globalThis.localStorage.setItem=()=>{throw new Error('Quota exceeded');};
    assert.throws(()=>store.requestOrderMaterials('PRO-004'),/not saved/);assert.deepEqual(store.getProductionOrders(),before);
  }finally{delete globalThis.localStorage;}
});

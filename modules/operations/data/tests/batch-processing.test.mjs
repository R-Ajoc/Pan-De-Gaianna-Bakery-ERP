import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningSeed } from '../planning-seed.js';

test('batch start deducts once, rolls back failed writes, and rechecks competing batches against current stock', async () => {
  const saved=new Map(), seed=createPlanningSeed();
  seed.plans.push({reference:'PLN-005',date:seed.scenarioDate,startTime:'09:00',planningStatus:'Confirmed',executionLinked:false,materialsChecked:true,demandReferences:[],targets:[{recipeReference:'RCP-001',quantity:500}]});
  saved.set('pan-de-gaianna.operations.planning.v2',JSON.stringify(seed));
  const persist=(key,value)=>saved.set(key,value);
  globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:persist};
  try {
    const orders=await import('../production-orders-store.js');
    const planning=await import('../planning-store.js');
    const results=await import('../production-results-store.js');
    const {releasePlan}=await import('../mock-receiver.js');
    const {batchProcessingKey,processBatch}=await import('../batch-inventory-adapter.js');
    releasePlan('PLN-005');
    const stale=orders.getProductionOrders().find(order=>order.planReference==='PLN-005');
    assert.equal(stale.status,'Ready');
    assert.equal(planning.getBranchInventory().materials.find(line=>line.name==='Bread flour').quantity,15);
    const before=planning.getBranchInventory();
    globalThis.localStorage.setItem=()=>{throw new Error('Disk full');};
    assert.throws(()=>orders.startOrder('PRO-003'),/not saved/);
    assert.deepEqual(planning.getBranchInventory(),before);
    assert.equal(orders.getProductionOrders().find(order=>order.reference==='PRO-003').status,'Ready');
    assert.equal(saved.has(batchProcessingKey),false);
    globalThis.localStorage.setItem=persist;
    orders.startOrder('PRO-003'); orders.startOrder('PRO-003');
    const started=orders.getProductionOrders().find(order=>order.reference==='PRO-003');
    assert.equal(started.status,'In progress');
    assert.ok(started.deductionReference);
    assert.equal(started.materialRequest,undefined);
    assert.equal(planning.getBranchInventory().materials.find(line=>line.name==='Bread flour').quantity,0);
    assert.equal(Object.keys(JSON.parse(saved.get(batchProcessingKey)).batches).length,1);
    assert.throws(()=>processBatch(stale,planning.getBranchInventory),/insufficient stock/);
    assert.throws(()=>orders.startOrder(stale.reference),/Insufficient/);
    assert.throws(()=>processBatch({...stale,branchId:'OTHER'},planning.getBranchInventory),/another branch/);
    const reloaded=await import('../production-orders-store.js?automatic-start-reload');
    reloaded.startOrder('PRO-003');
    assert.equal(planning.getBranchInventory().materials.find(line=>line.name==='Bread flour').quantity,0);
    const stockAfterStart=planning.getBranchInventory();
    results.saveProductionResult('PRO-003',{actual:500,accepted:500,defective:0,defectReason:'',materials:started.materials.map(line=>({ingredientKey:`${line.name}|${line.unit}`,consumed:line.issued,waste:0,wasteReason:''}))});
    assert.deepEqual(planning.getBranchInventory(),stockAfterStart,'Results must not deduct a second time');
  } finally {delete globalThis.localStorage;}
});

test('starting a historically allocated batch preserves its prior deduction', async () => {
  const saved=new Map();
  globalThis.localStorage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};
  try {
    const {branchInventorySnapshot,processBatch}=await import('../batch-inventory-adapter.js');
    const seed=createPlanningSeed(), receiver={releases:[],issues:{'PRO-003':{reference:'ISS-003'}},decisions:{},responses:{}};
    const snapshot=()=>branchInventorySnapshot(seed.rawMaterials,receiver);
    const before=snapshot();
    const order={reference:'PRO-003',batchReference:'PRD-003',recipeReference:'RCP-001',branchId:'BR-001',materials:before.allocations['PRO-003']};
    const processed=processBatch(order,snapshot);
    assert(processed.materials.every(line=>line.deductedNow===0));
    assert.deepEqual(snapshot().materials,before.materials);
  } finally {delete globalThis.localStorage;}
});

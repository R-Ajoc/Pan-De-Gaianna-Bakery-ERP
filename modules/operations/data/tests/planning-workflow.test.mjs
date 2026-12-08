import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningSeed } from '../planning-seed.js';
import { derivePlanning, validatePlanDraft, availabilityOf, readinessOf } from '../planning-model.js';
import { filterPlans } from '../../production-plans/plan-list.js';

test('finished goods are allocated once, by demand date/reference; existing production is deducted',()=>{
  const state=createPlanningSeed(), snapshot=derivePlanning(state);
  assert.deepEqual(snapshot.demands.map(d=>[d.reference,d.allocated,d.additionalRequired]),[
    ['DEM-001',100,0],['DEM-002',0,0],['DEM-003',30,0],['DEM-004',20,180],['DEM-005',0,180],
  ]);
  for(const stock of state.finishedGoods)assert(snapshot.demands.filter(d=>d.recipeReference===stock.recipeReference).reduce((sum,d)=>sum+d.allocated,0)<=stock.quantity);
  assert.deepEqual(state,createPlanningSeed(),'deriving a view must not mutate its inputs');
});

test('shared raw stock commits only to checked confirmed plans; shortages and readiness stay distinct',()=>{
  const state=createPlanningSeed(), snapshot=derivePlanning(state);
  const flour=plan=>plan.materials.find(m=>m.name==='Bread flour');
  assert.equal(flour(snapshot.plans[0]).available,45);
  assert.equal(flour(snapshot.plans[1]).available,15);
  assert.equal(flour(snapshot.plans[1]).shortage,8);
  assert.equal(flour(snapshot.plans[2]).available,null);
  assert.equal(flour(snapshot.plans[3]).available,15);
  assert.equal(flour(snapshot.plans[3]).shortage,1);
  const checkedDraft={...snapshot.plans[0],planningStatus:'Draft'};
  assert.equal(availabilityOf(checkedDraft),'Available');
  assert.equal(readinessOf(checkedDraft),'Needs confirmation');
  assert.equal(readinessOf({...checkedDraft,planningStatus:'Awaiting approval'}),'Awaiting approval');
  assert.equal(readinessOf(snapshot.plans[1]),'On hold');
  assert.equal(readinessOf(snapshot.plans[2]),'Needs material check');
});

test('target validation rejects missing, fractional, invalid, late and locked changes',()=>{
  const state=createPlanningSeed(), plan=state.plans[2];
  const draft={date:plan.date,startTime:'07:00',targets:[{recipeReference:'RCP-003',quantity:240}]};
  validatePlanDraft(state,plan.reference,draft);
  for(const quantity of [0,-1,1.5,121,120001,NaN])assert.throws(()=>validatePlanDraft(state,plan.reference,{...draft,targets:[{recipeReference:'RCP-003',quantity}]}));
  for(const date of ['','2026-02-30','invalid'])assert.throws(()=>validatePlanDraft(state,plan.reference,{...draft,date}));
  assert.throws(()=>validatePlanDraft(state,plan.reference,{...draft,startTime:'25:00'}));
  assert.throws(()=>validatePlanDraft(state,'PLN-001',draft),/locked/);
  const linked={...plan,demandReferences:['DEM-004']};state.plans[2]=linked;
  validatePlanDraft(state, plan.reference, {...draft, targets: [{recipeReference: 'RCP-003', quantity: 120}]});
  assert.equal(derivePlanning(state).demands.find(demand => demand.reference === 'DEM-004').additionalRequired, 60);
  assert.throws(()=>validatePlanDraft(state,plan.reference,{...draft,date:'2099-01-01'}),/required date/);
});

test('plan lists default to chronological schedules and combine filters',()=>{
  const plans=derivePlanning(createPlanningSeed()).plans;
  assert.deepEqual(filterPlans(plans).map(p=>p.reference),['PLN-001','PLN-002','PLN-003','PLN-004']);
  assert.equal(filterPlans(plans,{query:'  DeM-003  ',date:plans[0].date,status:'Confirmed',availability:'Shortage'})[0].reference,'PLN-002');
  assert.equal(filterPlans(plans,{query:'star bread',status:'Draft'}).length,0);
});

test('local draft workflow persists, recalculates, prevents duplicates and defers Manager/Purchasing',async()=>{
  const saved=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)}});
  const store=await import('../planning-store.js');
  const reference=store.planDemand('DEM-004');
  assert.equal(reference,'PLN-005');assert.equal(store.planDemand('DEM-004'),reference);
  let plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.targets[0].quantity,240);assert.equal(plan.materials[0].available,null);
  let draft={date:plan.date,startTime:'06:30',targets:[{recipeReference:'RCP-003',quantity:240}]};
  store.savePlan(reference,draft);store.checkPlanMaterials(reference);
  plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.materials.find(m=>m.name==='Butter').shortage,1.4);
  store.prepareShortageRequest(reference);store.prepareShortageRequest(reference);
  plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.shortageRequest.reference,'MSR-002');assert.equal(plan.shortageRequest.status,'Awaiting Manager review');
  draft={...draft,targets:[{recipeReference:'RCP-003',quantity:480}]};
  store.savePlan(reference,draft);plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.materialsChecked,false);assert.equal(plan.shortageRequest,undefined);
  store.checkPlanMaterials(reference);plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.materials.find(m=>m.name==='Bread flour').shortage,5);
  store.savePlan(reference,draft,true);plan=store.getPlanningSnapshot().plans.find(p=>p.reference===reference);
  assert.equal(plan.planningStatus,'Awaiting approval');assert.equal(plan.readiness,'On hold');
  assert.throws(()=>store.savePlan(reference,draft),/locked/);
  const lockedBefore = store.getPlanningSnapshot().plans.find(plan => plan.reference === 'PLN-002');
  store.checkPlanMaterials('PLN-002');
  const lockedAfter = store.getPlanningSnapshot().plans.find(plan => plan.reference === 'PLN-002');
  assert.deepEqual(lockedAfter.targets, lockedBefore.targets);
  assert.equal(lockedAfter.date, lockedBefore.date);
  assert.equal(lockedAfter.startTime, lockedBefore.startTime);
  assert.equal(lockedAfter.planningStatus, 'Confirmed');
  assert.deepEqual(lockedAfter.shortageRequest, lockedBefore.shortageRequest);
  assert.equal(lockedAfter.materials.find(material => material.name === 'Bread flour').shortage, 8);
  assert.equal(Number.isNaN(Date.parse(lockedAfter.materialsCheckedAt)), false);
  assert.throws(() => store.savePlan('PLN-002', draft), /locked/);
  const reloaded=await import('../planning-store.js?reload-test');
  assert.deepEqual(reloaded.getPlanningSnapshot(),store.getPlanningSnapshot());
  assert.equal(store.getPlanningSnapshot().demands.find(d=>d.reference==='DEM-004').additionalRequired,0);
  const before=store.getPlanningSnapshot();globalThis.localStorage.setItem=()=>{throw new Error('Quota exceeded');};
  assert.throws(()=>store.planDemand('DEM-005'),/not saved/);assert.deepEqual(store.getPlanningSnapshot(),before);
  delete globalThis.localStorage;
});

test('corrupt local data is reported and unavailable storage never claims a successful save',async()=>{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>key==='pan-de-gaianna.operations.planning.v2'?'{broken':null,setItem:()=>{throw new Error('Unavailable');}}});
  try {
    const store=await import('../planning-store.js?corrupt-storage-test');
    const before=store.getPlanningSnapshot();
    assert.equal(before.plans.length,4);
    assert.match(store.storageNotice,/could not be read/);
    assert.throws(()=>store.planDemand('DEM-004'),/not saved/);
    assert.deepEqual(store.getPlanningSnapshot(),before);
    delete globalThis.localStorage;
    assert.throws(()=>store.planDemand('DEM-004'),/not saved/);
    assert.deepEqual(store.getPlanningSnapshot(),before);
  } finally { delete globalThis.localStorage; }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningSeed } from '../planning-seed.js';
import { derivePlanning, demandPlanCandidates } from '../planning-model.js';
import { demandPlanningStatus, filterDemands } from '../../production-plans/demand-list.js';

function storageFor(state) {
  const values = new Map();
  if (state) {
    values.set('pan-de-gaianna.operations.planning.v2', JSON.stringify(state));
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
    },
  });
  return values;
}

test.afterEach(() => {
  delete globalThis.localStorage;
});

test('legacy consolidated requests share finite product output without double counting', () => {
  const state = createPlanningSeed();
  state.finishedGoods.find(stock => stock.recipeReference === 'RCP-001').quantity = 0;
  state.plans[0].demandReferences = ['DEM-001', 'DEM-002'];
  state.plans[1].demandReferences = ['DEM-003'];
  state.plans[1].targets = state.plans[1].targets.filter(target => target.recipeReference !== 'RCP-001');
  const original = structuredClone(state);
  const snapshot = derivePlanning(state);
  const first = snapshot.demands.find(demand => demand.reference === 'DEM-001');
  const second = snapshot.demands.find(demand => demand.reference === 'DEM-002');
  assert.equal(first.planned, 900);
  assert.equal(second.planned, 100);
  assert.equal(second.additionalRequired, 350);
  assert.equal(demandPlanningStatus(second), 'Partially planned');
  assert.equal(first.planned + second.planned, 1000);
  assert.deepEqual(state, original);
});

test('multiple plans reserve separate quantities against the same remaining demand', () => {
  const state = createPlanningSeed();
  state.plans[2].demandReferences = ['DEM-004'];
  state.plans.push({
    ...structuredClone(state.plans[2]),
    reference: 'PLN-005',
    startTime: '08:00',
    targets: [{recipeReference: 'RCP-003', quantity: 240}],
  });
  const snapshot = derivePlanning(state);
  const demand = snapshot.demands.find(item => item.reference === 'DEM-004');
  assert.equal(demand.netRequired, 180);
  assert.equal(demand.planned, 180);
  assert.deepEqual(demand.allocations.map(item => item.quantity), [120, 60]);
  assert.equal(snapshot.plans.find(plan => plan.reference === 'PLN-005').demands[0].planAllocated, 60);
});

test('explicit reservations take precedence in mixed legacy data and invalid capacity is rejected', () => {
  const state = createPlanningSeed();
  state.plans[2].demandReferences = ['DEM-004'];
  state.plans.push({
    ...structuredClone(state.plans[2]),
    reference: 'PLN-005',
    startTime: '08:00',
    targets: [{recipeReference: 'RCP-003', quantity: 240}],
    demandAllocations: [{demandReference: 'DEM-004', quantity: 180}],
  });
  const snapshot = derivePlanning(state);
  assert.equal(snapshot.plans.find(plan => plan.reference === 'PLN-003').demandAllocations.length, 0);
  assert.equal(snapshot.demands.find(demand => demand.reference === 'DEM-004').planned, 180);
  state.plans[4].demandAllocations[0].quantity = 241;
  assert.throws(() => derivePlanning(state), /exceed/);
  state.plans[4].demandAllocations[0].quantity = -1;
  assert.throws(() => derivePlanning(state), /Invalid/);
});

test('late and cancelled plans provide no demand coverage or allocation candidates', () => {
  const state = createPlanningSeed();
  state.plans[2].date = '2099-01-01';
  state.plans[2].demandReferences = ['DEM-004'];
  state.plans[3].planningStatus = 'Cancelled';
  state.plans[3].demandReferences = ['DEM-005'];
  const snapshot = derivePlanning(state);
  assert.equal(snapshot.demands.find(demand => demand.reference === 'DEM-004').planned, 0);
  assert.equal(snapshot.demands.find(demand => demand.reference === 'DEM-005').planned, 0);
  assert.equal(demandPlanCandidates(snapshot, 'DEM-004').length, 0);
  assert.equal(demandPlanCandidates(snapshot, 'DEM-005').length, 0);
});

test('demand statuses distinguish stock coverage, drafts, approval and confirmed coverage', () => {
  const snapshot = derivePlanning(createPlanningSeed());
  const covered = snapshot.demands[0];
  assert.equal(demandPlanningStatus(covered), 'Confirmed plan linked');
  assert.equal(demandPlanningStatus(snapshot.demands[3]), 'Unplanned');
  assert.equal(demandPlanningStatus({
    ...covered,
    allocations: [{planningStatus: 'Draft'}],
  }), 'Draft linked');
  assert.equal(demandPlanningStatus({
    ...covered,
    allocations: [{planningStatus: 'Awaiting approval'}],
  }), 'Awaiting approval');
  assert.equal(demandPlanningStatus({...covered, netRequired: 0}), 'Covered by stock');
  assert.deepEqual(filterDemands(snapshot.demands).map(demand => demand.reference), ['DEM-004', 'DEM-005']);
  assert.deepEqual(filterDemands(snapshot.demands, {
    view: 'all',
    query: ' reserved ',
    date: snapshot.scenarioDate,
  }).map(demand => demand.reference), ['DEM-003']);
});

test('existing draft allocation supports partial coverage and new drafts cover only the remainder', async () => {
  storageFor(createPlanningSeed());
  const store = await import('../planning-store.js?demand-partial');
  const before = store.getPlanningSnapshot();
  store.allocateDemandToPlan('DEM-004', 'PLN-003');
  let snapshot = store.getPlanningSnapshot();
  let demand = snapshot.demands.find(item => item.reference === 'DEM-004');
  assert.equal(demand.planned, 120);
  assert.equal(demand.additionalRequired, 60);
  assert.equal(snapshot.plans.length, 4);
  assert.deepEqual(snapshot.plans[2].targets, before.plans[2].targets);
  assert.deepEqual(snapshot.rawMaterials, before.rawMaterials);
  store.allocateDemandToPlan('DEM-004', 'PLN-003');
  assert.deepEqual(store.getPlanningSnapshot(), snapshot);
  const reference = store.planDemand('DEM-004');
  snapshot = store.getPlanningSnapshot();
  const plan = snapshot.plans.find(item => item.reference === reference);
  assert.equal(plan.targets[0].quantity, 120);
  assert.equal(plan.demandAllocations[0].quantity, 60);
  demand = snapshot.demands.find(item => item.reference === 'DEM-004');
  assert.equal(demand.planned, 180);
  assert.equal(demand.additionalRequired, 0);
  assert.equal(demand.allocations.length, 2);
  store.planDemand('DEM-004');
  assert.equal(store.getPlanningSnapshot().plans.length, 5);
});

test('two demands share an internal draft without exceeding its target or changing material checks', async () => {
  const state = createPlanningSeed();
  state.demands.push({
    reference: 'DEM-006',
    customer: 'Second counter order',
    recipeReference: 'RCP-002',
    quantity: 400,
    unit: 'pcs',
    requiredDate: state.plans[3].date,
  });
  storageFor(state);
  const store = await import('../planning-store.js?demand-consolidated');
  store.allocateDemandToPlan('DEM-005', 'PLN-004');
  store.allocateDemandToPlan('DEM-006', 'PLN-004');
  const snapshot = store.getPlanningSnapshot();
  const plan = snapshot.plans.find(item => item.reference === 'PLN-004');
  assert.deepEqual(plan.demandAllocations.map(item => item.quantity), [180, 300]);
  assert.equal(snapshot.demands.find(item => item.reference === 'DEM-006').additionalRequired, 100);
  assert.equal(plan.materialsChecked, true);
  assert.equal(snapshot.plans.length, 4);
  assert.throws(() => store.savePlan(plan.reference, {
    date: plan.date,
    startTime: plan.startTime,
    targets: [{recipeReference: 'RCP-002', quantity: 240}],
  }), /allocated demand/);
});

test('legacy allocations migrate on a successful write and retain their saved snapshot after reload', async () => {
  const state = createPlanningSeed();
  const storage = storageFor(state);
  const original = storage.get('pan-de-gaianna.operations.planning.v2');
  const store = await import('../planning-store.js?demand-migration');
  store.getPlanningSnapshot();
  assert.equal(storage.get('pan-de-gaianna.operations.planning.v2'), original);
  store.checkPlanMaterials('PLN-003');
  const saved = JSON.parse(storage.get('pan-de-gaianna.operations.planning.v2'));
  assert.equal(saved.version, 1);
  assert(saved.plans.every(plan => Array.isArray(plan.demandAllocations)));
  assert.deepEqual(saved.plans[0].demandAllocations, [{demandReference: 'DEM-001', quantity: 800}]);
  assert.deepEqual(saved.plans[0].targets, state.plans[0].targets);
  const reloaded = await import('../planning-store.js?demand-migration-reload');
  assert.deepEqual(reloaded.getPlanningSnapshot(), store.getPlanningSnapshot());
});

test('allocation rejects ineligible plans and failed writes leave memory and saved data intact', async () => {
  const state = createPlanningSeed();
  const storage = storageFor(state);
  const store = await import('../planning-store.js?demand-allocation-rollback');
  assert.throws(() => store.allocateDemandToPlan('DEM-005', 'PLN-001'), /eligible/);
  assert.throws(() => store.allocateDemandToPlan('DEM-005', 'PLN-003'), /eligible/);
  const before = store.getPlanningSnapshot();
  const raw = storage.get('pan-de-gaianna.operations.planning.v2');
  globalThis.localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  assert.throws(() => store.allocateDemandToPlan('DEM-005', 'PLN-004'), /not saved/);
  assert.deepEqual(store.getPlanningSnapshot(), before);
  assert.equal(storage.get('pan-de-gaianna.operations.planning.v2'), raw);
});

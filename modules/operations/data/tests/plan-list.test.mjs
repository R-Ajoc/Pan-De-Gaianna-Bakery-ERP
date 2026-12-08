import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlanningSeed } from '../planning-seed.js';
import { derivePlanning } from '../planning-model.js';
import { buildProductionOrders } from '../production-orders-model.js';
import {
  filterPlans,
  planNeedsAttention,
  planExecutionSummary,
} from '../../production-plans/plan-list.js';

function scenario() {
  const snapshot = derivePlanning(createPlanningSeed());
  return {
    ...snapshot,
    orders: buildProductionOrders(snapshot.plans),
  };
}

test('daily and exception views keep chronological scheduling and distinct scopes', () => {
  const state = scenario();
  const references = options => filterPlans(state.plans, {
    ...options,
    orders: state.orders,
  }).map(plan => plan.reference);
  assert.deepEqual(references({view: 'today', today: state.scenarioDate}), [
    'PLN-001',
    'PLN-002',
  ]);
  assert.deepEqual(references({view: 'attention'}), [
    'PLN-002',
    'PLN-003',
    'PLN-004',
  ]);
  assert.deepEqual(references({view: 'today', today: '2099-01-01'}), []);
  assert.deepEqual(references({
    view: 'attention',
    query: ' DEM-003 ',
    status: 'Confirmed',
    availability: 'Shortage',
  }), ['PLN-002']);
  assert.deepEqual(state.plans, scenario().plans);
});

test('production progress comes from linked orders independently of planning availability', () => {
  const state = scenario();
  const active = state.plans[0];
  assert.equal(active.readiness, 'Ready for production');
  const progress = planExecutionSummary(active, state.orders);
  assert.match(progress, /1 completed/);
  assert.match(progress, /1 in progress/);
  assert.doesNotMatch(progress, /ready/);
  assert.equal(planNeedsAttention(active, state.orders), false);
  assert.equal(planExecutionSummary(state.plans[1], state.orders), '2 on hold');
  assert.equal(planExecutionSummary(state.plans[2], state.orders), '');
  assert.equal(planExecutionSummary(active, []), 'Awaiting order release');
  assert.equal(planNeedsAttention(active, []), true);
});

test('ready-to-start summaries enforce actual issuance, acknowledgement and authorization guards', () => {
  const state = scenario();
  const plan = state.plans[0];
  const ready = {...state.orders[0], status: 'Ready'};
  assert.equal(planExecutionSummary(plan, [ready]), '1 ready to start');
  assert.equal(planNeedsAttention(plan, [ready]), false);
  for (const blocked of [
    {...ready, receiptAcknowledged: false},
    {...ready, authorized: false},
    {...ready, materials: ready.materials.map(material => ({...material, issued: 0}))},
    {...ready, cancellationRequest: {status: 'Awaiting Manager review'}},
  ]) {
    assert.equal(planExecutionSummary(plan, [blocked]), '1 awaiting start prerequisites');
    assert.equal(planNeedsAttention(plan, [blocked]), true);
  }
});

test('closed execution stays outside the attention queue and pending cancellation remains actionable', () => {
  const state = scenario();
  const plan = state.plans[1];
  const closed = state.orders.filter(order => order.planReference === plan.reference).map(order => ({
    ...order,
    status: 'Completed',
  }));
  assert.equal(planNeedsAttention(plan, closed), false);
  assert.equal(planExecutionSummary(plan, closed), '2 completed');
  const pending = state.orders.map(order => ({
    ...order,
    cancellationRequest: {status: 'Awaiting Manager review'},
  }));
  assert.equal(planNeedsAttention(state.plans[0], pending), true);
});

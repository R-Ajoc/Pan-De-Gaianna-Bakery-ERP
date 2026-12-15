import { reviewRecipeSubmission } from './recipe-workflow.js';
import { assignedBranch } from './operations-context.js';
import { readReceiverState, writeReceiverState } from './mock-receiver-state.js';
import { getPlanningSnapshot } from './planning-store.js';
import { getProductionOrders } from './production-orders-store.js';
import { readResultRecords } from './production-results-state.js';
import { readHandoffs, submitHandoff } from './handoff-store.js';
import { recipeFor, availabilityOf } from './planning-model.js';
import { productionReportPayload, validateResult } from './production-results-model.js';
import { addFinishedGoodsToSales } from '../../../integration/services/finished-goods.js';
import { readyPreOrdersFromProduction } from '../../../integration/services/preorder-readiness.js';
import { recordMaterialReturn } from '../../../integration/services/inventory-ledger.js';
import { readProcessedBatches } from './batch-inventory-adapter.js';

// ISS-/RET- references reuse the order's number, whatever the order prefix (PRO-003 → 003).
const orderNumber = reference => reference.split('-').pop();

// Deliberately separate from the Baker UI. These are local receiver simulations,
// not authorization controls or integrations with the real departmental modules.
export function reviewPlan(reference, decision) {
  const state = readReceiverState();
  const plan = getPlanningSnapshot().plans.find(item => item.reference === reference);
  if (!plan || !['Draft', 'Awaiting approval'].includes(plan.planningStatus)) throw new Error('Select an unapproved plan.');
  if (!['Confirmed', 'Rejected'].includes(decision)) throw new Error('Invalid review decision.');
  if (decision === 'Confirmed' && !plan.materialsChecked) throw new Error('Check material availability first.');
  state.approvals[reference] = {status:decision, reviewedAt:new Date().toISOString(),recipeSnapshots:decision==='Confirmed'?Object.fromEntries(plan.targets.map(target=>[target.recipeReference,structuredClone(target.recipeSnapshot||recipeFor(target.recipeReference))])):{}};
  writeReceiverState(state);
}

export function releasePlan(reference) {
  const state = readReceiverState();
  const plan = getPlanningSnapshot().plans.find(item => item.reference === reference);
  if (!plan || plan.planningStatus !== 'Confirmed') throw new Error('Approve the plan first.');
  if (state.releases.some(order => order.planReference === reference) || getProductionOrders().some(order => order.planReference === reference)) return;
  let number = Math.max(0, ...[...getProductionOrders(),...state.releases].map(order => Number(order.reference.split('-')[1]))) + 1;
  for (const target of plan.targets) {
    const recipe = target.recipeSnapshot || recipeFor(target.recipeReference), batches = target.quantity / recipe.yieldQuantity;
    if (!Number.isSafeInteger(batches) || batches < 1 || batches > 1000) throw new Error('Use whole recipe batches (up to 1,000 per target).');
    for (let index = 0; index < batches; index++, number++) {
      const suffix = String(number).padStart(3, '0');
      state.releases.push({reference:`PRO-${suffix}`, batchReference:`PRD-${suffix}`, planReference:reference,
        recipeReference:recipe.reference, recipeSnapshot:structuredClone(recipe), status:'On hold', authorized:true, materialsIssued:false, receiptAcknowledged:false, stage:'Awaiting materials'});
    }
  }
  writeReceiverState(state);
}

export function receiveHandoff(reference, action, reason='') {
  const state = readReceiverState(), handoff = readHandoffs().find(item => item.reference === reference);
  if (!handoff) throw new Error('Submission not found.');
  if(handoff.destination==='Finance'||handoff.kind==='production-record')throw new Error('Finance handoffs are not part of Operations.');
  if (action === 'replenish' && state.replenishments[reference]) return;
  if (action !== 'replenish' && state.responses[reference] && !(action==='purchase' && state.responses[reference].decision==='Acknowledged by Purchasing')) return;
  const payload = handoff.payload;
  const at = new Date().toISOString();
  let response = {decision:'Received', reference:`ACK-${reference.slice(4)}`, receivedAt:at};
  if(handoff.kind==='recipe-review'){
    reviewRecipeSubmission(reference,action==='approve'?'Approved':action==='reject'?'Rejected':'',reason);
    response.decision=action==='approve'?'Approved':'Rejected';
  } else if (handoff.kind === 'shortage-review') {
    if (!['approve', 'reject'].includes(action)) throw new Error('Choose an approval decision.');
    if (action === 'approve') submitHandoff('purchasing-shortage', handoff.source, 'Purchasing', payload);
    response = {...response, decision:action === 'approve' ? 'Approved and forwarded to Purchasing' : 'Rejected'};
  } else if (handoff.kind === 'purchasing-shortage') {
    if(payload.branchId && payload.branchId!==assignedBranch.id)throw new Error('This request belongs to another branch.');
    if (action === 'replenish') {
      if (state.responses[reference]?.decision!=='Purchase arranged') throw new Error('Purchasing must process the purchase before Inventory can receive it.');
      if(!Array.isArray(payload.shortages)||!payload.shortages.length||payload.shortages.some(line=>!line.name||!line.unit||!Number.isFinite(line.shortage)||line.shortage<=0))throw new Error('Valid shortage quantities are required.');
      state.replenishments[reference] = {reference:`DEL-${reference.slice(4)}`, receivedAt:at, branchId:payload.branchId||assignedBranch.id, lines:payload.shortages};
      writeReceiverState(state);
      return;
    }
    if (!['purchase','reject'].includes(action)) throw new Error('Purchasing must process or reject this request.');
    response.decision = action==='reject'?'Rejected':'Purchase arranged';
    response.processedAt=at;
  } else if (handoff.kind === 'material-request') {
    if (action !== 'issue') throw new Error('Choose material issuance.');
    const order = getProductionOrders().find(item => item.reference === payload.order);
    if (!order || ['Cancelled','Completed','In progress'].includes(order.status) || order.cancellationRequest) throw new Error('This order cannot receive an issuance.');
    if (order.issuanceReference) throw new Error('Materials are already issued.');
    const plan = getPlanningSnapshot().plans.find(item => item.reference === order.planReference);
    if (availabilityOf(plan) !== 'Available') throw new Error('Resolve the plan ingredient shortages before issuing materials.');
    state.issues[order.reference] = {reference:`ISS-${orderNumber(order.reference)}`, issuedAt:at};
    response.decision = 'Materials issued';
  } else if (handoff.kind === 'new-product') {
    // Integration: Inventory's Products Database registers ('register', reason = its SKU) or returns
    // ('return', reason = remarks) the product; 'acknowledge' is the original mock action.
    if (action === 'register') { response.decision = 'Product registered'; response.reference = reason || response.reference; }
    else if (action === 'return') { if (!reason.trim()) throw new Error('A reason is required.'); response.decision = 'Returned by Inventory'; response.reason = reason.trim(); }
    else if (action === 'acknowledge') response.decision = 'Product registered';
    else throw new Error('Choose product registration.');
  } else if (handoff.kind === 'cancellation-review') {
    if (!['approve','reject'].includes(action)) throw new Error('Choose a cancellation decision.');
    const order = getProductionOrders().find(item => item.reference === handoff.source);
    if (!order || ['Completed','Cancelled'].includes(order.status)) throw new Error('This order is closed.');
    if (action === 'approve' && order.status === 'In progress') throw new Error('Started batches need a reviewed consumption and return record; reject or retain this request for manual review.');
    const issued = order.materials.some(line => line.issued > 0);
    state.decisions[order.reference] = {status:action === 'reject'?'Rejected':issued?'Awaiting return':'Approved', reviewedAt:at};
    response.decision = action === 'reject'?'Rejected':issued?'Approved — awaiting Inventory return':'Approved';
  } else {
    if (action !== 'acknowledge') throw new Error('Choose receipt acknowledgement.');
    const records = readResultRecords();
    const record = handoff.kind === 'finished-goods'
      ? Object.values(records).find(item => item.transfer?.reference === handoff.source)
      : Object.values(records).find(item => item.reference === handoff.source);
    const order = getProductionOrders().find(item => item.reference === payload.order || item.reference === payload.orderReference);
    if (!record || !order || order.status === 'Cancelled' || order.cancellationRequest) throw new Error('The active production record is unavailable.');
    if (handoff.kind !== 'production-record' && (record.revision || 0) !== payload.revision) throw new Error('This submission is stale. Review the latest record.');
    validateResult(order,record);
    if (handoff.kind === 'production-report') {
      if (JSON.stringify(productionReportPayload(order,record)) !== JSON.stringify(payload)) throw new Error('Report quantities changed. Review the latest submission.');
    } else if (handoff.kind === 'finished-goods') {
      if (!record.inventoryReport?.receivedAt || payload.quantity !== record.accepted) throw new Error('Acknowledge the production report before receiving finished goods.');
      response.reference = `IGR-${reference.slice(4)}`;
    } else if (handoff.kind === 'unused-return') {
      if (!record.inventoryReport?.receivedAt) throw new Error('Acknowledge the production report before confirming returns.');
      response.reference = `RET-${reference.slice(4)}`;
    } else {
      throw new Error('Unsupported Operations submission.');
    }
  }
  state.responses[reference] = response;
  writeReceiverState(state);
  // Integration: received finished goods become available in Sales POS
  if (handoff.kind === 'finished-goods' && response.decision === 'Received') {
    addFinishedGoodsToSales(handoff, response.reference);
    // and a Sales pre-order whose items are now all baked and received becomes Ready for pickup
    try { readyPreOrdersFromProduction(); } catch (error) { console.warn('[integration] pre-order readiness not updated', error); }
  }
  // Integration: unused materials returned to Inventory go back into its stock
  if (handoff.kind === 'unused-return' && response.decision === 'Received') recordMaterialReturn(payload.materials || [], response.reference);
}

export function receiveCancelledMaterials(reference) {
  const state = readReceiverState(), order = getProductionOrders().find(item => item.reference === reference);
  if (state.decisions[reference]?.status !== 'Awaiting return' || !order || order.status === 'In progress') throw new Error('No approved unused-material return is pending.');
  state.decisions[reference] = {...state.decisions[reference], status:'Approved', returnReference:`RET-${orderNumber(reference)}`, returnedAt:new Date().toISOString()};
  writeReceiverState(state);
  // Integration: ingredients deducted for the cancelled batch go back into Inventory's stock
  const processed = readProcessedBatches()[`${assignedBranch.id}|${reference}`];
  if (processed) recordMaterialReturn(processed.materials.map(line => ({name:line.name, unit:line.unit, quantity:line.deductedNow})), state.decisions[reference].returnReference);
}

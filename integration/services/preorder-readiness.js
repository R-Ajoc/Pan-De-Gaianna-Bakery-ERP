// Operations → Sales: a confirmed pre-order becomes "Ready for pickup" once every item Operations
// bakes for it has been produced and its finished goods received by Inventory.
// Pre-order items become Operations demands (restock-requests.js → sendPreOrderToOperations) whose
// sourceReference is "<pre-order reference>:<product ID>".
import { getPlanningSnapshot } from '../../modules/operations/data/planning-store.js';
import { getProductionOrders } from '../../modules/operations/data/production-orders-store.js';
import { readHandoffs } from '../../modules/operations/data/handoff-store.js';
import { readReceiverState } from '../../modules/operations/data/mock-receiver-state.js';
import { preOrderReferenceOf } from '../../modules/operations/data/order-demands.js';
import { markPreOrderReady } from '../../modules/sales/data/sales-fulfillment.js';
import { integrationAvailable } from './id-map.js';
import { addSalesNotification } from './sales-notifications.js';
import { recordAudit } from '../../core/api/audit.js';

// Production orders whose finished goods Inventory has received.
function receivedOrders() {
  const { responses } = readReceiverState();
  return new Set(readHandoffs()
    .filter(handoff => handoff.kind === 'finished-goods' && responses[handoff.reference]?.decision === 'Received')
    .map(handoff => handoff.payload?.order));
}

// A demand is done when a plan covering it has released batches for its recipe and every
// one of those (not cancelled) has had its finished goods received.
// A demand that finished-goods stock already covers needs no batch.
function demandDone(demand, plans, orders, received) {
  const planned = plans.filter(plan => plan.demandReferences?.includes(demand.reference));
  if (!planned.length) return demand.additionalRequired === 0;
  return planned.some(plan => {
    const batches = orders.filter(order => order.planReference === plan.reference && order.recipeReference === demand.recipeReference && order.status !== 'Cancelled');
    return batches.length > 0 && batches.every(order => received.has(order.reference));
  });
}

// Marks every pre-order whose items are all baked and received as ready. Returns the references marked.
export function readyPreOrdersFromProduction() {
  if (!integrationAvailable()) return [];
  const { plans, demands } = getPlanningSnapshot();
  const orders = getProductionOrders();
  const received = receivedOrders();
  const byPreOrder = new Map();
  for (const demand of demands) {
    const reference = preOrderReferenceOf(demand);
    if (reference) byPreOrder.set(reference, [...(byPreOrder.get(reference) || []), demand]);
  }
  const marked = [];
  for (const [reference, items] of byPreOrder) {
    if (!items.every(demand => demandDone(demand, plans, orders, received))) continue;
    let order;
    try {
      order = markPreOrderReady(reference);
    } catch (error) {
      if (error.code !== 'STATUS_INVALID') console.warn(`[integration] ${reference} not marked ready`, error);
      continue; // already ready, collected or not found
    }
    marked.push(reference);
    const customer = [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ');
    try {
      addSalesNotification({
        id: `NTF-READY-${reference}`,
        title: `Pre-order ready for pickup${customer ? `: ${customer}` : ''}`,
        detail: `${reference} has been baked and received by Inventory. Collect the remaining balance at pickup.`,
        href: 'pre-orders/pre-orders.html',
      });
    } catch (error) {
      console.warn('[integration] Sales notification not saved', error);
    }
    recordAudit('Pre-order ready', 'Operations', reference, `All items baked and received by Inventory (${items.map(demand => demand.reference).join(', ')}).`);
  }
  return marked;
}

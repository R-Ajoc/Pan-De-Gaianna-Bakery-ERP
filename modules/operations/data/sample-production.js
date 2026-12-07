import { sampleProductionPlans } from './sample-production-plans.js';
import { getProductionOrders } from './production-orders-store.js';
import { sampleProductionDate } from './sample-scenario.js';

// Dashboard and Orders project the same execution records. Draft material and
// cancellation requests do not alter production status or Inventory quantities.
export const sampleBatches = Object.freeze(getProductionOrders()
  .filter(order => order.date === sampleProductionDate)
  .map(order => Object.freeze({ ...order, orderReference:order.reference,
    reference:order.batchReference, detail:`${order.planReference} · ${order.recipeName}`,
  })));

// Alerts reuse the exact material rows shown in Planning, without double-counting
// a plan-level shortage once for every affected batch.
export const sampleShortages = Object.freeze(sampleProductionPlans.flatMap(plan => {
  const batches = sampleBatches.filter(batch => batch.planReference === plan.reference && batch.status === 'On hold');
  if (!batches.length) return [];
  return plan.materials.filter(material => material.available != null && material.shortage > 0)
    .map(material => Object.freeze({ ...material, planReference: plan.reference, batches: batches.map(batch => batch.reference) }));
}));

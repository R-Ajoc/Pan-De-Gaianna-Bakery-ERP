// Who a production order is baking for: the demands its plan covers for the same recipe
// (Sales pre-orders, Inventory restock requests, sample demands).

// "PRE-20261215-ABC:PRD-056" → "PRE-20261215-ABC"; null for demands that are not Sales pre-orders.
export const preOrderReferenceOf = demand => /^(PRE-[^:]+):/.exec(String(demand?.sourceReference || ''))?.[1] || null;

export function demandsForOrder(order, plans) {
  const plan = plans.find(item => item.reference === order?.planReference);
  return (plan?.demands || []).filter(demand => !order.recipeReference || demand.recipeReference === order.recipeReference);
}

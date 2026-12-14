// Inventory → Operations: an approved finished-goods restock request becomes an Operations demand,
// listed under "Sales requests awaiting planning" until a production plan covers it.
import { createPlanningSeed } from '../../modules/operations/data/planning-seed.js';
import { getApprovedRecipes } from '../../modules/operations/data/sample-recipes.js';
import { sampleProductionDate } from '../../modules/operations/data/sample-scenario.js';
import { getIdMap } from './id-map.js';
import { recordAudit } from '../../core/api/audit.js';

export const planningKey = 'pan-de-gaianna.operations.planning.v2';

// The Operations recipe that bakes a product, or null when Operations does not make it.
// Matched by ID first (Sales PRD-### → crosswalk → Operations PRDCT-### → recipe), because names differ
// between modules (Sales "Banana cake" sold whole is Operations "Banana cake (whole)"); then by name.
export function recipeForProduct(productName, productId = null) {
  const recipes = getApprovedRecipes();
  const idMap = productId ? getIdMap() : null;
  if (idMap) {
    const operationsIds = Object.entries(idMap.product.operations || {}).filter(([, canonical]) => canonical === productId).map(([local]) => local);
    const byId = recipes.find(recipe => operationsIds.includes(recipe.productId));
    if (byId) return byId;
  }
  const name = String(productName || '').trim().toLowerCase();
  return recipes.find(recipe => String(recipe.productName || recipe.name).toLowerCase() === name) || null;
}

// Adds one Operations demand (idempotent by sourceReference). Returns { demandReference } or throws.
function addDemand({ sourceReference, productName, productId, quantity, customer, requiredDate }) {
  const recipe = recipeForProduct(productName, productId);
  if (!recipe) throw new Error(`Operations has no approved recipe for ${productName}, so it cannot be baked.`);
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Enter a whole quantity above 0.');
  let state = null;
  try { state = JSON.parse(globalThis.localStorage.getItem(planningKey)); } catch { state = null; }
  if (!state || state.version !== 1 || !Array.isArray(state.demands)) state = createPlanningSeed();
  const existing = state.demands.find(demand => demand.sourceReference === sourceReference);
  if (existing) return { demandReference: existing.reference };
  const number = Math.max(0, ...state.demands.map(demand => Number(String(demand.reference).split('-').pop()) || 0)) + 1;
  const demand = { reference: `DEM-${String(number).padStart(3, '0')}`, customer, recipeReference: recipe.reference,
    quantity, unit: recipe.yieldUnit, requiredDate: requiredDate || sampleProductionDate, sourceReference };
  state.demands.push(demand);
  globalThis.localStorage.setItem(planningKey, JSON.stringify(state));
  return { demandReference: demand.reference };
}

// Inventory approved a restock request. request: { id, productName, quantity, remarks }.
export function sendRestockToOperations(request) {
  const result = addDemand({ sourceReference: request.id, productName: request.productName, productId: request.productId, quantity: request.quantity,
    customer: `Inventory restock ${request.id}${request.remarks ? ` · ${request.remarks}` : ''}` });
  recordAudit('Approved restock request', 'Inventory', request.id, `${request.quantity} ${request.productName} sent to Operations as ${result.demandReference}.`);
  return result;
}

// Sales confirmed a pre-order: each item Operations bakes becomes a demand due on the pickup date.
// Items Operations does not bake (drinks, resold goods) come from stock and are skipped.
export function sendPreOrderToOperations(preOrder, catalog) {
  const sent = [];
  for (const item of preOrder.items || []) {
    const name = item.productName || item.name || catalog.find(product => product.productId === item.productId)?.name;
    if (!name || !recipeForProduct(name, item.productId)) continue;
    const c = preOrder.customer || {};
    const customer = [c.firstName, c.middleInitial, c.lastName].filter(Boolean).join(' ') || 'customer';
    sent.push(addDemand({ sourceReference: `${preOrder.reference}:${item.productId}`, productName: name, productId: item.productId, quantity: item.quantity,
      customer: `Pre-order ${preOrder.reference} · ${customer}`, requiredDate: preOrder.pickupDate }).demandReference);
  }
  if (sent.length) recordAudit('Sent pre-order to Operations', 'Sales', preOrder.reference, `Pickup ${preOrder.pickupDate}: demands ${sent.join(', ')}.`);
  return sent;
}

// ---------- Restock requests from Sales (cashier) to Inventory → Product Stock ----------

export const stockRequestsKey = 'pdg.inventory.stockRequests.v1';
// Inventory's sample requests (shown until real ones are saved), for products Operations bakes.
export const sampleRestockRequests = Object.freeze([
  { id: 'REQ-004', sku: 'PRD-065', qty: 150, by: 'Paolo Reyes', at: 'Today, 10:20 AM', note: 'Selling fast, may run out before lunch.', status: 'Pending' },
  { id: 'REQ-003', sku: 'PRD-056', qty: 120, by: 'Paolo Reyes', at: 'Today, 09:45 AM', note: 'Need more for the afternoon rush.', status: 'Pending' },
  { id: 'REQ-002', sku: 'PRD-003', qty: 80, by: 'Paolo Reyes', at: 'Today, 09:05 AM', note: '', status: 'Pending' },
  { id: 'REQ-001', sku: 'PRD-067', qty: 60, by: 'Paolo Reyes', at: 'Today, 08:30 AM', note: 'Customer asked about a bulk order.', status: 'Pending' },
]);

export function readStockRequests() {
  try {
    const list = JSON.parse(globalThis.localStorage?.getItem(stockRequestsKey));
    if (Array.isArray(list) && list.length) return list;
  } catch { /* fall back to the samples */ }
  return structuredClone(sampleRestockRequests);
}

// The cashier asks Inventory to restock a product. Returns the request (an open one is reused).
export function requestRestockFromSales({ productId, quantity, by, note = '' }) {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Enter a whole quantity above 0.');
  const requests = readStockRequests();
  const open = requests.find(request => request.sku === productId && request.status === 'Pending');
  if (open) return open;
  const number = Math.max(0, ...requests.map(request => Number(String(request.id).split('-').pop()) || 0)) + 1;
  const request = { id: `REQ-${String(number).padStart(3, '0')}`, sku: productId, qty: quantity, by,
    at: new Date().toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }),
    note, status: 'Pending' };
  requests.unshift(request);
  globalThis.localStorage.setItem(stockRequestsKey, JSON.stringify(requests));
  recordAudit('Requested restock', 'Sales', request.id, `${quantity} of ${productId} requested from Inventory.`);
  return request;
}

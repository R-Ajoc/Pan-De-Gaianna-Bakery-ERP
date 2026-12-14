// Inventory ingredient ledger: the shared, persisted ingredient stock that connects
// Operations (production uses ingredients), Purchasing (received orders add stock and
// low stock creates alerts) and Inventory's Ingredient Stock page.
import { getIdMap, integrationAvailable } from './id-map.js';
import { convert, normalizeUnit } from './units.js';
import { seedAlerts } from '../../shared/components/purchasing/sample-purchasing.js';
import { demoManager } from '../../shared/components/purchasing/procurement-store.js';
import { createPlanningSeed } from '../../modules/operations/data/planning-seed.js';
import { recordAudit } from '../../core/api/audit.js';

export const ledgerKey = 'pdg.inventory.ingredient-ledger.v1';
export const alertsKey = 'gis_inventory_alerts'; // read by Purchasing → Requisitions

// Starting stock: the figures Inventory's Ingredient Stock and Ingredients Database pages showed as static rows.
const seedItems = [
  { id: 'ING-001', name: 'Bread flour', unit: 'kg', onHand: 15.0, capacity: 50, reorderLevel: 23.0, location: 'Dry storage · Bin A1', category: 'Dry', supplier: 'Manila Mills Co.' },
  { id: 'ING-004', name: 'Unsalted butter', unit: 'kg', onHand: 1.0, capacity: 15, reorderLevel: 3.5, location: 'Cold chiller · Rack 2', category: 'Dairy', supplier: 'Golden Dairy Supply' },
  { id: 'ING-007', name: 'Instant dry yeast', unit: 'kg', onHand: 0.8, capacity: 5, reorderLevel: 1.2, location: 'Dry storage · Shelf B3', category: 'Leavening', supplier: "Baker's Choice PH" },
  { id: 'ING-002', name: 'Refined white sugar', unit: 'kg', onHand: 34.5, capacity: 40, reorderLevel: 12.0, location: 'Dry storage · Bin A4', category: 'Sweetener', supplier: 'Luzon Pantry Trade' },
  { id: 'ING-005', name: 'Evaporated milk', unit: 'L', onHand: 28.0, capacity: 36, reorderLevel: 10.0, location: 'Pantry · Shelf C1', category: 'Dairy', supplier: 'Golden Dairy Supply' },
  { id: 'ING-009', name: 'Grated cheddar cheese', unit: 'kg', onHand: 11.5, capacity: 16, reorderLevel: 4.0, location: 'Cold chiller · Rack 1', category: 'Dairy', supplier: null },
  { id: 'ING-011', name: 'Desiccated coconut', unit: 'kg', onHand: 1.5, capacity: 12, reorderLevel: 4.0, location: 'Dry storage · Bin C2', category: 'Dry', supplier: 'Luzon Pantry Trade' },
];

const round = value => Number(value.toFixed(3));
// Timestamps in Philippine time (+08:00), the format Purchasing's own records use.
const manilaIso = (date = new Date()) => `${new Date(date.getTime() + 8 * 3600e3).toISOString().slice(0, 19)}+08:00`;
const storage = () => globalThis.localStorage || null;

export function readLedger() {
  const raw = storage()?.getItem(ledgerKey);
  if (raw) {
    try {
      const saved = JSON.parse(raw);
      if (saved?.version === 1 && saved.items && Array.isArray(saved.movements)) {
        // Ledgers saved before every recipe ingredient was tracked get the missing ones once.
        if (!saved.recipeIngredientsTracked) addRecipeIngredients(saved);
        return saved;
      }
    } catch { /* fall through to seed */ }
  }
  const ledger = { version: 1, alertFlow: 2, items: Object.fromEntries(seedItems.map(item => [item.id, { ...item }])), movements: [], openAlerts: {} };
  addRecipeIngredients(ledger);
  return ledger;
}

// Inventory tracks every ingredient an Operations recipe uses. Ingredients Inventory had no figures for
// start at the quantity Operations' own planning data used (modules/operations/data/planning-seed.js),
// so behaviour is unchanged; they have no minimum level until Inventory sets one.
function addRecipeIngredients(ledger) {
  const idMap = getIdMap();
  if (!idMap) return; // no backend: Operations keeps its own figures
  for (const material of createPlanningSeed().rawMaterials) {
    const id = idMap.ingredient.operations?.[`${material.name}|${material.unit}`] || idMap.ingredientByName[material.name.toLowerCase()];
    if (!id || (ledger.items[id] && !ledger.items[id].fromOperationsPlanning)) continue;
    const unit = idMap.ingredients[id]?.unit || normalizeUnit(material.unit);
    const quantity = convert(material.quantity, material.unit, unit);
    if (quantity == null) continue; // e.g. water listed in grams: different unit family
    const item = ledger.items[id] ||= { id, name: idMap.ingredients[id]?.name || material.name, unit, onHand: 0, capacity: null, reorderLevel: null,
      location: 'Not set', category: 'Other', supplier: null, fromOperationsPlanning: true };
    item.onHand = round(item.onHand + quantity);
  }
  for (const item of Object.values(ledger.items)) delete item.fromOperationsPlanning;
  ledger.recipeIngredientsTracked = true;
}

function writeLedger(ledger) {
  storage()?.setItem(ledgerKey, JSON.stringify(ledger));
}

// Ingredients Database: add or edit an ingredient Inventory tracks (stock is kept as it is).
export function saveIngredient({ id, name, unit, reorderLevel, supplier, category, location }) {
  const ledger = readLedger();
  const current = ledger.items[id];
  ledger.items[id] = {
    ...(current || { id, onHand: 0, capacity: null }),
    name, unit, reorderLevel, supplier: supplier || null,
    category: category || current?.category || 'Dry', location: location || current?.location || 'Dry storage',
  };
  syncAlerts(ledger);
  writeLedger(ledger);
  return ledger.items[id];
}

// Ingredients Database: stop tracking an ingredient. Its movement history is kept.
export function removeIngredient(id) {
  const ledger = readLedger();
  delete ledger.items[id];
  delete ledger.openAlerts[id];
  writeLedger(ledger);
}

// The canonical ingredient ID for a name (from the database's crosswalk), or null.
export function ingredientIdForName(name) {
  return getIdMap()?.ingredientByName[String(name).trim().toLowerCase()] || null;
}

// Ingredient IDs used by Operations recipes (from the crosswalk).
export function ingredientIdsInRecipes() {
  return new Set(Object.values(getIdMap()?.ingredient.operations || {}));
}

// healthy | low (at or below reorder level) | critical (at or below half the reorder level)
export function stockStatus(item) {
  if (item.reorderLevel == null) return 'healthy';
  if (item.onHand <= item.reorderLevel / 2) return 'critical';
  if (item.onHand <= item.reorderLevel) return 'low';
  return 'healthy';
}

// Applies stock movements once each (keyed by reference + ingredient) and refreshes Purchasing alerts.
// lines: [{ ingredientId, name, unit, quantity, direction: 'in' | 'out' }] with quantity in `unit`.
function applyMovements(lines, { source, reference, at = manilaIso() }) {
  const ledger = readLedger();
  const applied = [], skipped = [];
  for (const line of lines) {
    const id = `${reference}|${line.ingredientId}|${line.direction}`;
    if (ledger.movements.some(movement => movement.id === id)) continue;
    let item = ledger.items[line.ingredientId];
    if (!item && line.direction === 'in') {
      // Received stock of an ingredient Inventory did not track yet: start tracking it.
      item = ledger.items[line.ingredientId] = { id: line.ingredientId, name: line.name, unit: normalizeUnit(line.unit), onHand: 0, capacity: null, reorderLevel: null, location: 'Receiving' };
    }
    if (!item) { skipped.push({ ...line, reason: 'not tracked by Inventory' }); continue; }
    const quantity = convert(line.quantity, line.unit, item.unit);
    if (quantity == null) { skipped.push({ ...line, reason: `cannot convert ${line.unit} to ${item.unit}` }); continue; }
    item.onHand = round(Math.max(0, item.onHand + (line.direction === 'in' ? quantity : -quantity)));
    ledger.movements.push({ id, ingredientId: item.id, direction: line.direction, quantity: round(quantity), unit: item.unit, balanceAfter: item.onHand, source, reference, at });
    applied.push({ ...line, ingredientId: item.id, quantity: round(quantity), unit: item.unit });
  }
  syncAlerts(ledger);
  writeLedger(ledger);
  if (skipped.length) console.info(`[integration] ${source} ${reference}: not applied to Inventory`, skipped);
  return { applied, skipped };
}

// Creates one Purchasing alert per low-stock episode; restocking above the reorder level ends the episode.
// Inventory decides when to tell Purchasing (Reorder Alert → "Send to Purchasing"). This only keeps the
// bookkeeping: an item restocked above its reorder level closes its episode, so the next time it runs low
// it is "Ready to send" again. It also makes sure Purchasing's own demo alerts exist.
function syncAlerts(ledger) {
  const store = storage();
  if (!store) return;
  if (ledger.alertFlow !== 2) migrateAutomaticAlerts(ledger, store);
  for (const item of Object.values(ledger.items)) {
    if (stockStatus(item) === 'healthy') delete ledger.openAlerts[item.id];
  }
  if (store.getItem(alertsKey) === null) store.setItem(alertsKey, JSON.stringify(structuredClone(seedAlerts)));
}

// One-time cleanup for data saved before "Send to Purchasing" existed: the previous version sent plain
// alerts by itself (and linked items to Purchasing's sample alerts). Unless a requisition was already made
// from them, those links are cleared so the items are "Ready to send", and the self-sent alerts are removed
// so Purchasing does not see them twice. Purchasing's own sample alerts are kept.
function migrateAutomaticAlerts(ledger, store) {
  let alerts;
  try { alerts = JSON.parse(store.getItem(alertsKey)); } catch { alerts = null; }
  const procurement = (() => { try { return JSON.parse(store.getItem(`gis_purchasing_${demoManager.branchId}`)); } catch { return null; } })();
  const usedAlertIds = new Set((procurement?.requisitions || []).map(requisition => requisition.alertId).filter(Boolean));
  if (Array.isArray(alerts)) {
    const selfSent = alert => /^INV-ALERT-\d+$/.test(alert.id) && alert.origin === 'inventory_reorder' && alert.autoRequisition !== true && !usedAlertIds.has(alert.id);
    const kept = alerts.filter(alert => !selfSent(alert));
    if (kept.length !== alerts.length) store.setItem(alertsKey, JSON.stringify(kept));
    alerts = kept;
  }
  for (const [itemId, alertId] of Object.entries(ledger.openAlerts)) {
    const alert = Array.isArray(alerts) ? alerts.find(item => item.id === alertId) : null;
    if (!usedAlertIds.has(alertId) && alert?.autoRequisition !== true) delete ledger.openAlerts[itemId];
  }
  ledger.alertFlow = 2;
}

// Low or critical items that have not been sent to Purchasing in this low-stock episode.
export function readyToSend(ledger = readLedger()) {
  return Object.values(ledger.items).filter(item => stockStatus(item) !== 'healthy' && !ledger.openAlerts[item.id]);
}

// Reorder Alert → "Send to Purchasing": publishes one alert per item, marked for automatic requisitions,
// so Purchasing → Requisitions creates them in the Requisition Register (requisitions.js,
// createInventoryRequisitions). itemIds: the items to send; omit to send every ready item.
export function sendToPurchasing(itemIds = null) {
  const store = storage();
  if (!store) return [];
  const ledger = readLedger();
  syncAlerts(ledger);
  let alerts;
  try { alerts = JSON.parse(store.getItem(alertsKey)); } catch { alerts = null; }
  if (!Array.isArray(alerts)) alerts = structuredClone(seedAlerts);
  let number = Math.max(0, ...alerts.map(alert => Number(/^INV-ALERT-(\d+)$/.exec(alert.id)?.[1]) || 0));
  const sent = [];
  for (const item of readyToSend(ledger)) {
    if (itemIds && !itemIds.includes(item.id)) continue;
    const status = stockStatus(item);
    number += 1;
    const alert = {
      id: `INV-ALERT-${String(number).padStart(3, '0')}`,
      branchId: demoManager.branchId,
      branchName: demoManager.branchName,
      sourceType: 'low_stock',
      origin: 'inventory_reorder',
      autoRequisition: true,
      itemId: item.id,
      itemName: item.name,
      currentStock: item.onHand,
      reorderLevel: item.reorderLevel,
      suggestedQty: Math.max(1, Math.ceil((item.capacity ?? item.reorderLevel * 2) - item.onHand)),
      unit: item.unit,
      message: `${status === 'critical' ? 'Critical' : 'Low'} stock: ${item.onHand} ${item.unit} on hand, reorder level ${item.reorderLevel} ${item.unit}.`,
      createdAt: manilaIso(),
    };
    alerts.push(alert);
    ledger.openAlerts[item.id] = alert.id;
    sent.push(alert);
    recordAudit('Sent to Purchasing', 'Inventory', alert.id, `${item.name}: ${alert.suggestedQty} ${item.unit} requested. ${alert.message}`);
  }
  if (sent.length) {
    store.setItem(alertsKey, JSON.stringify(alerts));
    writeLedger(ledger);
  }
  return sent;
}

// Makes sure the ledger and the alerts exist (first visit after a reset).
export function ensureLedger() {
  if (!storage()) return readLedger();
  const ledger = readLedger();
  syncAlerts(ledger);
  writeLedger(ledger);
  return ledger;
}

// Runs an integration step right away; a failure is logged and never breaks the calling module.
function runNow(label, task) {
  if (!integrationAvailable()) return;
  try { task(getIdMap()); } catch (error) { console.warn(`[integration] ${label} failed`, error); }
}
const operationsIngredientId = (idMap, name, unit) =>
  idMap?.ingredient.operations?.[`${name}|${unit}`] || idMap?.ingredientByName[String(name).toLowerCase()];

// Real Inventory stock of an Operations ingredient, in the unit Operations asked for.
// null when Inventory does not track it (Operations then uses its own planning figures).
export function trackedStock(name, unit) {
  if (!integrationAvailable()) return null;
  const id = operationsIngredientId(getIdMap(), name, unit);
  const item = id && readLedger().items[id];
  if (!item) return null;
  return convert(item.onHand, item.unit, unit);
}

// Operations started a batch: deduct the ingredients it used (record from batch-inventory-adapter.processBatch).
export function recordProductionUsage(record) {
  runNow('production usage', idMap => {
    if (!idMap) return;
    const lines = record.materials.filter(line => line.deductedNow > 0).map(line => ({
      ingredientId: operationsIngredientId(idMap, line.name, line.unit),
      name: line.name, unit: line.unit, quantity: line.deductedNow, direction: 'out',
    })).filter(line => line.ingredientId);
    applyMovements(lines, { source: 'Operations batch', reference: record.reference, at: record.processedAt });
    recordAudit('Started batch', 'Operations', record.orderReference, `${record.batchReference}: ingredients deducted from Inventory (${lines.length} tracked).`);
  });
}

// Inventory received unused or cancelled-batch materials back from Operations.
// lines: [{ name, unit, quantity }] in Operations units.
export function recordMaterialReturn(lines, reference) {
  runNow('material return', idMap => {
    if (!idMap) return;
    applyMovements(lines.filter(line => line.quantity > 0).map(line => ({
      ingredientId: operationsIngredientId(idMap, line.name, line.unit),
      name: line.name, unit: line.unit, quantity: line.quantity, direction: 'in',
    })).filter(line => line.ingredientId), { source: 'Operations return', reference });
    recordAudit('Returned materials', 'Inventory', reference, 'Unused ingredients from Operations added back to stock.');
  });
}

// Purchasing confirmed a purchase order as received: add the goods to Inventory.
export function recordPurchaseReceipt(order) {
  runNow('purchase receipt', idMap => {
    if (!idMap || !Array.isArray(order.items)) return;
    const lines = order.items.map(item => ({
      ingredientId: idMap.ingredientByName[String(item.name).toLowerCase()],
      name: item.name, unit: item.unit, quantity: Number(item.qty), direction: 'in',
    }));
    const unknown = lines.filter(line => !line.ingredientId);
    if (unknown.length) console.info(`[integration] ${order.id}: no Inventory ingredient for`, unknown.map(line => line.name));
    applyMovements(lines.filter(line => line.ingredientId && line.quantity > 0), { source: 'Purchasing receipt', reference: order.id });
    recordAudit('Received purchase order', 'Purchasing', order.id, `${order.vendorName || 'Vendor'}: ${order.items.map(item => `${item.qty} ${item.unit} ${item.name}`).join(', ')} added to Inventory.`);
  });
}

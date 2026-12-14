// Operations hand-offs answered on the owning department's own pages (instead of the Operations
// mock receiving desk): Inventory receipts on Batch Deduction, shortage reports in Purchasing.
import { readHandoffs } from '../../modules/operations/data/handoff-store.js';
import { readReceiverState } from '../../modules/operations/data/mock-receiver-state.js';
import { receiveHandoff, receiveCancelledMaterials } from '../../modules/operations/data/mock-receiver.js';
import { getProductionOrders } from '../../modules/operations/data/production-orders-store.js';
import { demoManager } from '../../shared/components/purchasing/procurement-store.js';
import { seedAlerts } from '../../shared/components/purchasing/sample-purchasing.js';
import { alertsKey } from './inventory-ledger.js';
import { getIdMap } from './id-map.js';
import { convert, normalizeUnit } from './units.js';
import { recordAudit } from '../../core/api/audit.js';

const INVENTORY_KINDS = ['production-report', 'finished-goods', 'unused-return', 'material-request'];
const LABEL = {
  'production-report': 'Production report',
  'finished-goods': 'Finished goods',
  'unused-return': 'Unused materials returned',
  'material-request': 'Material request',
};
const ACTION = { 'production-report': 'acknowledge', 'finished-goods': 'acknowledge', 'unused-return': 'acknowledge', 'material-request': 'issue' };

// ---------- Inventory ----------

// Submissions waiting for Inventory, oldest first. A finished-goods receipt is only offered once its
// production report is acknowledged (the same rule the receiving desk enforces).
export function inventoryInbox() {
  const state = readReceiverState();
  const submissions = readHandoffs()
    .filter((h) => h.destination === 'Inventory' && INVENTORY_KINDS.includes(h.kind) && !state.responses[h.reference])
    .map((h) => ({ kind: h.kind, label: LABEL[h.kind], reference: h.reference, source: h.source, payload: h.payload, submittedAt: h.submittedAt }));
  const returns = getProductionOrders()
    .filter((order) => state.decisions[order.reference]?.status === 'Awaiting return')
    .map((order) => ({ kind: 'cancelled-return', label: 'Cancelled batch return', reference: order.reference, source: order.reference, payload: { order: order.reference, product: order.product } }));
  return [...submissions, ...returns];
}

export function answerInventory(item) {
  if (item.kind === 'cancelled-return') return receiveCancelledMaterials(item.reference);
  return receiveHandoff(item.reference, ACTION[item.kind]);
}

// One line describing what was submitted.
export function describeSubmission(item) {
  const p = item.payload || {};
  if (item.kind === 'production-report') return `${p.order} · ${p.product}: ${p.actual} made, ${p.accepted} accepted, ${p.defective} defective`;
  if (item.kind === 'finished-goods') return `${p.order} · ${p.quantity} ${p.unit} ${p.product} for the shelf`;
  if (item.kind === 'unused-return') return `${p.order} · ${(p.materials || []).map((m) => `${m.quantity} ${m.unit} ${m.name}`).join(', ') || 'materials'}`;
  if (item.kind === 'material-request') return `${p.order} · ingredients for the batch`;
  return `${p.order} · ${p.product || ''}`;
}

// ---------- Purchasing ----------

const shortageAlertId = (reference, index) => `OPS-${reference}-${index + 1}`;
// Purchasing shows the first 10 characters of createdAt as the date, so store Philippine time.
const manilaIso = (value) => `${new Date(new Date(value).getTime() + 8 * 3600e3).toISOString().slice(0, 19)}+08:00`;

// Every Operations shortage report becomes Purchasing alerts (one per ingredient) in
// Requisitions → "Inventory & Baker Alerts". Idempotent.
export function syncShortagesToPurchasing() {
  const store = globalThis.localStorage;
  if (!store) return 0;
  const state = readReceiverState();
  let alerts;
  try { alerts = JSON.parse(store.getItem(alertsKey)); } catch { alerts = null; }
  if (!Array.isArray(alerts)) alerts = structuredClone(seedAlerts);
  const idMap = getIdMap();
  let added = 0;
  for (const h of readHandoffs().filter((x) => x.kind === 'purchasing-shortage')) {
    if (state.responses[h.reference]?.decision === 'Rejected' || state.replenishments[h.reference]) continue;
    (h.payload.shortages || []).forEach((line, index) => {
      const id = shortageAlertId(h.reference, index);
      if (alerts.some((a) => a.id === id)) return;
      // Purchasing buys in kg / L / dozen: convert small recipe units.
      const unit = { g: 'kg', mL: 'L', pcs: 'dozen' }[normalizeUnit(line.unit)] || normalizeUnit(line.unit);
      const qty = convert(line.shortage, line.unit, unit) ?? line.shortage;
      alerts.push({
        id, branchId: demoManager.branchId, branchName: demoManager.branchName,
        sourceType: 'baker_feedback', origin: 'operations_shortage', operationsReference: h.reference,
        itemId: idMap?.ingredient.operations?.[`${line.name}|${line.unit}`] || undefined,
        itemName: line.name, currentStock: null, reorderLevel: null,
        suggestedQty: Math.ceil(qty * 100) / 100, unit,
        message: `Operations shortage for plan ${h.payload.plan}${h.payload.orderReferences?.length ? ` (${h.payload.orderReferences.join(', ')})` : ''}: ${line.shortage} ${line.unit} short.`,
        createdAt: manilaIso(h.submittedAt || Date.now()),
      });
      added += 1;
      recordAudit('Sent shortage to Purchasing', 'Operations', h.reference, `${line.name}: ${line.shortage} ${line.unit} short for plan ${h.payload.plan}.`);
    });
  }
  if (added || store.getItem(alertsKey) === null) store.setItem(alertsKey, JSON.stringify(alerts));
  return added;
}

const operationsReferenceOf = (alertId) => /^OPS-(.+)-\d+$/.exec(String(alertId || ''))?.[1] || null;

// Purchasing created a requisition from a shortage alert → Operations sees "Purchase arranged".
export function markShortageArranged(alertId) {
  const reference = operationsReferenceOf(alertId);
  if (!reference) return;
  try { receiveHandoff(reference, 'purchase'); } catch (error) { console.warn('[integration] shortage status not updated', error); }
}

// Purchasing received the PO for that requisition → Operations sees "Replenishment received".
export function markShortageDelivered(order, requisitions) {
  const requisition = requisitions.find((r) => r.id === order.requisitionId);
  const reference = operationsReferenceOf(requisition?.alertId);
  if (!reference) return;
  try { receiveHandoff(reference, 'replenish'); } catch (error) { console.warn('[integration] shortage delivery not recorded', error); }
}

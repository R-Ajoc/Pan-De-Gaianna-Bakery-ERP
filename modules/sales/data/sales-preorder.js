import { businessDate, isValidSalesData } from './sales-model.js';
import { currentCashier } from './sales-seed.js';
import { saveSalesData, salesStorageNotice } from './sales-store.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { integrationAvailable } from '../../../integration/services/id-map.js';

// Integration: a confirmed pre-order asks Operations to bake its items for the pickup date.
// Loaded lazily so Sales does not load Operations code unless the backend is running.
function notifyOperations(preOrder, catalog) {
  if (!integrationAvailable()) return;
  import('../../../integration/services/restock-requests.js')
    .then(m => m.sendPreOrderToOperations(preOrder, catalog))
    .catch(error => console.warn('[integration] pre-order not sent to Operations', error));
}
import { calculatePreOrderPayment, normalizeCustomer, normalizePreOrderItems, parsePickupSchedule, PreOrderValidationError } from '../pre-orders/pre-order-model.js';

export class PreOrderConfirmationError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'PreOrderConfirmationError'; this.code = code; this.details = details; }
}
function token() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replaceAll('-', '').toUpperCase();
  if (globalThis.crypto?.getRandomValues) return [...crypto.getRandomValues(new Uint8Array(16))].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  throw new PreOrderConfirmationError('IDENTIFIERS_UNAVAILABLE', 'Secure record identifiers are unavailable.');
}
function uniqueId(prefix, used) {
  for (let i = 0; i < 10; i++) { const id = `${prefix}_${token()}`; if (!used.has(id)) { used.add(id); return id; } }
  throw new PreOrderConfirmationError('IDENTIFIERS_UNAVAILABLE', 'A unique record ID could not be generated.');
}
function uniqueRef(prefix, date, used) {
  for (let i = 0; i < 10; i++) { const ref = `${prefix}-${date.replaceAll('-', '')}-${token().slice(0, 12)}`; if (!used.has(ref)) { used.add(ref); return ref; } }
  throw new PreOrderConfirmationError('IDENTIFIERS_UNAVAILABLE', 'A unique reference could not be generated.');
}
function sets(data) {
  return {
    ids: new Set([...data.transactions, ...data.preOrders, ...data.payments, ...data.stockMovements].map(x => x.id).filter(Boolean)),
    refs: new Set([...data.transactions.flatMap(x => [x.reference, x.receiptReference]), ...data.preOrders.flatMap(x => [x.reference, x.acknowledgmentReference]), ...data.payments.map(x => x.reference)].filter(Boolean)),
  };
}
function validate(request, products, now) {
  const customer = normalizeCustomer({ ...(request.customer || request), notes: request.notes ?? request.customer?.notes ?? '' });
  const pickup = parsePickupSchedule(request.pickupDate, request.pickupTime, now);
  const order = normalizePreOrderItems(request.items, products);
  const byId = new Map(products.map(product => [product.productId, product]));
  const changed = request.items.filter(item => item.unitPriceCentavos !== undefined
    && byId.get(item.productId)?.priceCentavos !== item.unitPriceCentavos);
  if (changed.length) throw new PreOrderConfirmationError('PRICE_CHANGED', 'Current product prices changed. Review the updated order and payment again.', { priceChanges: changed.map(item => ({ productId: item.productId, currentPriceCentavos: byId.get(item.productId)?.priceCentavos })) });
  const payment = calculatePreOrderPayment(order.totalCentavos, request.amountPaidCentavos, request.cashTenderedCentavos);
  return { customer, pickup, order, payment };
}
function fingerprint(payload) { return JSON.stringify(payload); }

export function confirmPreOrder(request) {
  if (!request || typeof request.requestId !== 'string' || !/^POR-[A-F0-9]{32}$/.test(request.requestId)) throw new PreOrderConfirmationError('REQUEST_ID_INVALID', 'This confirmation session is invalid. Review the order and try again.');
  const now = request.now ? new Date(request.now) : new Date();
  if (Number.isNaN(now.getTime())) throw new PreOrderConfirmationError('TIME_INVALID', 'Current time could not be verified.');
  let snapshot;
  try { snapshot = getPosSnapshot(); } catch (error) { throw new PreOrderConfirmationError('STORAGE_UNAVAILABLE', error.message); }
  if (salesStorageNotice) throw new PreOrderConfirmationError('STORAGE_UNAVAILABLE', salesStorageNotice);
  const data = snapshot.salesData;
  let checked;
  try { checked = validate(request, snapshot.products, now); }
  catch (error) { if (error instanceof PreOrderValidationError) throw new PreOrderConfirmationError(error.code, error.message, error.details); throw error; }
  const canonical = { ...checked.customer, ...checked.pickup, items: checked.order.items.map(({ productId, quantity, unitPriceCentavos }) => ({ productId, quantity, unitPriceCentavos })), amountPaidCentavos: checked.payment.amountPaidCentavos, cashTenderedCentavos: checked.payment.cashTenderedCentavos };
  const requestFingerprint = fingerprint(canonical);
  const prior = data.preOrders.find(order => order.requestId === request.requestId);
  if (prior) {
    if (prior.requestFingerprint !== requestFingerprint) throw new PreOrderConfirmationError('IDEMPOTENCY_CONFLICT', 'This request ID was already used for a different pre-order. Start a new order.');
    const payment = data.payments.find(item => item.reference === prior.depositPaymentReference);
    if (!payment) throw new PreOrderConfirmationError('RECORDS_INCONSISTENT', 'The saved pre-order is missing its deposit payment. Contact the system administrator.');
    return { preOrder: prior, payment, duplicate: true };
  }
  const { ids, refs } = sets(data); const date = businessDate(now); const stamp = now.toISOString();
  const reference = uniqueRef('PRE', date, refs);
  const paymentReference = uniqueRef('PAY', date, refs);
  const acknowledgmentReference = uniqueRef('ACK', date, refs);
  const actor = currentCashier();
  const cashier = { id: actor.id, displayName: actor.fullName };
  const preOrder = {
    id: uniqueId('pre', ids), reference, requestId: request.requestId, requestFingerprint,
    customer: checked.customer.customer, notes: checked.customer.notes,
    createdAt: stamp, businessDate: date, pickupAt: checked.pickup.pickupAt, pickupDate: checked.pickup.pickupDate, pickupTime: checked.pickup.pickupTime,
    cashier, items: checked.order.items, itemCount: checked.order.itemCount, totalCentavos: checked.order.totalCentavos,
    downPaymentPercent: checked.payment.downPaymentPercent, minimumDownPaymentCentavos: checked.payment.minimumDownPaymentCentavos,
    amountPaidCentavos: checked.payment.amountPaidCentavos, downPaymentCentavos: checked.payment.amountPaidCentavos,
    remainingBalanceCentavos: checked.payment.remainingBalanceCentavos, paymentReferences: [paymentReference],
    depositPaymentReference: paymentReference, acknowledgmentReference, status: 'confirmed', fulfillmentStatus: 'pending',
  };
  const payment = { id: uniqueId('pay', ids), reference: paymentReference, preOrderReference: reference, purpose: 'pre-order-deposit',
    acknowledgmentReference, method: 'cash', status: 'paid', amountAppliedCentavos: checked.payment.amountPaidCentavos,
    cashTenderedCentavos: checked.payment.cashTenderedCentavos, changeCentavos: checked.payment.changeCentavos, paidAt: stamp, cashier };
  const next = structuredClone(data); next.preOrders.push(preOrder); next.payments.push(payment);
  if (!isValidSalesData(next)) throw new PreOrderConfirmationError('DATA_VALIDATION_FAILED', 'The pre-order failed Sales data validation and was not saved.');
  try { saveSalesData(next); } catch (error) { throw new PreOrderConfirmationError('STORAGE_WRITE_FAILED', error.message || 'The pre-order could not be saved. Your draft is available for retry.'); }
  notifyOperations(preOrder, snapshot.products);
  return { preOrder, payment, duplicate: false };
}

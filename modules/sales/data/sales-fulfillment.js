import { businessDate, isValidSalesData } from './sales-model.js';
import { currentCashier } from './sales-seed.js';
import { saveSalesData, salesStorageNotice } from './sales-store.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { parseCashCentavos } from '../pos/payment-model.js';

export class PreOrderFulfillmentError extends Error {
  constructor(code, message) { super(message); this.name = 'PreOrderFulfillmentError'; this.code = code; }
}

function token() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replaceAll('-', '').toUpperCase();
  if (globalThis.crypto?.getRandomValues) return [...crypto.getRandomValues(new Uint8Array(16))].map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase();
  throw new PreOrderFulfillmentError('IDENTIFIERS_UNAVAILABLE', 'Secure record identifiers are unavailable.');
}

function uniqueId(prefix, used) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const id = `${prefix}_${token()}`;
    if (!used.has(id)) { used.add(id); return id; }
  }
  throw new PreOrderFulfillmentError('IDENTIFIERS_UNAVAILABLE', 'A unique record ID could not be generated.');
}

function uniqueReference(prefix, date, used) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const reference = `${prefix}-${date.replaceAll('-', '')}-${token().slice(0, 12)}`;
    if (!used.has(reference)) { used.add(reference); return reference; }
  }
  throw new PreOrderFulfillmentError('IDENTIFIERS_UNAVAILABLE', 'A unique reference could not be generated.');
}

function recordSets(data) {
  return {
    ids: new Set([...data.transactions, ...data.preOrders, ...data.payments, ...data.stockMovements].map(record => record.id).filter(Boolean)),
    references: new Set([
      ...data.transactions.flatMap(record => [record.reference, record.receiptReference]),
      ...data.preOrders.flatMap(record => [record.reference, record.acknowledgmentReference, record.finalReceiptReference]),
      ...data.payments.map(record => record.reference),
    ].filter(Boolean)),
  };
}

function freshSnapshot() {
  try {
    const snapshot = getPosSnapshot();
    if (salesStorageNotice) throw new Error(salesStorageNotice);
    return snapshot;
  } catch (error) {
    throw new PreOrderFulfillmentError('STORAGE_UNAVAILABLE', error.message || 'Sales stock data is unavailable.');
  }
}

function findOrder(data, reference) {
  const order = data.preOrders.find(record => record.reference === reference && record.id);
  if (!order) throw new PreOrderFulfillmentError('PREORDER_NOT_FOUND', 'The saved pre-order could not be found.');
  return order;
}

function persist(data, failureMessage) {
  if (!isValidSalesData(data)) throw new PreOrderFulfillmentError('DATA_VALIDATION_FAILED', 'The fulfillment update failed Sales data validation and was not saved.');
  try { saveSalesData(data); }
  catch (error) { throw new PreOrderFulfillmentError('STORAGE_WRITE_FAILED', error.message || failureMessage); }
}

export function markPreOrderReady(reference, now = new Date()) {
  if (typeof reference !== 'string' || !reference) throw new PreOrderFulfillmentError('PREORDER_REFERENCE_INVALID', 'A valid pre-order reference is required.');
  const snapshot = freshSnapshot();
  const order = findOrder(snapshot.salesData, reference);
  if (order.status !== 'confirmed') throw new PreOrderFulfillmentError('STATUS_INVALID', 'Only a confirmed pre-order can be marked ready.');
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new PreOrderFulfillmentError('TIME_INVALID', 'The readiness time could not be verified.');

  const next = structuredClone(snapshot.salesData);
  const updated = next.preOrders.find(record => record.reference === reference);
  updated.status = 'ready';
  updated.readyAt = now.toISOString();
  const actor = currentCashier();
  updated.readyBy = { id: actor.id, displayName: actor.fullName };
  persist(next, 'The pre-order readiness update could not be saved.');
  return updated;
}

export function collectPreOrder({ reference, cashTenderedCentavos = 0, now = new Date() } = {}) {
  if (typeof reference !== 'string' || !reference) throw new PreOrderFulfillmentError('PREORDER_REFERENCE_INVALID', 'A valid pre-order reference is required.');
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new PreOrderFulfillmentError('TIME_INVALID', 'The collection time could not be verified.');

  const snapshot = freshSnapshot();
  const data = snapshot.salesData;
  const order = findOrder(data, reference);
  if (order.status === 'collected') throw new PreOrderFulfillmentError('ALREADY_COLLECTED', 'This pre-order has already been collected and completed.');
  if (order.status !== 'ready') throw new PreOrderFulfillmentError('NOT_READY', 'Only a ready pre-order can be collected.');

  for (const item of order.items) {
    const activeProduct = snapshot.products.find(record => record.productId === item.productId);
    const historicalProduct = snapshot.historicalProducts.find(record => record.productId === item.productId);
    const product = activeProduct || historicalProduct;
    const available = activeProduct
      ? snapshot.availabilityById.get(item.productId)
      : snapshot.historicalAvailabilityById.get(item.productId);
    if (!product || !Number.isSafeInteger(available) || available < item.quantity) {
      throw new PreOrderFulfillmentError('INSUFFICIENT_STOCK', `Insufficient recorded demo stock for the original product ${item.productName}. No payment or fulfillment was recorded.`);
    }
  }

  const balanceCentavos = order.remainingBalanceCentavos;
  let cash = { valid: true, centavos: 0 };
  if (balanceCentavos > 0) {
    cash = typeof cashTenderedCentavos === 'number'
      ? { valid: Number.isSafeInteger(cashTenderedCentavos) && cashTenderedCentavos >= 0, centavos: cashTenderedCentavos }
      : parseCashCentavos(cashTenderedCentavos);
    if (!cash.valid || cash.centavos < balanceCentavos) {
      throw new PreOrderFulfillmentError('CASH_INSUFFICIENT', `Cash tendered must cover the remaining balance of ${balanceCentavos} centavos.`);
    }
  }

  const { ids, references } = recordSets(data);
  const date = businessDate(now);
  const stamp = now.toISOString();
  const saleReference = uniqueReference('SAL', date, references);
  const receiptReference = uniqueReference('RCP', date, references);
  const balancePaymentReference = balanceCentavos > 0 ? uniqueReference('PAY', date, references) : null;
  const actor = currentCashier();
  const cashier = { id: actor.id, displayName: actor.fullName };
  const transaction = {
    id: uniqueId('sale', ids), reference: saleReference, type: 'pre-order-fulfillment',
    status: 'completed', createdAt: stamp, businessDate: date, cashier,
    preOrderReference: order.reference, receiptReference,
    paymentReference: balancePaymentReference || order.depositPaymentReference,
    paymentReferences: balancePaymentReference
      ? [order.depositPaymentReference, balancePaymentReference]
      : [order.depositPaymentReference],
    items: structuredClone(order.items), itemCount: order.itemCount,
    subtotalCentavos: order.totalCentavos, totalCentavos: order.totalCentavos,
  };
  const next = structuredClone(data);
  next.transactions.push(transaction);

  if (balancePaymentReference) {
    next.payments.push({
      id: uniqueId('pay', ids), reference: balancePaymentReference,
      transactionReference: saleReference, preOrderReference: order.reference,
      purpose: 'pre-order-balance', method: 'cash', status: 'paid',
      amountAppliedCentavos: balanceCentavos, cashTenderedCentavos: cash.centavos,
      changeCentavos: cash.centavos - balanceCentavos, paidAt: stamp, cashier,
    });
  }

  for (const item of order.items) {
    next.stockMovements.push({
      id: uniqueId('stock', ids), productId: item.productId, quantity: item.quantity,
      direction: 'out', movementType: 'pre-order-fulfillment',
      transactionReference: saleReference, preOrderReference: order.reference,
      occurredAt: stamp, cashier,
    });
  }

  const updated = next.preOrders.find(record => record.reference === order.reference);
  updated.status = 'collected';
  updated.fulfillmentStatus = 'complete';
  updated.balancePaidCentavos = balanceCentavos;
  updated.remainingBalanceCentavos = 0;
  updated.collectedAt = stamp;
  updated.collectedBy = cashier;
  updated.saleReference = saleReference;
  updated.finalReceiptReference = receiptReference;

  persist(next, 'The pre-order collection could not be saved.');
  return {
    preOrder: updated,
    transaction,
    payment: balancePaymentReference ? next.payments.find(record => record.reference === balancePaymentReference) : null,
    duplicate: false,
  };
}

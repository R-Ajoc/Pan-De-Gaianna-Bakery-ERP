import { businessDate, isValidSalesData } from './sales-model.js';
import { currentCashier } from './sales-seed.js';
import { saveSalesData, salesStorageNotice } from './sales-store.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { calculateCart, validateCartForPayment } from '../pos/pos-model.js';
import { calculateCashPayment } from '../pos/payment-model.js';
import { recordAudit } from '../../../core/api/audit.js';

export class CheckoutError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'CheckoutError';
    this.code = code;
    this.details = details;
  }
}

function secureToken() {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID().replaceAll('-', '').toUpperCase();
  if (cryptoApi?.getRandomValues) {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
    return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  throw new CheckoutError('IDENTIFIERS_UNAVAILABLE', 'Secure unique identifiers are unavailable in this browser.');
}

export function createCheckoutId() {
  return `CHK-${secureToken()}`;
}

function ensureUniqueId(prefix, existingIds) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = `${prefix}_${secureToken()}`;
    if (!existingIds.has(id)) {
      existingIds.add(id);
      return id;
    }
  }
  throw new CheckoutError('IDENTIFIERS_UNAVAILABLE', 'A unique record ID could not be generated. Try again.');
}

function ensureUniqueReference(prefix, date, existingReferences) {
  const compactDate = date.replaceAll('-', '');
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const reference = `${prefix}-${compactDate}-${secureToken().slice(0, 12)}`;
    if (!existingReferences.has(reference)) return reference;
  }
  throw new CheckoutError('IDENTIFIERS_UNAVAILABLE', 'A unique reference could not be generated. Try again.');
}

function collectIds(data) {
  return new Set([
    ...data.transactions.map(record => record.id).filter(Boolean),
    ...data.payments.map(record => record.id).filter(Boolean),
    ...data.stockMovements.map(record => record.id).filter(Boolean),
  ]);
}

function collectReferences(data) {
  return new Set([
    ...data.transactions.flatMap(record => [record.reference, record.receiptReference].filter(Boolean)),
    ...data.payments.map(record => record.reference).filter(Boolean),
  ]);
}

function fingerprint(items, cashReceivedCentavos) {
  return JSON.stringify({
    items: [...items].map(item => ({ productId: item.productId, quantity: item.quantity, unitPriceCentavos: item.unitPriceCentavos }))
      .sort((a, b) => a.productId.localeCompare(b.productId)),
    cashReceivedCentavos,
  });
}

function findIdempotentResult(data, checkoutId, requestFingerprint) {
  const transaction = data.transactions.find(record => record.checkoutId === checkoutId);
  if (!transaction) return null;
  if (transaction.requestFingerprint !== requestFingerprint) {
    throw new CheckoutError('IDEMPOTENCY_CONFLICT', 'This checkout ID was already used for a different order. Start a new sale.');
  }
  const payment = data.payments.find(record => record.reference === transaction.paymentReference);
  const movements = data.stockMovements.filter(record => record.transactionReference === transaction.reference);
  const movementItemsMatch = transaction.items.every(item => movements.some(movement => movement.productId === item.productId
    && movement.quantity === item.quantity && movement.direction === 'out'));
  if (!payment || payment.transactionReference !== transaction.reference
    || payment.amountAppliedCentavos !== transaction.totalCentavos
    || payment.cashTenderedCentavos - payment.changeCentavos !== transaction.totalCentavos
    || movements.length !== transaction.items.length || !movementItemsMatch || !transaction.receiptReference) {
    throw new CheckoutError('RECORDS_INCONSISTENT', 'The saved sale is missing related payment or stock records. Contact the system administrator before retrying.');
  }
  return { transaction, payment, duplicate: true };
}

function createTransactionRecords({ data, checkoutId, cart, products, cashReceivedCentavos, now }) {
  const date = businessDate(now);
  const idSet = collectIds(data);
  const referenceSet = collectReferences(data);
  const transactionReference = ensureUniqueReference('SAL', date, referenceSet);
  referenceSet.add(transactionReference);
  const paymentReference = ensureUniqueReference('PAY', date, referenceSet);
  referenceSet.add(paymentReference);
  const receiptReference = ensureUniqueReference('RCP', date, referenceSet);
  referenceSet.add(receiptReference);
  const timestamp = now.toISOString();
  const productById = new Map(products.map(product => [product.productId, product]));
  const cartSummary = calculateCart(cart);
  const items = cartSummary.lines.map(line => {
    const product = productById.get(line.productId);
    return {
      productId: product.productId,
      productName: product.name,
      unit: product.unit || null,
      recipeReference: product.recipeReference || null,
      unitPriceCentavos: product.priceCentavos,
      quantity: line.quantity,
      lineSubtotalCentavos: product.priceCentavos * line.quantity,
    };
  });
  const subtotalCentavos = items.reduce((sum, item) => sum + item.lineSubtotalCentavos, 0);
  const cashResult = calculateCashPayment(cashReceivedCentavos, subtotalCentavos);
  if (!cashResult.valid) throw new CheckoutError('PAYMENT_INVALID', cashResult.error, cashResult);
  const actor = currentCashier();
  const cashier = { id: actor.id, displayName: actor.fullName };
  const transaction = {
    id: ensureUniqueId('txn', idSet), reference: transactionReference, checkoutId, requestFingerprint: fingerprint(cart, cashReceivedCentavos),
    type: 'walk-in-sale', status: 'completed', createdAt: timestamp, businessDate: date, cashier,
    items, itemCount: cartSummary.totalQuantity, subtotalCentavos, totalCentavos: subtotalCentavos,
    paymentReference, receiptReference,
  };
  const payment = {
    id: ensureUniqueId('pay', idSet), reference: paymentReference, transactionReference,
    method: 'cash', status: 'paid', amountAppliedCentavos: transaction.totalCentavos,
    cashTenderedCentavos: cashReceivedCentavos, changeCentavos: cashResult.changeCentavos,
    paidAt: timestamp, cashier,
  };
  const stockMovements = items.map(item => ({
    id: ensureUniqueId('mov', idSet), productId: item.productId, quantity: item.quantity,
    direction: 'out', movementType: 'walk-in-sale', transactionReference,
    occurredAt: timestamp, cashier,
  }));
  return { transaction, payment, stockMovements };
}

export function completeWalkInSale({ cart, cashReceivedCentavos, checkoutId, now = new Date() }) {
  if (!Array.isArray(cart)) throw new CheckoutError('CART_INVALID', 'The current order could not be read.');
  if (cart.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
    throw new CheckoutError('CART_INVALID', 'The current order contains an invalid line.');
  }
  if (typeof checkoutId !== 'string' || !/^CHK-[A-F0-9]{32}$/.test(checkoutId)) {
    throw new CheckoutError('CHECKOUT_ID_INVALID', 'This payment session is invalid. Return to the cart and try again.');
  }
  if (!Number.isSafeInteger(cashReceivedCentavos) || cashReceivedCentavos < 0) {
    throw new CheckoutError('PAYMENT_INVALID', 'Enter a valid cash amount.');
  }

  let snapshot;
  try {
    snapshot = getPosSnapshot();
  } catch (error) {
    throw new CheckoutError('STORAGE_UNAVAILABLE', error.message || 'Sales data could not be read. Checkout is blocked.');
  }
  if (salesStorageNotice) throw new CheckoutError('STORAGE_UNAVAILABLE', salesStorageNotice);
  const data = snapshot.salesData;
  const priorFingerprint = fingerprint(cart, cashReceivedCentavos);
  const duplicate = findIdempotentResult(data, checkoutId, priorFingerprint);
  if (duplicate) return duplicate;

  if (!cart.length) throw new CheckoutError('CART_EMPTY', 'Add products before confirming payment.');
  const validation = validateCartForPayment(cart, snapshot.products, snapshot.availabilityById);
  if (validation.errors.length) throw new CheckoutError('STOCK_INVALID', validation.errors.join(' '), validation);
  if (validation.priceChanges.length) throw new CheckoutError('PRICE_CHANGED', 'Current product prices changed. Review the updated order and confirm payment again.', { priceChanges: validation.priceChanges, products: snapshot.products });
  const summary = calculateCart(cart);
  const paymentValidation = calculateCashPayment(cashReceivedCentavos, summary.totalCentavos);
  if (!paymentValidation.valid) throw new CheckoutError('PAYMENT_INVALID', paymentValidation.error, paymentValidation);

  const { transaction, payment, stockMovements } = createTransactionRecords({
    data, checkoutId, cart, products: snapshot.products, cashReceivedCentavos, now,
  });
  const nextData = structuredClone(data);
  nextData.transactions.push(transaction);
  nextData.payments.push(payment);
  nextData.stockMovements.push(...stockMovements);
  if (!isValidSalesData(nextData)) throw new CheckoutError('DATA_VALIDATION_FAILED', 'The completed sale failed Sales data validation and was not saved.');

  try {
    saveSalesData(nextData);
  } catch (error) {
    throw new CheckoutError('STORAGE_WRITE_FAILED', error.message || 'The sale could not be saved. The cart remains available for retry.');
  }
  recordAudit('Completed sale', 'Sales', transaction.reference, `Cash sale of ₱${(transaction.totalCentavos / 100).toFixed(2)}.`);
  return { transaction, payment, duplicate: false };
}

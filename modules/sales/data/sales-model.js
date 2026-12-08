export const SALES_TIME_ZONE = 'Asia/Manila';
const currency = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function formatPeso(centavos = 0) {
  if (!Number.isSafeInteger(centavos)) throw new TypeError('Money must be an integer number of centavos.');
  return currency.format(centavos / 100);
}

export function businessDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SALES_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-PH', { timeZone: SALES_TIME_ZONE, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date);
}

export function formatBusinessDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-PH', { timeZone: SALES_TIME_ZONE, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(date);
}

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isNonnegativeCentavos(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function isValidWalkInTransaction(record) {
  if (record.type === 'pre-order-fulfillment') return isValidPreOrderFulfillmentTransaction(record);
  if (record.type !== 'walk-in-sale' && record.checkoutId === undefined) return true;
  if (record.type !== 'walk-in-sale' || typeof record.id !== 'string' || !record.id
    || typeof record.checkoutId !== 'string' || typeof record.requestFingerprint !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(record.businessDate)
    || typeof record.paymentReference !== 'string' || typeof record.receiptReference !== 'string'
    || record.status !== 'completed' || !isRecord(record.cashier)
    || typeof record.cashier.id !== 'string' || typeof record.cashier.displayName !== 'string'
    || !Number.isSafeInteger(record.itemCount) || record.itemCount <= 0
    || !isNonnegativeCentavos(record.subtotalCentavos) || !isNonnegativeCentavos(record.totalCentavos)
    || !Array.isArray(record.items) || !record.items.length) return false;
  let quantityTotal = 0;
  let lineTotal = 0;
  for (const item of record.items) {
    if (!isRecord(item) || typeof item.productId !== 'string' || typeof item.productName !== 'string'
      || !Number.isSafeInteger(item.unitPriceCentavos) || item.unitPriceCentavos < 0
      || !Number.isSafeInteger(item.quantity) || item.quantity <= 0
      || !isNonnegativeCentavos(item.lineSubtotalCentavos)
      || item.lineSubtotalCentavos !== item.unitPriceCentavos * item.quantity) return false;
    quantityTotal += item.quantity;
    lineTotal += item.lineSubtotalCentavos;
  }
  return Number.isSafeInteger(quantityTotal) && quantityTotal === record.itemCount
    && Number.isSafeInteger(lineTotal) && lineTotal === record.subtotalCentavos
    && record.subtotalCentavos === record.totalCentavos;
}

function isValidPreOrderFulfillmentTransaction(record) {
  if (typeof record.id !== 'string' || !record.id || typeof record.reference !== 'string'
    || typeof record.preOrderReference !== 'string' || typeof record.receiptReference !== 'string'
    || typeof record.paymentReference !== 'string' || !Array.isArray(record.paymentReferences)
    || !record.paymentReferences.includes(record.paymentReference)
    || record.status !== 'completed' || !/^\d{4}-\d{2}-\d{2}$/.test(record.businessDate)
    || typeof record.createdAt !== 'string' || Number.isNaN(Date.parse(record.createdAt))
    || !isRecord(record.cashier) || typeof record.cashier.id !== 'string'
    || typeof record.cashier.displayName !== 'string'
    || !Number.isSafeInteger(record.itemCount) || record.itemCount <= 0
    || !isNonnegativeCentavos(record.subtotalCentavos) || !isNonnegativeCentavos(record.totalCentavos)
    || record.subtotalCentavos !== record.totalCentavos || !Array.isArray(record.items) || !record.items.length) return false;
  let quantity = 0;
  let total = 0;
  for (const item of record.items) {
    if (!isRecord(item) || typeof item.productId !== 'string' || typeof item.productName !== 'string'
      || !Number.isSafeInteger(item.unitPriceCentavos) || item.unitPriceCentavos <= 0
      || !Number.isSafeInteger(item.quantity) || item.quantity <= 0
      || !isNonnegativeCentavos(item.lineSubtotalCentavos)
      || item.lineSubtotalCentavos !== item.unitPriceCentavos * item.quantity) return false;
    quantity += item.quantity;
    total += item.lineSubtotalCentavos;
  }
  return Number.isSafeInteger(quantity) && quantity === record.itemCount
    && Number.isSafeInteger(total) && total === record.totalCentavos;
}

function isValidPreOrder(record) {
  if (!record.id) return true; // retain compatibility with legacy v1 records
  const hasStructuredCustomer = isRecord(record.customer);
  const validCustomer = hasStructuredCustomer
    ? (typeof record.customer.firstName === 'string' && !!record.customer.firstName.trim() && record.customer.firstName.length <= 60
      && record.customer.firstName === record.customer.firstName.trim().replace(/\s+/g, ' ')
      && typeof record.customer.lastName === 'string' && !!record.customer.lastName.trim() && record.customer.lastName.length <= 60
      && record.customer.lastName === record.customer.lastName.trim().replace(/\s+/g, ' ')
      && typeof record.customer.middleInitial === 'string' && (record.customer.middleInitial === '' || /^[A-Z]$/.test(record.customer.middleInitial))
      && typeof record.customer.contactNumber === 'string' && /^09[0-9]{9}$/.test(record.customer.contactNumber)
      && typeof record.notes === 'string' && record.notes.length <= 500)
    : (typeof record.customerName === 'string' && !!record.customerName.trim() && typeof record.contactNumber === 'string' && /^\+639\d{9}$/.test(record.contactNumber));
  if (typeof record.id !== 'string' || !record.id || typeof record.reference !== 'string'
    || typeof record.requestId !== 'string' || typeof record.requestFingerprint !== 'string'
    || !['confirmed', 'ready', 'collected'].includes(record.status)
    || (record.status === 'collected' ? record.fulfillmentStatus !== 'complete' : record.fulfillmentStatus !== 'pending')
    || !validCustomer
    || !/^\d{4}-\d{2}-\d{2}$/.test(record.businessDate)
    || !Number.isSafeInteger(record.itemCount) || record.itemCount <= 0
    || !Number.isSafeInteger(record.totalCentavos) || record.totalCentavos <= 0
    || !Number.isSafeInteger(record.downPaymentPercent) || record.downPaymentPercent < 1 || record.downPaymentPercent > 100
    || !isNonnegativeCentavos(record.minimumDownPaymentCentavos) || !isNonnegativeCentavos(record.amountPaidCentavos)
    || !isNonnegativeCentavos(record.remainingBalanceCentavos)
    || (record.status === 'collected'
      ? (!isNonnegativeCentavos(record.balancePaidCentavos)
        || record.amountPaidCentavos + record.balancePaidCentavos !== record.totalCentavos
        || record.remainingBalanceCentavos !== 0
        || typeof record.saleReference !== 'string' || typeof record.finalReceiptReference !== 'string'
        || typeof record.collectedAt !== 'string' || Number.isNaN(Date.parse(record.collectedAt)))
      : (record.amountPaidCentavos + record.remainingBalanceCentavos !== record.totalCentavos
        || record.balancePaidCentavos !== undefined || record.saleReference !== undefined
        || record.finalReceiptReference !== undefined || record.collectedAt !== undefined))
    || typeof record.depositPaymentReference !== 'string' || typeof record.acknowledgmentReference !== 'string'
    || !Array.isArray(record.paymentReferences) || !record.paymentReferences.includes(record.depositPaymentReference)
    || !Array.isArray(record.items) || !record.items.length || !isRecord(record.cashier)
    || typeof record.pickupAt !== 'string' || Number.isNaN(Date.parse(record.pickupAt))
    || typeof record.createdAt !== 'string' || Number.isNaN(Date.parse(record.createdAt))) return false;
  let count = 0; let total = 0;
  for (const item of record.items) {
    if (!isRecord(item) || typeof item.productId !== 'string' || typeof item.productName !== 'string'
      || !Number.isSafeInteger(item.unitPriceCentavos) || item.unitPriceCentavos <= 0
      || !Number.isSafeInteger(item.quantity) || item.quantity <= 0
      || item.lineSubtotalCentavos !== item.unitPriceCentavos * item.quantity) return false;
    count += item.quantity; total += item.lineSubtotalCentavos;
  }
  const requiredMinimum = Number((BigInt(record.totalCentavos) * BigInt(record.downPaymentPercent) + 99n) / 100n);
  return Number.isSafeInteger(count) && count === record.itemCount && Number.isSafeInteger(total) && total === record.totalCentavos
    && record.minimumDownPaymentCentavos === requiredMinimum && record.amountPaidCentavos >= requiredMinimum
    && record.amountPaidCentavos <= record.totalCentavos;
}

export function isValidSalesData(data) {
  return Boolean(data && data.version === 1 && ['transactions', 'preOrders', 'payments', 'stockMovements']
    .every(key => Array.isArray(data[key]))
    && data.transactions.every(record => isRecord(record) && typeof record.reference === 'string'
      && typeof record.createdAt === 'string' && !Number.isNaN(Date.parse(record.createdAt))
      && isNonnegativeCentavos(record.totalCentavos) && isValidWalkInTransaction(record)
      && (record.type !== 'pre-order-fulfillment' || data.preOrders.some(order => order.reference === record.preOrderReference
        && order.status === 'collected' && order.saleReference === record.reference
        && order.finalReceiptReference === record.receiptReference
        && order.totalCentavos === record.totalCentavos && order.items.length === record.items.length
        && record.items.every((item, index) => item.productId === order.items[index].productId
          && item.quantity === order.items[index].quantity && item.unitPriceCentavos === order.items[index].unitPriceCentavos)
        && record.paymentReferences.includes(order.depositPaymentReference)
        && record.paymentReferences.every(reference => data.payments.some(payment => payment.reference === reference
          && payment.preOrderReference === order.reference))
        && (order.balancePaidCentavos === 0
          ? record.paymentReference === order.depositPaymentReference
          : data.payments.some(payment => payment.reference === record.paymentReference
            && payment.purpose === 'pre-order-balance' && payment.amountAppliedCentavos === order.balancePaidCentavos)))))
    && data.preOrders.every(record => isRecord(record) && typeof record.reference === 'string' && typeof record.status === 'string' && isValidPreOrder(record)
      && (!record.id || data.payments.some(payment => payment.reference === record.depositPaymentReference
        && payment.preOrderReference === record.reference && payment.amountAppliedCentavos === record.amountPaidCentavos
        && payment.acknowledgmentReference === record.acknowledgmentReference))
      && (record.status !== 'collected' || data.transactions.some(transaction => transaction.type === 'pre-order-fulfillment'
        && transaction.reference === record.saleReference && transaction.preOrderReference === record.reference)))
    && data.payments.every(record => isRecord(record) && (record.preOrderReference !== undefined
      ? (typeof record.id === 'string' && typeof record.reference === 'string'
        && ['pre-order-deposit', 'pre-order-balance'].includes(record.purpose)
        && record.method === 'cash' && record.status === 'paid' && typeof record.preOrderReference === 'string'
        && isNonnegativeCentavos(record.amountAppliedCentavos) && record.amountAppliedCentavos > 0
        && isNonnegativeCentavos(record.cashTenderedCentavos) && isNonnegativeCentavos(record.changeCentavos)
        && record.cashTenderedCentavos === record.amountAppliedCentavos + record.changeCentavos
        && typeof record.paidAt === 'string' && !Number.isNaN(Date.parse(record.paidAt)) && isRecord(record.cashier)
        && (record.purpose !== 'pre-order-balance' || (typeof record.transactionReference === 'string'
          && data.transactions.some(transaction => transaction.type === 'pre-order-fulfillment'
            && transaction.reference === record.transactionReference && transaction.preOrderReference === record.preOrderReference)
          && data.preOrders.some(order => order.reference === record.preOrderReference
            && order.status === 'collected' && order.balancePaidCentavos === record.amountAppliedCentavos))))
      : (record.transactionReference === undefined || (typeof record.reference === 'string' && record.method === 'cash' && record.status === 'paid'
        && typeof record.transactionReference === 'string' && isNonnegativeCentavos(record.amountAppliedCentavos)
        && isNonnegativeCentavos(record.cashTenderedCentavos) && isNonnegativeCentavos(record.changeCentavos)
        && record.cashTenderedCentavos === record.amountAppliedCentavos + record.changeCentavos
        && typeof record.paidAt === 'string' && !Number.isNaN(Date.parse(record.paidAt)) && isRecord(record.cashier)))))
    && data.stockMovements.every(record => {
      if (!isRecord(record)) return false;
      if (record.movementType === 'operations-replenishment') {
        return typeof record.id === 'string' && typeof record.productId === 'string'
          && record.direction === 'in' && Number.isSafeInteger(record.quantity) && record.quantity > 0
          && typeof record.requestReference === 'string' && record.requestReference.length > 0
          && typeof record.occurredAt === 'string' && !Number.isNaN(Date.parse(record.occurredAt))
          && record.source === 'Operations (demo)';
      }
      if (!['walk-in-sale', 'pre-order-fulfillment'].includes(record.movementType)) return true;
      return typeof record.id === 'string' && typeof record.productId === 'string' && record.direction === 'out'
        && Number.isSafeInteger(record.quantity) && record.quantity > 0 && typeof record.transactionReference === 'string'
        && typeof record.occurredAt === 'string' && !Number.isNaN(Date.parse(record.occurredAt))
        && (record.movementType !== 'pre-order-fulfillment' || (typeof record.preOrderReference === 'string'
          && data.transactions.some(transaction => transaction.type === 'pre-order-fulfillment'
            && transaction.reference === record.transactionReference && transaction.preOrderReference === record.preOrderReference)
          && data.preOrders.some(order => order.reference === record.preOrderReference
            && order.status === 'collected' && order.items.some(item => item.productId === record.productId
              && item.quantity === record.quantity))));
    }));
}

export function deriveDashboardMetrics(data, date = businessDate()) {
  const completed = data.transactions.filter(item => item.status === 'completed' && businessDate(new Date(item.createdAt)) === date);
  return {
    salesCentavos: completed.reduce((sum, item) => sum + item.totalCentavos, 0),
    transactionCount: completed.length,
    pendingPreOrders: data.preOrders.filter(item => item.status === 'confirmed').length,
    readyForPickup: data.preOrders.filter(item => item.status === 'ready').length,
  };
}

export function getRecentTransactions(data, limit = 8) {
  return [...data.transactions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
}

export function getUpcomingPickups(data, limit = 8) {
  return data.preOrders.filter(item => !['completed', 'cancelled', 'collected'].includes(item.status))
    .sort((a, b) => String(a.pickupAt || '').localeCompare(String(b.pickupAt || ''))).slice(0, limit);
}

export function formatStatus(status) {
  return String(status || 'unknown').replaceAll('-', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { salesProducts, emptySalesData } from '../data/sales-seed.js';
import { businessDate, deriveDashboardMetrics } from '../data/sales-model.js';
import { getPosSnapshot } from '../pos/pos-stock.js';
import { calculatePreOrderPayment, filterPreOrderProducts, filterPreOrders, formatTwelveHourTime, normalizeCustomer, normalizePreOrderItems, normalizeUppercase, parsePickupSchedule, twelveHourTimeTo24, uppercaseInputPreservingSelection } from './pre-order-model.js';
import { confirmPreOrder, PreOrderConfirmationError } from '../data/sales-preorder.js';
import { getPreOrderAcknowledgment, getPreOrderAcknowledgments, searchPreOrderAcknowledgments } from '../receipts/pre-order-receipt-model.js';
import { customerDisplayName } from '../data/customer-model.js';
import { isValidSalesData } from '../data/sales-model.js';

const now = new Date('2026-12-07T04:00:00.000Z');
const request = { requestId: 'POR-0123456789ABCDEF0123456789ABCDEF', now, customer: { firstName: ' Ana  Maria ', middleInitial: 'a', lastName: " O'Neil-Santos ", contactNumber: '09171234567' }, notes: 'Birthday order', pickupDate: '2026-12-08', pickupTime: '09:30', items: [{ productId: 'PRD-003', quantity: 10 }, { productId: 'PRD-016', quantity: 15 }, { productId: 'PRD-056', quantity: 40 }], amountPaidCentavos: 29000, cashTenderedCentavos: 30000 };
function withStorage({ data = emptySalesData(), writeError = null } = {}, run) {
  const old = globalThis.localStorage; let raw = JSON.stringify(data); let writes = 0;
  globalThis.localStorage = { getItem: () => raw, setItem: (_k, v) => { writes++; if (writeError) throw writeError; raw = v; } };
  try { return run({ read: () => JSON.parse(raw), writes: () => writes }); }
  finally { if (old === undefined) delete globalThis.localStorage; else globalThis.localStorage = old; }
}

test('structured customer fields normalize whitespace and middle initial and strictly validate contact', () => {
  const customer = normalizeCustomer({ firstName: '  Maria   Luz ', lastName: " O'Neil-Santos ", middleInitial: 'a', contactNumber: '09171234567' });
  assert.deepEqual(customer.customer, { firstName: 'MARIA LUZ', lastName: "O'NEIL-SANTOS", middleInitial: 'A', contactNumber: '09171234567' });
  assert.equal(customerDisplayName({ customer: customer.customer }), "MARIA LUZ A. O'NEIL-SANTOS");
  assert.equal(customerDisplayName({ customer: { firstName: 'Maria', lastName: 'Santos', middleInitial: '', contactNumber: '09171234567' } }), 'Maria Santos');
  assert.throws(() => normalizeCustomer({ firstName: ' ', lastName: 'Santos', contactNumber: '09171234567' }));
  assert.throws(() => normalizeCustomer({ firstName: 'Maria', lastName: '', contactNumber: '09171234567' }));
  assert.throws(() => normalizeCustomer({ firstName: 'Maria', lastName: 'Santos', middleInitial: 'AB', contactNumber: '09171234567' }));
  for (const contactNumber of ['+639171234567', '0917123456', '091712345678', '0917 1234567', '0917abc4567']) assert.throws(() => normalizeCustomer({ firstName: 'Maria', lastName: 'Santos', contactNumber }));
  const notes = '  please pack separately.\nkeep lines.  ';
  assert.equal(normalizeCustomer({ firstName: 'José', lastName: 'Dela Cruz', contactNumber: '09123456789', notes }).notes, '  PLEASE PACK SEPARATELY.\nKEEP LINES.  ');
  assert.equal(normalizeUppercase('áccented compound-name'), 'ÁCCENTED COMPOUND-NAME');
  const inputMock = { value: 'marIA angela', selectionStart: 4, selectionEnd: 8, setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; } };
  uppercaseInputPreservingSelection(inputMock);
  assert.equal(inputMock.value, 'MARIA ANGELA'); assert.deepEqual([inputMock.selectionStart, inputMock.selectionEnd], [4, 8]);
  assert.equal(customerDisplayName({ customerName: 'Legacy Full Name' }), 'Legacy Full Name');
  const legacy = emptySalesData(); legacy.preOrders.push({ reference: 'OLD-1', status: 'confirmed', customerName: 'Legacy Full Name', contactNumber: '+639171234567', totalCentavos: 100, createdAt: now.toISOString() });
  assert.equal(isValidSalesData(legacy), true);
  const earlierPromptData = emptySalesData(); const cashier = { id: 'CASHIER-OLD', displayName: 'Legacy Cashier' };
  earlierPromptData.preOrders.push({ id: 'pre_old', reference: 'PRE-OLD', requestId: 'old-request', requestFingerprint: 'old-fingerprint', customerName: 'Legacy Full Name', contactNumber: '+639171234567', notes: '', createdAt: now.toISOString(), businessDate: businessDate(now), pickupAt: '2026-12-08T01:30:00.000Z', pickupDate: '2026-12-08', pickupTime: '09:30', cashier, items: [{ productId: 'PRD-001', productName: 'Pandesal', recipeReference: 'RCP-001', unitPriceCentavos: 500, quantity: 1, lineSubtotalCentavos: 500 }], itemCount: 1, totalCentavos: 500, downPaymentPercent: 50, minimumDownPaymentCentavos: 250, amountPaidCentavos: 250, remainingBalanceCentavos: 250, paymentReferences: ['PAY-OLD'], depositPaymentReference: 'PAY-OLD', acknowledgmentReference: 'ACK-OLD', status: 'confirmed', fulfillmentStatus: 'pending' });
  earlierPromptData.payments.push({ id: 'pay_old', reference: 'PAY-OLD', preOrderReference: 'PRE-OLD', purpose: 'pre-order-deposit', acknowledgmentReference: 'ACK-OLD', method: 'cash', status: 'paid', amountAppliedCentavos: 250, cashTenderedCentavos: 300, changeCentavos: 50, paidAt: now.toISOString(), cashier });
  assert.equal(isValidSalesData(earlierPromptData), true);
});

test('Manila pickup validation accepts valid future times and rejects invalid/past schedules', () => {
  assert.equal(parsePickupSchedule('2026-12-08', '09:30', now).pickupAt, '2026-12-08T01:30:00.000Z');
  assert.throws(() => parsePickupSchedule('2026-02-30', '09:00', now));
  assert.throws(() => parsePickupSchedule('2026-12-07', '11:00', now));
});

test('12-hour time picker converts midnight, noon, and validates same-day future times', () => {
  assert.equal(twelveHourTimeTo24('12', '00', 'AM'), '00:00');
  assert.equal(twelveHourTimeTo24('12', '00', 'PM'), '12:00');
  assert.equal(twelveHourTimeTo24('09', '07', 'PM'), '21:07');
  assert.equal(formatTwelveHourTime('09', '07', 'PM'), '09:07 PM');
  assert.throws(() => twelveHourTimeTo24('', '30', 'AM'));
  assert.throws(() => twelveHourTimeTo24('13', '60', 'PM'));
  const todayAtNoon = new Date('2026-12-07T04:00:00.000Z');
  assert.throws(() => parsePickupSchedule('2026-12-07', twelveHourTimeTo24('11', '59', 'AM'), todayAtNoon));
  assert.equal(parsePickupSchedule('2026-12-07', twelveHourTimeTo24('12', '01', 'PM'), todayAtNoon).pickupAt, '2026-12-07T04:01:00.000Z');
});

test('order math combines valid products and calculates minimum, change, and balance in centavos', () => {
  const order = normalizePreOrderItems(request.items, salesProducts);
  assert.equal(order.itemCount, 65); assert.equal(order.totalCentavos, 58000);
  assert.equal(calculatePreOrderPayment(58000, 29000, 30000).changeCentavos, 1000);
  assert.equal(calculatePreOrderPayment(58000, 29000, 30000).remainingBalanceCentavos, 29000);
  assert.equal(calculatePreOrderPayment(58000, 58000, 58000).remainingBalanceCentavos, 0);
  assert.equal(normalizePreOrderItems([{ productId: 'PRD-003', quantity: 2 }, { productId: 'PRD-003', quantity: 3 }], salesProducts).items[0].quantity, 5);
  assert.throws(() => normalizePreOrderItems([{ productId: 'PRD-003', quantity: 1.5 }], salesProducts));
  assert.throws(() => calculatePreOrderPayment(50000, 24999, 30000), error => error.message === 'Deposit must be at least ₱250.00 and cannot exceed ₱500.00.');
  assert.throws(() => calculatePreOrderPayment(50000, 50001, 50001), error => error.message === 'Deposit must be at least ₱250.00 and cannot exceed ₱500.00.');
  assert.throws(() => calculatePreOrderPayment(50000, 25000, 24999));
});

test('catalog search and category filters combine while zero-stock sellable items remain available', () => {
  const catalog = salesProducts.map((product, index) => ({ ...product, sellable: true, availableQuantity: index ? 2 : 0 }));
  assert.deepEqual(filterPreOrderProducts(catalog, { query: 'prd-003', category: 'Specialty Breads & Packs' }).map(product => product.productId), ['PRD-003']);
  assert.deepEqual(filterPreOrderProducts(catalog, { query: 'ensaymada', category: 'Beverages' }), []);
  assert.deepEqual(filterPreOrderProducts(catalog, { category: 'Sweet Treats & Snacks' })[0].availableQuantity, 0);
  assert.deepEqual(filterPreOrderProducts(catalog, { category: 'Beverages' }).map(product => product.productId), ['PRD-072', 'PRD-073']);
  assert.equal(filterPreOrderProducts(catalog).length, salesProducts.length);
  assert.deepEqual(filterPreOrderProducts(catalog, { query: 'pepsi' }), []);
  const preorderItem = normalizePreOrderItems([{ productId: 'PRD-072', quantity: 1 }], salesProducts).items[0];
  assert.equal(preorderItem.productName, 'Softdrinks');
  assert.equal(preorderItem.unit, 'per bottle');
  assert.equal(preorderItem.unitPriceCentavos, 2000);
  withStorage({}, () => assert.equal(getPosSnapshot().products.length, 20));
});

test('confirmation writes only one pre-order and its deposit, is idempotent, and preserves stock and dashboard sales', () => {
  withStorage({}, state => {
    const result = confirmPreOrder(request); const saved = state.read();
    assert.equal(state.writes(), 1); assert.equal(saved.preOrders.length, 1); assert.equal(saved.payments.length, 1);
    assert.equal(saved.transactions.length, 0); assert.equal(saved.stockMovements.length, 0);
    assert.equal(result.preOrder.totalCentavos, 58000); assert.equal(result.preOrder.remainingBalanceCentavos, 29000);
    assert.equal(result.payment.changeCentavos, 1000); assert.equal(result.preOrder.status, 'confirmed');
    assert.deepEqual(result.preOrder.customer, { firstName: 'ANA MARIA', lastName: "O'NEIL-SANTOS", middleInitial: 'A', contactNumber: '09171234567' });
    assert.equal(result.preOrder.notes, 'BIRTHDAY ORDER');
    assert.equal(confirmPreOrder(request).duplicate, true); assert.equal(state.writes(), 1);
    assert.deepEqual(salesProducts.slice(0, 3).map(p => getPosSnapshot().availabilityById.get(p.productId)), [100, 100, 100]);
    assert.deepEqual(deriveDashboardMetrics(saved, businessDate(now)), { salesCentavos: 0, transactionCount: 0, pendingPreOrders: 1, readyForPickup: 0 });
    assert.equal(getPreOrderAcknowledgments(saved).length, 1); assert.ok(getPreOrderAcknowledgment(saved, result.preOrder.reference));
    assert.equal(searchPreOrderAcknowledgments(getPreOrderAcknowledgments(saved), 'ana').length, 1);
    assert.equal(filterPreOrders(saved.preOrders, { query: "Ana Maria A. O'Neil-Santos" }).length, 1);
  });
});

test('confirming an uppercase new customer leaves prior historical customer snapshots unchanged', () => {
  const data = emptySalesData();
  const legacyOrder = { reference: 'PRE-LEGACY', status: 'confirmed', customerName: 'Maria De la Cruz', contactNumber: '+639171234567', notes: 'Keep historical casing', createdAt: now.toISOString(), pickupAt: '2026-12-08T01:30:00.000Z', remainingBalanceCentavos: 250 };
  data.preOrders.push(legacyOrder); const before = structuredClone(legacyOrder);
  withStorage({ data }, state => {
    const freshRequest = { ...request, requestId: 'POR-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' };
    confirmPreOrder(freshRequest);
    assert.deepEqual(state.read().preOrders[0], before);
    assert.equal(state.read().preOrders[1].customer.firstName, 'ANA MARIA');
  });
});

test('fully prepaid orders remain confirmed and conflicting retries are blocked', () => {
  withStorage({}, state => {
    const first = confirmPreOrder({ ...request, amountPaidCentavos: 58000, cashTenderedCentavos: 58000 });
    assert.equal(first.preOrder.remainingBalanceCentavos, 0); assert.equal(first.preOrder.status, 'confirmed');
    assert.throws(() => confirmPreOrder({ ...request, customer: { ...request.customer, firstName: 'Another Customer' } }), error => error instanceof PreOrderConfirmationError && error.code === 'IDEMPOTENCY_CONFLICT');
    assert.equal(state.read().payments.length, 1);
  });
});

test('confirmation rejects a product price snapshot that differs from the current catalog', () => {
  withStorage({}, state => {
    assert.throws(() => confirmPreOrder({ ...request, items: request.items.map((item, index) => index === 0 ? { ...item, unitPriceCentavos: 499 } : item) }),
      error => error instanceof PreOrderConfirmationError && error.code === 'PRICE_CHANGED');
    assert.equal(state.writes(), 0);
    assert.equal(state.read().preOrders.length, 0);
  });
});

test('future demand above today’s fixture stock is accepted without reservation or deduction', () => {
  withStorage({}, state => {
    const overTodayStock = { ...request, items: [{ productId: 'PRD-003', quantity: 101 }], amountPaidCentavos: 60600, cashTenderedCentavos: 60600 };
    const saved = confirmPreOrder(overTodayStock);
    assert.equal(saved.preOrder.items[0].quantity, 101);
    assert.equal(state.read().stockMovements.length, 0);
    assert.equal(getPosSnapshot().availabilityById.get('PRD-003'), 100);
  });
});

test('storage failure leaves records untouched and invalid schedule is rejected before write', () => {
  withStorage({ writeError: new Error('Quota exceeded') }, state => {
    assert.throws(() => confirmPreOrder(request), error => error.code === 'STORAGE_WRITE_FAILED');
    assert.equal(state.writes(), 1); assert.equal(state.read().preOrders.length, 0); assert.equal(state.read().payments.length, 0);
  });
  withStorage({}, state => {
    assert.throws(() => confirmPreOrder({ ...request, pickupDate: '2026-12-06' }));
    assert.equal(state.writes(), 0);
  });
});

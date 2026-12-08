import { parseCashCentavos } from '../pos/payment-model.js';
import { customerSearchValues } from '../data/customer-model.js';
import { businessDate } from '../data/sales-model.js';
import { pickupBusinessDate } from '../data/customer-model.js';

export const PREORDER_DEPOSIT_PERCENT = 50;
export const PREORDER_CUSTOMER_NAME_MAX = 60;
export const PREORDER_NOTES_MAX = 500;

export function normalizeUppercase(value) { return String(value ?? '').toLocaleUpperCase('en-PH'); }

export function uppercaseInputPreservingSelection(input) {
  const original = input.value;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const upper = normalizeUppercase(original);
  if (upper === original) return upper;
  input.value = upper;
  if (Number.isInteger(start) && Number.isInteger(end) && typeof input.setSelectionRange === 'function') {
    const prefixStart = normalizeUppercase(original.slice(0, start)).length;
    const prefixEnd = normalizeUppercase(original.slice(0, end)).length;
    input.setSelectionRange(prefixStart, prefixEnd);
  }
  return upper;
}

export function twelveHourTimeTo24(hourValue, minuteValue, periodValue) {
  if (!/^(0[1-9]|1[0-2])$/.test(String(hourValue)) || !/^[0-5][0-9]$/.test(String(minuteValue)) || !['AM', 'PM'].includes(periodValue)) {
    throw new PreOrderValidationError('PICKUP_TIME_REQUIRED', 'Choose an hour, minute, and AM/PM for pickup.');
  }
  const hour12 = Number(hourValue);
  const hour24 = (hour12 % 12) + (periodValue === 'PM' ? 12 : 0);
  return `${String(hour24).padStart(2, '0')}:${minuteValue}`;
}

export function formatTwelveHourTime(hourValue, minuteValue, periodValue) {
  twelveHourTimeTo24(hourValue, minuteValue, periodValue);
  return `${hourValue}:${minuteValue} ${periodValue}`;
}

export class PreOrderValidationError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = 'PreOrderValidationError'; this.code = code; this.details = details; }
}

export function normalizeCustomer({ firstName, lastName, middleInitial = '', contactNumber, notes = '' }) {
  const cleanFirstName = normalizeUppercase(firstName).trim().replace(/\s+/g, ' ');
  const cleanLastName = normalizeUppercase(lastName).trim().replace(/\s+/g, ' ');
  const initialInput = String(middleInitial ?? '').trim();
  const cleanInitial = normalizeUppercase(initialInput);
  const rawContact = String(contactNumber ?? '').trim();
  const cleanNotes = normalizeUppercase(notes);
  if (!cleanFirstName) throw new PreOrderValidationError('FIRST_NAME_REQUIRED', 'Enter the customer’s first name.');
  if (!cleanLastName) throw new PreOrderValidationError('LAST_NAME_REQUIRED', 'Enter the customer’s last name.');
  if (cleanFirstName.length > PREORDER_CUSTOMER_NAME_MAX || cleanLastName.length > PREORDER_CUSTOMER_NAME_MAX) throw new PreOrderValidationError('CUSTOMER_NAME_TOO_LONG', `First and last names must be ${PREORDER_CUSTOMER_NAME_MAX} characters or fewer.`);
  if (initialInput && !/^[A-Za-z]$/.test(initialInput)) throw new PreOrderValidationError('MIDDLE_INITIAL_INVALID', 'Middle Initial must be one alphabetic letter.');
  if (!/^09[0-9]{9}$/.test(rawContact)) throw new PreOrderValidationError('CONTACT_INVALID', 'Enter exactly 11 digits in the format 09XXXXXXXXX. Do not include spaces, symbols, or a +63 prefix.');
  if (cleanNotes.length > PREORDER_NOTES_MAX) throw new PreOrderValidationError('NOTES_TOO_LONG', `Notes must be ${PREORDER_NOTES_MAX} characters or fewer.`);
  return { customer: { firstName: cleanFirstName, lastName: cleanLastName, middleInitial: cleanInitial, contactNumber: rawContact }, notes: cleanNotes };
}

export function parsePickupSchedule(dateValue, timeValue, now = new Date()) {
  if (!dateValue) throw new PreOrderValidationError('PICKUP_DATE_REQUIRED', 'Choose a pickup date.');
  if (!timeValue) throw new PreOrderValidationError('PICKUP_TIME_REQUIRED', 'Choose a pickup time.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !/^\d{2}:\d{2}$/.test(timeValue)) throw new PreOrderValidationError('PICKUP_INVALID', 'Enter a valid pickup date and time.');
  const [year, month, day] = dateValue.split('-').map(Number);
  const [hour, minute] = timeValue.split(':').map(Number);
  const utcMillis = Date.UTC(year, month - 1, day, hour - 8, minute);
  const parsed = new Date(utcMillis);
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day || hour > 23 || minute > 59) {
    throw new PreOrderValidationError('PICKUP_INVALID', 'Enter a valid pickup date and time.');
  }
  if (parsed <= now) throw new PreOrderValidationError('PICKUP_PAST', 'Pickup must be scheduled for a future date and time in Asia/Manila.');
  return { pickupAt: parsed.toISOString(), pickupDate: dateValue, pickupTime: timeValue };
}

export function normalizePreOrderItems(lines, products) {
  if (!Array.isArray(lines) || !lines.length) throw new PreOrderValidationError('ORDER_EMPTY', 'Add at least one product.');
  const byProduct = new Map(products.filter(product => product.sellable !== false).map(product => [product.productId, product]));
  const quantities = new Map();
  for (const line of lines) {
    if (!line || typeof line.productId !== 'string' || !byProduct.has(line.productId)) throw new PreOrderValidationError('PRODUCT_INVALID', 'Choose an available catalog product.');
    const quantity = Number(line.quantity);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new PreOrderValidationError('QUANTITY_INVALID', 'Quantities must be positive whole numbers.');
    const combined = (quantities.get(line.productId) || 0) + quantity;
    if (!Number.isSafeInteger(combined)) throw new PreOrderValidationError('QUANTITY_INVALID', 'Quantity exceeds the supported limit.');
    quantities.set(line.productId, combined);
  }
  let itemCount = 0; let totalCentavos = 0;
  const items = [...quantities].map(([productId, quantity]) => {
    const p = byProduct.get(productId);
    if (!Number.isSafeInteger(p.priceCentavos) || p.priceCentavos <= 0) throw new PreOrderValidationError('PRICE_INVALID', 'A product price is invalid.');
    const lineSubtotalCentavos = p.priceCentavos * quantity;
    if (!Number.isSafeInteger(lineSubtotalCentavos)) throw new PreOrderValidationError('AMOUNT_OVERFLOW', 'Order amount exceeds the supported limit.');
    itemCount += quantity; totalCentavos += lineSubtotalCentavos;
    return { productId, productName: p.name, recipeReference: p.recipeReference || null, unit: p.unit || null, unitPriceCentavos: p.priceCentavos, quantity, lineSubtotalCentavos };
  });
  if (!Number.isSafeInteger(itemCount) || !Number.isSafeInteger(totalCentavos)) throw new PreOrderValidationError('AMOUNT_OVERFLOW', 'Order amount exceeds the supported limit.');
  return { items, itemCount, totalCentavos };
}

export function filterPreOrderProducts(products, { query = '', category = 'all' } = {}) {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return products.filter(product => product.sellable !== false && (category === 'all' || product.category === category)
    && (!term || `${product.name} ${product.productId}`.toLocaleLowerCase('en-PH').includes(term)));
}

export function calculatePreOrderPayment(totalCentavos, appliedRaw, cashRaw, depositPercent = PREORDER_DEPOSIT_PERCENT) {
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0) throw new PreOrderValidationError('TOTAL_INVALID', 'The order total could not be verified.');
  if (!Number.isSafeInteger(depositPercent) || depositPercent < 1 || depositPercent > 100) throw new PreOrderValidationError('POLICY_INVALID', 'The deposit configuration is invalid.');
  const minimumDownPaymentCentavos = Number((BigInt(totalCentavos) * BigInt(depositPercent) + 99n) / 100n);
  const applied = typeof appliedRaw === 'number' ? { valid: Number.isSafeInteger(appliedRaw), centavos: appliedRaw } : parseCashCentavos(appliedRaw);
  if (!applied.valid || applied.centavos < minimumDownPaymentCentavos || applied.centavos > totalCentavos) throw new PreOrderValidationError('DEPOSIT_INVALID', `Deposit must be between ${minimumDownPaymentCentavos} and ${totalCentavos} centavos.`, { minimumDownPaymentCentavos, totalCentavos });
  const cash = typeof cashRaw === 'number' ? { valid: Number.isSafeInteger(cashRaw), centavos: cashRaw } : parseCashCentavos(cashRaw);
  if (!cash.valid || cash.centavos < applied.centavos) throw new PreOrderValidationError('CASH_INVALID', 'Cash tendered must cover the applied down payment.');
  return { downPaymentPercent: depositPercent, minimumDownPaymentCentavos, amountPaidCentavos: applied.centavos,
    cashTenderedCentavos: cash.centavos, changeCentavos: cash.centavos - applied.centavos,
    remainingBalanceCentavos: totalCentavos - applied.centavos };
}

export function filterPreOrders(records, { query = '', status = '', pickupDate = '' } = {}) {
  const term = query.trim().toLocaleLowerCase('en-PH');
  return [...records].filter(order => (!status || order.status === status)
    && (!pickupDate || pickupBusinessDate(order, businessDate) === pickupDate)
    && (!term || [order.reference, ...customerSearchValues(order)]
      .some(value => String(value || '').toLocaleLowerCase('en-PH').includes(term))))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

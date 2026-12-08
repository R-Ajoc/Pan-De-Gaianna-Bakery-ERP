import { customerSearchValues } from '../data/customer-model.js';

export function getPreOrderAcknowledgments(data) {
  const payments = new Map(data.payments.map(payment => [payment.reference, payment]));
  return data.preOrders.filter(order => order.id && order.acknowledgmentReference)
    .map(preOrder => ({ preOrder, payment: payments.get(preOrder.depositPaymentReference) || null }))
    .sort((a, b) => String(b.preOrder.createdAt).localeCompare(String(a.preOrder.createdAt)));
}

export function searchPreOrderAcknowledgments(records, query = '') {
  const term = query.trim().toLocaleLowerCase('en-PH');
  if (!term) return records;
  return records.filter(({ preOrder, payment }) => [preOrder.acknowledgmentReference, preOrder.reference,
    ...customerSearchValues(preOrder), payment?.reference].some(value => String(value || '').toLocaleLowerCase('en-PH').includes(term)));
}

export function getPreOrderAcknowledgment(data, reference) {
  return getPreOrderAcknowledgments(data).find(record => record.preOrder.reference === reference
    || record.preOrder.acknowledgmentReference === reference) || null;
}

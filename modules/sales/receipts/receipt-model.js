import { formatDateTime } from '../data/sales-model.js';
import { customerSearchValues } from '../data/customer-model.js';

function receiptRecord(data, transaction) {
  if (transaction.type !== 'pre-order-fulfillment') {
    return { transaction, payment: data.payments.find(payment => payment.reference === transaction.paymentReference) || null };
  }
  const preOrder = data.preOrders.find(order => order.reference === transaction.preOrderReference) || null;
  const payments = data.payments.filter(payment => payment.preOrderReference === transaction.preOrderReference);
  return {
    transaction, preOrder, payments,
    payment: payments.find(payment => payment.reference === transaction.paymentReference) || null,
  };
}

export function getReceiptHistory(data) {
  return data.transactions
    .filter(transaction => transaction.status === 'completed' && transaction.receiptReference)
    .map(transaction => receiptRecord(data, transaction))
    .sort((a, b) => new Date(b.transaction.createdAt) - new Date(a.transaction.createdAt));
}

export function searchReceiptHistory(records, query = '') {
  const term = query.trim().toLocaleLowerCase('en-PH');
  if (!term) return records;
  return records.filter(({ transaction, preOrder }) => [transaction.receiptReference, transaction.reference, preOrder?.reference, ...customerSearchValues(preOrder || {})]
    .some(value => String(value || '').toLocaleLowerCase('en-PH').includes(term)));
}

export function getReceiptRecord(data, transactionReference) {
  const transaction = data.transactions.find(record => record.reference === transactionReference
    && record.status === 'completed' && record.receiptReference);
  if (!transaction) return null;
  return receiptRecord(data, transaction);
}

export function receiptDateTime(transaction) {
  return formatDateTime(transaction.createdAt);
}

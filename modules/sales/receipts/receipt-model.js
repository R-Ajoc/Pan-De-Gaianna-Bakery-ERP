import { formatDateTime } from '../data/sales-model.js';

export function getReceiptHistory(data) {
  const paymentsByReference = new Map(data.payments.map(payment => [payment.reference, payment]));
  return data.transactions
    .filter(transaction => transaction.status === 'completed' && transaction.receiptReference)
    .map(transaction => ({ transaction, payment: paymentsByReference.get(transaction.paymentReference) || null }))
    .sort((a, b) => new Date(b.transaction.createdAt) - new Date(a.transaction.createdAt));
}

export function searchReceiptHistory(records, query = '') {
  const term = query.trim().toLocaleLowerCase('en-PH');
  if (!term) return records;
  return records.filter(({ transaction }) => [transaction.receiptReference, transaction.reference]
    .some(value => String(value || '').toLocaleLowerCase('en-PH').includes(term)));
}

export function getReceiptRecord(data, transactionReference) {
  const transaction = data.transactions.find(record => record.reference === transactionReference
    && record.status === 'completed' && record.receiptReference);
  if (!transaction) return null;
  const payment = data.payments.find(record => record.reference === transaction.paymentReference) || null;
  return { transaction, payment };
}

export function receiptDateTime(transaction) {
  return formatDateTime(transaction.createdAt);
}

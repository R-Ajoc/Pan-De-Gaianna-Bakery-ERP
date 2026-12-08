import { formatPeso } from '../data/sales-model.js';
import { customerDisplayName } from '../data/customer-model.js';
import { receiptDateTime } from './receipt-model.js';

function textElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function detailLine(container, label, value) {
  const row = document.createElement('div'); row.className = 'receipt-detail';
  row.append(textElement('dt', '', label), textElement('dd', '', value));
  container.append(row);
}

export function renderReceipt(container, record) {
  const { transaction, payment, preOrder, payments = [] } = record;
  const fulfillment = transaction?.type === 'pre-order-fulfillment';
  const depositPayment = fulfillment ? payments.find(item => item.reference === preOrder?.depositPaymentReference) : null;
  const balancePayment = fulfillment ? payments.find(item => item.purpose === 'pre-order-balance'
    && item.transactionReference === transaction.reference) : null;
  const validFulfillment = fulfillment && preOrder?.reference === transaction.preOrderReference
    && depositPayment?.purpose === 'pre-order-deposit'
    && (!balancePayment || balancePayment.preOrderReference === preOrder.reference)
    && (!balancePayment || balancePayment.amountAppliedCentavos === preOrder.balancePaidCentavos)
    && depositPayment.amountAppliedCentavos + (balancePayment?.amountAppliedCentavos || 0) === transaction.totalCentavos
    && transaction.paymentReference === (balancePayment?.reference || depositPayment.reference)
    && transaction.paymentReferences.includes(depositPayment.reference)
    && (!balancePayment || transaction.paymentReferences.includes(balancePayment.reference))
    && preOrder.status === 'collected' && preOrder.saleReference === transaction.reference;
  const validWalkIn = !fulfillment && payment
    && payment.reference === transaction?.paymentReference && payment.transactionReference === transaction.reference;
  if (!transaction || transaction.status !== 'completed' || !transaction.receiptReference || !(validFulfillment || validWalkIn)) {
    throw new Error('The saved receipt is missing its completed transaction or payment record.');
  }

  const paper = document.createElement('article'); paper.className = 'receipt-print-surface';
  paper.setAttribute('aria-label', `Demo receipt ${transaction.receiptReference}`);
  paper.append(textElement('h2', 'receipt-brand', 'Pan de Gianna Bakery'));
  paper.append(textElement('p', 'receipt-demo-label', 'DEMO RECEIPT · NOT A TAX INVOICE'));

  const details = document.createElement('dl'); details.className = 'receipt-details';
  detailLine(details, 'Receipt', transaction.receiptReference);
  detailLine(details, 'Transaction', transaction.reference);
  detailLine(details, 'Date and time', receiptDateTime(transaction));
  detailLine(details, 'Cashier', transaction.cashier?.displayName || payment?.cashier?.displayName || '—');
  if (fulfillment) {
    detailLine(details, 'Pre-order', preOrder.reference);
    detailLine(details, 'Customer', customerDisplayName(preOrder));
  }
  paper.append(details);

  const table = document.createElement('table'); table.className = 'receipt-items';
  const caption = document.createElement('caption'); caption.className = 'sr-only'; caption.textContent = 'Purchased items'; table.append(caption);
  const body = document.createElement('tbody');
  for (const item of transaction.items) {
    const row = document.createElement('tr');
    const description = document.createElement('td');
    description.append(textElement('strong', '', item.productName));
    description.append(textElement('span', 'receipt-item-detail', `${item.quantity} × ${formatPeso(item.unitPriceCentavos)}${item.unit ? ` ${item.unit}` : ''}`));
    row.append(description, textElement('td', 'receipt-line-total', formatPeso(item.lineSubtotalCentavos)));
    body.append(row);
  }
  table.append(body); paper.append(table);

  const totals = document.createElement('dl'); totals.className = 'receipt-totals';
  const itemCount = Number.isSafeInteger(transaction.itemCount) ? transaction.itemCount
    : transaction.items.reduce((sum, item) => sum + item.quantity, 0);
  detailLine(totals, 'Total items', itemCount.toLocaleString('en-PH'));
  detailLine(totals, 'Subtotal', formatPeso(transaction.subtotalCentavos));
  detailLine(totals, 'Total', formatPeso(transaction.totalCentavos));
  detailLine(totals, 'Payment method', 'Cash');
  if (fulfillment) {
    detailLine(totals, 'Deposit paid', formatPeso(depositPayment.amountAppliedCentavos));
    detailLine(totals, 'Balance paid at pickup', formatPeso(balancePayment?.amountAppliedCentavos || 0));
    detailLine(totals, 'Cash tendered', formatPeso(depositPayment.cashTenderedCentavos + (balancePayment?.cashTenderedCentavos || 0)));
    detailLine(totals, 'Total change', formatPeso(depositPayment.changeCentavos + (balancePayment?.changeCentavos || 0)));
  } else {
    detailLine(totals, 'Cash received', formatPeso(payment.cashTenderedCentavos));
    detailLine(totals, 'Change', formatPeso(payment.changeCentavos));
  }
  paper.append(totals, textElement('p', 'receipt-thanks', 'Thank you for your purchase!'));
  container.replaceChildren(paper);
  return paper;
}

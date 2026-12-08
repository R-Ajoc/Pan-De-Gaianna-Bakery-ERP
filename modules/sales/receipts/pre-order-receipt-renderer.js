import { formatDateTime, formatPeso } from '../data/sales-model.js';
import { customerDisplayName, customerContactNumber } from '../data/customer-model.js';

function el(tag, cls, text) { const node = document.createElement(tag); if (cls) node.className = cls; node.textContent = text; return node; }
function line(dl, label, value) { const row = document.createElement('div'); row.className = 'receipt-detail'; row.append(el('dt', '', label), el('dd', '', value)); dl.append(row); }

export function renderPreOrderAcknowledgment(container, record) {
  const { preOrder, payment } = record || {};
  if (!preOrder?.acknowledgmentReference || preOrder.status === undefined || !payment
    || payment.reference !== preOrder.depositPaymentReference || payment.preOrderReference !== preOrder.reference
    || payment.purpose !== 'pre-order-deposit') throw new Error('The saved pre-order acknowledgment is missing its deposit payment.');
  const paper = el('article', 'receipt-print-surface'); paper.setAttribute('aria-label', `Pre-order acknowledgment ${preOrder.acknowledgmentReference}`);
  paper.append(el('h2', 'receipt-brand', 'Pan de Gianna Bakery'), el('p', 'receipt-demo-label', 'PRE-ORDER ACKNOWLEDGMENT · DEMO DEPOSIT RECEIPT'));
  const details = document.createElement('dl'); details.className = 'receipt-details';
  line(details, 'Acknowledgment', preOrder.acknowledgmentReference); line(details, 'Pre-order', preOrder.reference);
  line(details, 'Date and time', formatDateTime(preOrder.createdAt)); line(details, 'Customer', customerDisplayName(preOrder));
  line(details, 'Contact', customerContactNumber(preOrder)); line(details, 'Pickup schedule', formatDateTime(preOrder.pickupAt));
  line(details, 'Cashier', preOrder.cashier?.displayName || payment.cashier?.displayName || '—'); paper.append(details);
  const table = document.createElement('table'); table.className = 'receipt-items'; const body = document.createElement('tbody');
  for (const item of preOrder.items) { const row = document.createElement('tr'); const name = document.createElement('td'); name.append(el('strong', '', item.productName), el('span', 'receipt-item-detail', `${item.quantity} × ${formatPeso(item.unitPriceCentavos)}${item.unit ? ` ${item.unit}` : ''}`)); row.append(name, el('td', 'receipt-line-total', formatPeso(item.lineSubtotalCentavos))); body.append(row); }
  table.append(body); paper.append(table); const totals = document.createElement('dl'); totals.className = 'receipt-totals';
  line(totals, 'Order total', formatPeso(preOrder.totalCentavos)); line(totals, `Required minimum (${preOrder.downPaymentPercent}%)`, formatPeso(preOrder.minimumDownPaymentCentavos));
  line(totals, 'Deposit applied', formatPeso(preOrder.amountPaidCentavos)); line(totals, 'Cash tendered', formatPeso(payment.cashTenderedCentavos));
  line(totals, 'Change', formatPeso(payment.changeCentavos));
  if (preOrder.status === 'collected') line(totals, 'Balance paid at pickup', formatPeso(preOrder.balancePaidCentavos));
  line(totals, 'Remaining balance', formatPeso(preOrder.remainingBalanceCentavos));
  const status = preOrder.status === 'collected' ? 'Collected — completed'
    : preOrder.status === 'ready' ? 'Ready for pickup' : 'Confirmed — pending fulfillment';
  line(totals, 'Status', status);
  paper.append(totals, el('p', 'receipt-thanks', preOrder.status === 'collected'
    ? 'Pickup completed. This is a demo receipt, not a tax invoice.'
    : 'Future production and pickup availability are subject to coordination. This is not a tax invoice.'));
  container.replaceChildren(paper); return paper;
}

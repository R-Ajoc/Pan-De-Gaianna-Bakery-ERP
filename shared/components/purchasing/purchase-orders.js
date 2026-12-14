import { initializeLayout } from './purchasing-layout.js';
import {
  demoManager, loadOrders, loadRequisitions, saveProcurement, orderTotal, money, escapeHtml, manilaDate,
} from './procurement-store.js';
import { createTablePagination } from './table-pagination.js';
import { recordPurchaseReceipt } from '../../../integration/services/inventory-ledger.js';
import { markShortageDelivered } from '../../../integration/services/operations-handoffs.js';
import { recordAudit } from '../../../core/api/audit.js';

initializeLayout('purchase-orders', 'Purchase Orders');

let orders = loadOrders(demoManager.branchId);
let requisitions = loadRequisitions(demoManager.branchId);
const modal = document.querySelector('#modal');
const orderPagination = createTablePagination(document.querySelector('#ordersPagination'), renderOrders);

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2600);
}

function statusClass(status) {
  return `status status-${status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function openModal(title, body, saveLabel, onSave) {
  document.querySelector('#modalTitle').textContent = title;
  document.querySelector('#modalBody').innerHTML = body;
  document.querySelector('#modalSave').textContent = saveLabel;
  document.querySelector('#modalSave').style.display = '';
  document.querySelector('#modalSave').onclick = onSave;
  document.querySelector('#cancel-modal').textContent = 'Cancel';
  modal.classList.add('open');
}

function closeModal() {
  modal.classList.remove('open');
}

document.querySelector('#close-modal').addEventListener('click', closeModal);
document.querySelector('#cancel-modal').addEventListener('click', closeModal);
document.querySelector('#create-service-po').addEventListener('click', openServiceOrderModal);

function renderOrders() {
  const query = document.querySelector('#orderSearch').value.trim().toLowerCase();
  const status = document.querySelector('#orderStatus').value;
  const rows = orders
    .filter(order => (!status || order.status === status)
      && `${order.id} ${order.vendorName} ${order.items.map(item => item.name).join(' ')}`.toLowerCase().includes(query))
    .sort((a, b) => b.date.localeCompare(a.date));

  const visibleRows = orderPagination.render(rows, order => `
    <tr>
      <td><b>${escapeHtml(order.id)}</b><br><small class="muted">${escapeHtml(order.requisitionId || (order.procurementType === 'Service Purchase Order' ? order.procurementType : 'Legacy order'))}</small></td>
      <td>${escapeHtml(order.vendorName)}<br><small class="muted">${escapeHtml(order.vendorType)}${order.vendorCategory ? ` · ${escapeHtml(order.vendorCategory)}` : ''}</small></td>
      <td>${order.items.map(item => escapeHtml(item.name)).join(', ')}</td>
      <td>${escapeHtml(order.date)}</td><td>${escapeHtml(order.dueDate || order.expected || '—')}</td><td><b>${money(orderTotal(order))}</b></td>
      <td><span class="${statusClass(order.status)}">${escapeHtml(order.status)}</span></td>
      <td><div class="table-actions">
        <button class="link-btn" data-action="view" data-id="${escapeHtml(order.id)}">View</button>
        ${order.status === 'Approved' && order.procurementType !== 'Service Purchase Order' ? `<button class="link-btn" data-action="place-order" data-id="${escapeHtml(order.id)}">Mark order placed</button>` : ''}
        ${order.status === 'Ordered' && order.procurementType !== 'Service Purchase Order' ? `<button class="link-btn" data-action="receive" data-id="${escapeHtml(order.id)}">Attach invoice & receive</button>` : ''}
        ${['Pending Finance', 'Approved', 'Ordered'].includes(order.status) ? `<button class="link-btn danger-link" data-action="cancel" data-id="${escapeHtml(order.id)}">Cancel</button>` : ''}
      </div></td>
    </tr>`);
  document.querySelector('#ordersBody').innerHTML = rows.length ? visibleRows : '<tr><td colspan="8" class="empty">No matching purchase orders.</td></tr>';
}

function persist(updatedOrders, updatedRequisitions = requisitions) {
  try {
    saveProcurement(updatedOrders, updatedRequisitions, demoManager.branchId);
  } catch (error) {
    toast(`Could not save purchasing changes: ${error.message}`);
    return false;
  }
  orders = updatedOrders;
  requisitions = updatedRequisitions;
  return true;
}

function nextServiceOrderId() {
  const prefix = `SPO-${new Date().getFullYear()}-`;
  const next = Math.max(0, ...orders
    .filter(order => order.id.startsWith(prefix))
    .map(order => Number(order.id.slice(prefix.length)) || 0)) + 1;
  return `${prefix}${String(next).padStart(3, '0')}`;
}

function openServiceOrderModal() {
  const today = manilaDate();
  const period = today.slice(0, 7);
  openModal('Create Service Purchase Order', `
    <p class="muted">Submit an electricity or water bill to Finance. Payment must wait for Finance approval.</p>
    <div class="form-grid" style="margin-top:14px">
      <div class="field"><label>Utility *</label><select id="serviceType" required><option>Electricity</option><option>Water</option></select></div>
      <div class="field"><label>Provider *</label><input id="serviceProvider" placeholder="Utility provider name" required></div>
      <div class="field"><label>Account number *</label><input id="serviceAccount" required></div>
      <div class="field"><label>Billing period *</label><input id="servicePeriod" type="month" value="${period}" required></div>
      <div class="field"><label>Due date *</label><input id="serviceDueDate" type="date" required></div>
      <div class="field"><label>Amount due (₱) *</label><input id="serviceAmount" type="number" min=".01" step=".01" required></div>
      <div class="field full"><label>Bill / statement *</label><input id="serviceBillFile" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required></div>
      <div class="field full"><label>Notes</label><textarea id="serviceNotes" rows="2" placeholder="Optional"></textarea></div>
    </div>`,
  'Submit to Finance', saveServiceOrder);
}

async function saveServiceOrder() {
  const serviceType = document.querySelector('#serviceType').value;
  const provider = document.querySelector('#serviceProvider').value.trim();
  const accountNumber = document.querySelector('#serviceAccount').value.trim();
  const billingPeriod = document.querySelector('#servicePeriod').value;
  const dueDate = document.querySelector('#serviceDueDate').value;
  const amount = Number(document.querySelector('#serviceAmount').value);
  const file = document.querySelector('#serviceBillFile').files[0];
  if (!provider || !accountNumber || !billingPeriod || !dueDate || !Number.isFinite(amount) || amount <= 0 || !file) {
    toast('Complete all required service bill fields and attach the bill.');
    return;
  }
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    toast('Bill must be a PDF, JPEG, PNG, or WebP file.');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    toast('Bill file must be 2 MB or smaller in this browser prototype.');
    return;
  }

  try {
    const dataUrl = await fileAsDataUrl(file);
    const submittedAt = new Date().toISOString();
    const order = {
      id: nextServiceOrderId(),
      branchId: demoManager.branchId,
      branchName: demoManager.branchName,
      requisitionId: '',
      requestedBy: demoManager.fullName,
      sourceType: 'service_bill',
      procurementType: 'Service Purchase Order',
      serviceType,
      vendorType: 'Utility Provider',
      vendorCategory: '',
      vendorName: provider,
      accountNumber,
      billingPeriod,
      dueDate,
      date: submittedAt.slice(0, 10),
      expected: dueDate,
      status: 'Pending Finance',
      financeStatus: 'Pending',
      financeSubmittedAt: submittedAt,
      items: [{ name: `${serviceType} Bill · ${billingPeriod}`, qty: 1, unit: 'bill', price: amount }],
      invoice: {
        fileName: file.name,
        mimeType: file.type,
        dataUrl,
        attachedAt: submittedAt,
        attachedBy: demoManager.id,
      },
      notes: document.querySelector('#serviceNotes').value.trim(),
    };
    if (!persist([...orders, order])) return;
    closeModal();
    renderOrders();
    toast(`${order.id} submitted to Finance for approval.`);
  } catch (error) {
    toast(`Could not submit Service Purchase Order: ${error.message}`);
  }
}

function updateOrder(order, status) {
  if (!persist(orders.map(item => item.id === order.id ? { ...item, status } : item))) return;
  renderOrders();
}

function placeOrder(order) {
  if (order.status !== 'Approved') return;
  const updatedOrder = { ...order, status: 'Ordered', placedAt: new Date().toISOString() };
  if (!persist(orders.map(item => item.id === order.id ? updatedOrder : item))) return;
  renderOrders();
  recordAudit('Placed purchase order', 'Purchasing', order.id, `Order placed with ${order.vendorName || 'the vendor'}.`);
  toast(`${order.id} marked as placed.`);
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The selected invoice could not be read.'));
    reader.readAsDataURL(file);
  });
}

function openReceiveModal(order) {
  if (order.status !== 'Ordered') return;
  openModal(`Confirm receipt · ${order.id}`, `
    <p class="muted">Attach the Maxim Acknowledgement Receipt or store invoice. Confirming receipt records this purchase for Inventory and Finance.</p>
    <div class="form-grid" style="margin-top:14px">
      <div class="field"><label>Received date *</label><input id="receivedDate" type="date" value="${manilaDate()}" required></div>
      <div class="field"><label>Purchase invoice / acknowledgement receipt *</label><input id="invoiceFile" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" required></div>
      <div class="field full"><label>Discrepancy notes</label><textarea id="discrepancyNotes" rows="2" placeholder="Optional"></textarea></div>
    </div>`,
  'Confirm received', () => confirmReceipt(order));
}

async function confirmReceipt(order) {
  const file = document.querySelector('#invoiceFile').files[0];
  const receivedDate = document.querySelector('#receivedDate').value;
  if (!file || !receivedDate) {
    toast('Select an invoice and received date before confirming receipt.');
    return;
  }
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    toast('Invoice must be a PDF, JPEG, PNG, or WebP file.');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    toast('Invoice file must be 2 MB or smaller in this browser prototype.');
    return;
  }

  try {
    const dataUrl = await fileAsDataUrl(file);
    const updatedOrder = {
      ...order,
      invoice: {
        fileName: file.name,
        mimeType: file.type,
        dataUrl,
        attachedAt: new Date().toISOString(),
        attachedBy: demoManager.id,
      },
      discrepancyNotes: document.querySelector('#discrepancyNotes').value.trim(),
      received: receivedDate,
      status: 'Received',
    };
    if (!persist(orders.map(item => item.id === order.id ? updatedOrder : item))) return;
    recordPurchaseReceipt(updatedOrder); // Integration: received goods are added to Inventory stock
    markShortageDelivered(updatedOrder, requisitions); // and an Operations shortage it covered is closed
    closeModal();
    renderOrders();
    toast(`${order.id} confirmed received with invoice attached.`);
  } catch (error) {
    toast(error.message);
  }
}

function viewOrder(order) {
  const requisition = requisitions.find(item => item.id === order.requisitionId);
  const invoice = order.invoice?.dataUrl
    ? `<p><b>Invoice:</b> <a class="link-btn" href="${escapeHtml(order.invoice.dataUrl)}" download="${escapeHtml(order.invoice.fileName)}">${escapeHtml(order.invoice.fileName)}</a></p>`
    : '<p><b>Invoice:</b> No invoice attached.</p>';
  const serviceDetails = order.procurementType === 'Service Purchase Order'
    ? `<p><b>Utility:</b> ${escapeHtml(order.serviceType)}<br>
      <b>Account number:</b> ${escapeHtml(order.accountNumber)}<br>
      <b>Billing period:</b> ${escapeHtml(order.billingPeriod)}</p>`
    : '';
  const requisitionLabel = order.requisitionId || (order.procurementType === 'Service Purchase Order'
    ? 'Not applicable (service bill)'
    : 'Legacy order');
  openModal(`Purchase Order · ${order.id}`, `
    <p>${order.poName ? `<b>PO name:</b> ${escapeHtml(order.poName)}<br>` : ''}<b>Branch:</b> ${escapeHtml(order.branchName || demoManager.branchName)}<br>
      <b>Requisition:</b> ${escapeHtml(requisitionLabel)}<br>
      <b>Vendor:</b> ${escapeHtml(order.vendorName)} (${escapeHtml(order.vendorType)}${order.vendorCategory ? ` · ${escapeHtml(order.vendorCategory)}` : ''})<br>
      <b>Procurement type:</b> ${escapeHtml(order.procurementType || 'Spot Purchasing')}<br>
      <b>Status:</b> ${escapeHtml(order.status)}<br>
      <b>Finance:</b> ${escapeHtml(order.financeStatus || (order.status === 'Received' ? 'Approved (legacy)' : 'Not recorded'))}<br>
      <b>PO date:</b> ${escapeHtml(order.date)}<br>
      <b>${order.procurementType === 'Service Purchase Order' ? 'Due date' : 'Estimated delivery'}:</b> ${escapeHtml(order.dueDate || order.expected || '—')}<br>
      <b>Received date:</b> ${escapeHtml(order.received || '—')}</p>
    ${serviceDetails}
    <div class="line-items"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Unit cost</th><th>Amount</th></tr></thead><tbody>${order.items.map(item => `<tr><td>${escapeHtml(item.name)}</td><td>${item.qty}</td><td>${escapeHtml(item.unit)}</td><td>${money(item.price)}</td><td>${money(item.qty * item.price)}</td></tr>`).join('')}</tbody></table></div>
    <p style="text-align:right"><b>Total: ${money(orderTotal(order))}</b></p>
    ${invoice}
    ${order.discrepancyNotes ? `<p><b>Discrepancy:</b> ${escapeHtml(order.discrepancyNotes)}</p>` : ''}
    <p class="muted">${escapeHtml(order.notes || requisition?.reason || 'No additional notes.')}</p>`,
  'Close', closeModal);
  document.querySelector('#modalSave').style.display = 'none';
  document.querySelector('#cancel-modal').textContent = 'Close';
}

document.querySelector('#orderSearch').addEventListener('input', () => {
  orderPagination.reset();
  renderOrders();
});
document.querySelector('#orderStatus').addEventListener('change', () => {
  orderPagination.reset();
  renderOrders();
});
document.querySelector('#ordersBody').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const order = orders.find(item => item.id === button.dataset.id);
  if (!order) return;
  switch (button.dataset.action) {
    case 'view':
      viewOrder(order);
      break;
    case 'place-order':
      placeOrder(order);
      break;
    case 'receive':
      openReceiveModal(order);
      break;
    case 'cancel':
      if (confirm(`Cancel ${order.id}?`)) {
        updateOrder(order, 'Cancelled');
        recordAudit('Cancelled purchase order', 'Purchasing', order.id, `${order.id} was cancelled.`);
      }
      break;
    default:
      break;
  }
});

renderOrders();

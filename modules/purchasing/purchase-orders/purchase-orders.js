import { initializeLayout } from '../components/purchasing-layout.js';
import { loadSuppliers, loadOrders, saveProcurement, getSupplier, orderTotal, money, escapeHtml } from '../data/procurement-store.js';

initializeLayout('purchase-orders', 'Purchase Orders');

let suppliers = loadSuppliers();
let orders = loadOrders();
const modal = document.querySelector('#modal');

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function openModal(title, body, onSave) {
  document.querySelector('#modalTitle').textContent = title;
  document.querySelector('#modalBody').innerHTML = body;
  modal.classList.add('open');
  document.querySelector('#modalSave').style.display = '';
  document.querySelector('#modalSave').onclick = onSave;
  document.querySelector('#cancel-modal').textContent = 'Cancel';
}

function closeModal() {
  modal.classList.remove('open');
}

document.querySelector('#close-modal').addEventListener('click', closeModal);
document.querySelector('#cancel-modal').addEventListener('click', closeModal);

function renderOrders() {
  const query = document.querySelector('#orderSearch').value.toLowerCase();
  const status = document.querySelector('#orderStatus').value;
  const rows = orders
    .filter(order => (!status || order.status === status)
      && `${order.id} ${getSupplier(suppliers, order.supplierId).name} ${order.items.map(item => item.name).join(' ')}`.toLowerCase().includes(query))
    .sort((a, b) => b.date.localeCompare(a.date));

  document.querySelector('#ordersBody').innerHTML = rows.length ? rows.map(order => `
    <tr>
      <td><b>${escapeHtml(order.id)}</b></td>
      <td>${escapeHtml(getSupplier(suppliers, order.supplierId).name)}<br><small class="muted">${escapeHtml(order.source)}</small></td>
      <td>${order.items.map(item => escapeHtml(item.name)).join(', ')}</td><td>${order.date}</td><td>${order.expected || '—'}</td><td><b>${money(orderTotal(order))}</b></td>
      <td><span class="status ${order.status}">${order.status}</span></td>
      <td><div class="table-actions"><button class="link-btn" data-view="${order.id}">View</button>${order.status === 'Pending' ? `<button class="link-btn" data-status="Approved" data-id="${order.id}">Approve</button>` : ''}${['Approved', 'Pending'].includes(order.status) ? `<button class="link-btn" data-status="Received" data-id="${order.id}">Receive</button><button class="link-btn" style="color:var(--danger)" data-status="Cancelled" data-id="${order.id}">Cancel</button>` : ''}</div></td>
    </tr>`).join('') : '<tr><td colspan="8" class="empty">No matching purchase orders.</td></tr>';
}

function itemRow() {
  return `<td><input class="it-name" placeholder="e.g. Bread flour"></td><td><input class="it-qty" type="number" min=".01" step=".01" value="1"></td><td><select class="it-unit"><option>kg</option><option>g</option><option>liters</option><option>pieces</option><option>sacks</option><option>cans</option><option>boxes</option></select></td><td><input class="it-price" type="number" min="0" step=".01" value="0"></td><td><button class="link-btn remove-row" type="button">×</button></td>`;
}

function calculateTotal() {
  let total = 0;
  document.querySelectorAll('#itemRows tr').forEach(row => {
    total += (Number(row.querySelector('.it-qty')?.value) || 0) * (Number(row.querySelector('.it-price')?.value) || 0);
  });
  const target = document.querySelector('#poTotal');
  if (target) target.textContent = money(total);
}

function openOrderModal() {
  const active = suppliers.filter(supplier => supplier.active);
  if (!active.length) {
    toast('Add an active supplier first.');
    return;
  }
  openModal('Create Purchase Order', `
    <div class="form-grid">
      <div class="field"><label>Supplier / Source *</label><select id="fSupplier">${active.map(supplier => `<option value="${supplier.id}">${escapeHtml(supplier.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Procurement Type *</label><select id="fSource"><option>Scheduled bulk order</option><option>Emergency purchase</option><option>Spot purchase</option></select></div>
      <div class="field"><label>Order Date *</label><input id="fDate" type="date" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="field"><label>Expected Delivery</label><input id="fExpected" type="date"></div>
      <div class="field full"><label>Notes</label><textarea id="fNotes" rows="2"></textarea></div>
    </div>
    <div class="line-items"><table><thead><tr><th>Ingredient / Item</th><th>Qty</th><th>Unit</th><th>Unit Price (₱)</th><th></th></tr></thead><tbody id="itemRows"><tr>${itemRow()}</tr></tbody></table></div>
    <button class="btn small" id="add-item" style="margin-top:9px" type="button">＋ Add item</button><p class="muted" style="text-align:right">Estimated total: <b id="poTotal">₱0.00</b></p>`, saveOrder);

  document.querySelector('#modalSave').textContent = 'Create Purchase Order';
  document.querySelector('#itemRows').addEventListener('input', calculateTotal);
  document.querySelector('#itemRows').addEventListener('click', event => {
    if (event.target.matches('.remove-row')) { event.target.closest('tr').remove(); calculateTotal(); }
  });
  document.querySelector('#add-item').addEventListener('click', () => {
    const row = document.createElement('tr');
    row.innerHTML = itemRow();
    document.querySelector('#itemRows').appendChild(row);
  });
  calculateTotal();
}

function saveOrder() {
  const items = [...document.querySelectorAll('#itemRows tr')].map(row => ({
    name: row.querySelector('.it-name').value.trim(),
    qty: Number(row.querySelector('.it-qty').value),
    unit: row.querySelector('.it-unit').value,
    price: Number(row.querySelector('.it-price').value),
  }));
  if (!items.length || items.some(item => !item.name || item.qty <= 0 || item.price < 0)) {
    toast('Complete each item row with a valid name, quantity, and price.');
    return;
  }
  const numbers = orders.map(order => Number(order.id.split('-').pop()) || 0);
  const id = `PO-${new Date().getFullYear()}-${String(Math.max(0, ...numbers) + 1).padStart(3, '0')}`;
  orders.push({
    id, supplierId: Number(document.querySelector('#fSupplier').value),
    source: document.querySelector('#fSource').value, date: document.querySelector('#fDate').value,
    expected: document.querySelector('#fExpected').value, status: 'Pending', items,
    notes: document.querySelector('#fNotes').value,
  });
  saveProcurement(suppliers, orders);
  closeModal();
  renderOrders();
  toast('Purchase order created and set to Pending.');
}

function setStatus(id, status) {
  const order = orders.find(item => item.id === id);
  if (!order) return;
  order.status = status;
  if (status === 'Received') order.received = new Date().toISOString().slice(0, 10);
  saveProcurement(suppliers, orders);
  renderOrders();
  toast(`${id} marked ${status.toLowerCase()}.`);
}

document.querySelector('#new-order').addEventListener('click', openOrderModal);
document.querySelector('#orderSearch').addEventListener('input', renderOrders);
document.querySelector('#orderStatus').addEventListener('change', renderOrders);
document.querySelector('#ordersBody').addEventListener('click', event => {
  const statusButton = event.target.closest('[data-status]');
  if (statusButton) setStatus(statusButton.dataset.id, statusButton.dataset.status);
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    const order = orders.find(item => item.id === viewButton.dataset.view);
    openModal(`Purchase Order · ${order.id}`, `
      <p><b>Supplier:</b> ${escapeHtml(getSupplier(suppliers, order.supplierId).name)}<br><b>Source:</b> ${escapeHtml(order.source)}<br><b>Status:</b> ${order.status}<br><b>Order date:</b> ${order.date}<br><b>Expected delivery:</b> ${order.expected || '—'}</p>
      <div class="line-items"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Unit cost</th><th>Amount</th></tr></thead><tbody>${order.items.map(item => `<tr><td>${escapeHtml(item.name)}</td><td>${item.qty}</td><td>${escapeHtml(item.unit)}</td><td>${money(item.price)}</td><td>${money(item.qty * item.price)}</td></tr>`).join('')}</tbody></table></div>
      <p style="text-align:right"><b>Total: ${money(orderTotal(order))}</b></p><p class="muted">${escapeHtml(order.notes || 'No additional notes.')}</p>`, closeModal);
    document.querySelector('#modalSave').style.display = 'none';
    document.querySelector('#cancel-modal').textContent = 'Close';
  }
});

renderOrders();

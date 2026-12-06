import { initializeLayout } from '../components/purchasing-layout.js';
import { loadSuppliers, loadOrders, saveProcurement, orderTotal, money, escapeHtml } from '../data/procurement-store.js';

initializeLayout('suppliers', 'Suppliers');

let suppliers = loadSuppliers();
const orders = loadOrders();
const modal = document.querySelector('#modal');

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function closeModal() { modal.classList.remove('open'); }
document.querySelector('#close-modal').addEventListener('click', closeModal);
document.querySelector('#cancel-modal').addEventListener('click', closeModal);

function renderSuppliers() {
  const active = suppliers.filter(supplier => supplier.active).length;
  const preferred = suppliers.filter(supplier => supplier.preferred && supplier.active).length;
  document.querySelector('#supplierKpis').innerHTML = [
    ['Active Suppliers', active], ['Approved / Preferred', preferred],
    ['Emergency Sources', suppliers.filter(supplier => !supplier.preferred && supplier.active).length],
    ['Suppliers Recorded', suppliers.length],
  ].map(([label, value]) => `<article class="card kpi"><div class="kpi-top">${label}</div><strong>${value}</strong></article>`).join('');

  document.querySelector('#supplierCards').innerHTML = suppliers.map(supplier => {
    const received = orders.filter(order => order.supplierId === supplier.id && order.status === 'Received');
    const spend = received.reduce((sum, order) => sum + orderTotal(order), 0);
    const count = orders.filter(order => order.supplierId === supplier.id).length;
    return `<article class="card supplier-card"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${escapeHtml(supplier.name)}</h3><span class="tag">${supplier.preferred ? 'Approved' : 'Spot / Emergency'}</span></div><p>${escapeHtml(supplier.categories || 'No category specified')}</p><p>☎ ${escapeHtml(supplier.contact || 'No contact')}<br>✉ ${escapeHtml(supplier.email || 'No email')}</p><div class="supplier-meta"><span>${supplier.lead} day lead time<br><b>${count} orders</b></span><span>Received spend<br><b>${money(spend)}</b></span></div><div class="actions" style="margin-top:12px"><button class="btn small" data-edit="${supplier.id}">Edit</button><button class="btn small" data-toggle="${supplier.id}">${supplier.active ? 'Deactivate' : 'Activate'}</button></div></article>`;
  }).join('');
}

function openSupplierModal(id) {
  const supplier = suppliers.find(item => item.id === id) || {};
  document.querySelector('#modalTitle').textContent = id ? 'Edit Supplier' : 'Add Supplier';
  document.querySelector('#modalBody').innerHTML = `<div class="form-grid"><div class="field"><label>Supplier Name *</label><input id="sName" value="${escapeHtml(supplier.name || '')}" required></div><div class="field"><label>Contact Number</label><input id="sContact" value="${escapeHtml(supplier.contact || '')}"></div><div class="field"><label>Email</label><input id="sEmail" value="${escapeHtml(supplier.email || '')}"></div><div class="field"><label>Categories Supplied</label><input id="sCats" value="${escapeHtml(supplier.categories || '')}" placeholder="Flour, dairy, packaging"></div><div class="field"><label>Typical Lead Time (days)</label><input id="sLead" type="number" min="0" value="${supplier.lead ?? 1}"></div><div class="field"><label>Supplier Type</label><select id="sPreferred"><option value="true" ${supplier.preferred !== false ? 'selected' : ''}>Preferred / Approved</option><option value="false" ${supplier.preferred === false ? 'selected' : ''}>Emergency / Spot source</option></select></div><div class="field"><label>Account Status</label><select id="sActive"><option value="true" ${supplier.active !== false ? 'selected' : ''}>Active</option><option value="false" ${supplier.active === false ? 'selected' : ''}>Inactive</option></select></div></div>`;
  modal.classList.add('open');
  document.querySelector('#modalSave').onclick = () => {
    const name = document.querySelector('#sName').value.trim();
    if (!name) { toast('Supplier name is required.'); return; }
    const data = {
      id: id || Math.max(0, ...suppliers.map(item => item.id)) + 1,
      name,
      contact: document.querySelector('#sContact').value,
      email: document.querySelector('#sEmail').value,
      categories: document.querySelector('#sCats').value,
      lead: Number(document.querySelector('#sLead').value) || 0,
      preferred: document.querySelector('#sPreferred').value === 'true',
      active: document.querySelector('#sActive').value === 'true',
    };
    suppliers = id ? suppliers.map(item => item.id === id ? data : item) : [...suppliers, data];
    saveProcurement(suppliers, orders);
    closeModal();
    renderSuppliers();
    toast('Supplier details saved.');
  };
}

document.querySelector('#add-supplier').addEventListener('click', () => openSupplierModal());
document.querySelector('#supplierCards').addEventListener('click', event => {
  const edit = event.target.closest('[data-edit]');
  if (edit) openSupplierModal(Number(edit.dataset.edit));
  const toggle = event.target.closest('[data-toggle]');
  if (toggle) {
    const supplier = suppliers.find(item => item.id === Number(toggle.dataset.toggle));
    supplier.active = !supplier.active;
    saveProcurement(suppliers, orders);
    renderSuppliers();
    toast('Supplier status updated.');
  }
});

renderSuppliers();

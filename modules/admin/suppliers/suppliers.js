import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getSuppliers } from '../data/admin-repository.js';
import { bindDialogDismiss, confirmAction, emptyTableRow, escapeHtml, openDialog, showToast } from '../components/admin-ui.js';

initializeAdminLayout('suppliers', 'Suppliers');
let suppliers = getSuppliers();
let editingId = null;

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Suppliers</h1><p class="page-description">Maintain supplier contacts and the ingredients they provide.</p><span class="sample-note">Static sample data · connected to Purchasing and Inventory</span></div><button id="add-supplier" class="button button-primary" type="button">${icon('plus')} Add supplier</button></div>
  <section id="supplier-summary" class="summary-grid" aria-label="Supplier summary"></section>
  <section class="surface" aria-label="Suppliers"><div class="toolbar toolbar-single-filter"><div class="search-field">${icon('search')}<label class="skip-link" for="supplier-search">Search suppliers</label><input id="supplier-search" type="search" placeholder="Search supplier, ingredient, address, or ID"></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Supplier</th><th>Contact</th><th>Address</th><th>Supplied ingredients</th><th>Actions</th></tr></thead><tbody id="supplier-rows"></tbody></table></div><div class="table-footer"><span id="supplier-count"></span><span>Multiple ingredients are supported</span></div></section>
  <dialog id="supplier-dialog" aria-labelledby="supplier-dialog-title"><form id="supplier-form"><div class="dialog-header"><div><h2 id="supplier-dialog-title">Add supplier</h2><p>Keep purchasing and inventory contact data current.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field">Supplier ID<input id="supplier-id" name="id" required placeholder="SUP-000"></label><label class="field">Supplier name<input id="supplier-name" name="name" required></label><label class="field">Contact number<input id="supplier-phone" name="phone" type="tel" required></label><label class="field">Email<input id="supplier-email" name="email" type="email" required></label><label class="field field-span">Address<textarea id="supplier-address" name="address" required></textarea></label><label class="field field-span">Supplied ingredients <span class="field-help">Separate multiple ingredients with commas.</span><textarea id="supplier-ingredients" name="ingredients" required placeholder="Bread flour, Cake flour, Yeast"></textarea></label></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Save supplier</button></div></form></dialog>`;

const dialog = document.querySelector('#supplier-dialog'); const form = document.querySelector('#supplier-form'); const search = document.querySelector('#supplier-search');
bindDialogDismiss(dialog);
function renderSummary() {
  const ingredients = new Set(suppliers.flatMap(supplier => supplier.ingredients.map(item => item.toLowerCase()))).size;
  const locations = new Set(suppliers.map(supplier => supplier.address.split(',').at(-1).trim())).size;
  const items = [['Total suppliers', suppliers.length, 'Active supplier records'], ['Supplied ingredients', ingredients, 'Unique stocked items'], ['Supplier locations', locations, 'Regions represented']];
  document.querySelector('#supplier-summary').innerHTML = items.map(([label, value, detail]) => `<article class="summary-card"><span class="summary-card-label">${label}</span><strong class="summary-card-value">${value}</strong><span class="summary-card-detail">${detail}</span></article>`).join('');
}
function visibleSuppliers() { const term = search.value.trim().toLowerCase(); return suppliers.filter(supplier => !term || [supplier.id, supplier.name, supplier.phone, supplier.email, supplier.address, ...supplier.ingredients].some(value => value.toLowerCase().includes(term))); }
function renderTable() {
  const visible = visibleSuppliers();
  document.querySelector('#supplier-rows').innerHTML = visible.length ? visible.map(supplier => `<tr><td class="primary-cell"><strong>${escapeHtml(supplier.name)}</strong><small>${escapeHtml(supplier.id)}</small></td><td class="primary-cell"><strong>${escapeHtml(supplier.phone)}</strong><small>${escapeHtml(supplier.email)}</small></td><td class="description-cell">${escapeHtml(supplier.address)}</td><td class="description-cell">${supplier.ingredients.map(escapeHtml).join(', ')}</td><td><div class="actions"><button class="button button-icon" type="button" data-edit="${escapeHtml(supplier.id)}" aria-label="Edit ${escapeHtml(supplier.name)}">${icon('edit')}</button><button class="button button-icon button-danger" type="button" data-delete="${escapeHtml(supplier.id)}" aria-label="Delete ${escapeHtml(supplier.name)}">${icon('trash')}</button></div></td></tr>`).join('') : emptyTableRow(5);
  document.querySelector('#supplier-count').textContent = `Showing ${visible.length} of ${suppliers.length} suppliers`;
}
function render() { renderSummary(); renderTable(); }
function openSupplierForm(supplier = null) {
  editingId = supplier?.id || null; form.reset(); document.querySelector('#supplier-dialog-title').textContent = supplier ? 'Edit supplier' : 'Add supplier';
  ['id', 'name', 'phone', 'email', 'address'].forEach(key => { document.querySelector(`#supplier-${key}`).value = supplier?.[key] || ''; });
  document.querySelector('#supplier-ingredients').value = supplier?.ingredients.join(', ') || ''; openDialog(dialog, '#supplier-id');
}
document.querySelector('#add-supplier').addEventListener('click', () => openSupplierForm()); search.addEventListener('input', renderTable);
document.querySelector('#supplier-rows').addEventListener('click', async event => {
  const edit = event.target.closest('[data-edit]'); const remove = event.target.closest('[data-delete]');
  if (edit) openSupplierForm(suppliers.find(supplier => supplier.id === edit.dataset.edit));
  if (remove) { const supplier = suppliers.find(item => item.id === remove.dataset.delete); if (await confirmAction({ title: 'Delete supplier?', message: `${supplier.name} will be removed from this static supplier list.` })) { suppliers = suppliers.filter(item => item.id !== supplier.id); render(); showToast('Supplier deleted.'); } }
});
form.addEventListener('submit', event => {
  event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const id = data.id.trim().toUpperCase(); const ingredients = data.ingredients.split(',').map(item => item.trim()).filter(Boolean);
  document.querySelector('#supplier-id').setCustomValidity(suppliers.some(supplier => supplier.id.toLowerCase() === id.toLowerCase() && supplier.id !== editingId) ? 'Supplier ID must be unique.' : '');
  document.querySelector('#supplier-ingredients').setCustomValidity(ingredients.length ? '' : 'Enter at least one ingredient.');
  if (!form.reportValidity()) return;
  const record = { id, name: data.name.trim(), phone: data.phone.trim(), email: data.email.trim(), address: data.address.trim(), ingredients };
  if (editingId) suppliers[suppliers.findIndex(supplier => supplier.id === editingId)] = record; else suppliers.unshift(record);
  dialog.close(); render(); showToast(editingId ? 'Supplier updated.' : 'Supplier added.');
});
render();

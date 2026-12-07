import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getProducts } from '../data/admin-repository.js';
import { bindDialogDismiss, confirmAction, emptyTableRow, escapeHtml, formatCurrency, openDialog, showToast, statusClass } from '../components/admin-ui.js';

initializeAdminLayout('catalog', 'Products');
let products = getProducts();
let editingId = null;

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Products</h1><p class="page-description">Maintain the bakery’s product catalog and selling prices.</p><span class="sample-note">Static sample data · shared with Sales, Inventory, Operations, and Finance</span></div><button id="add-product" class="button button-primary" type="button">${icon('plus')} Add product</button></div>
  <section id="product-summary" class="summary-grid" aria-label="Product summary"></section>
  <section class="surface" aria-label="Products"><div class="toolbar"><div class="search-field">${icon('search')}<label class="skip-link" for="product-search">Search products</label><input id="product-search" type="search" placeholder="Search product, description, or ID"></div><select id="category-filter" aria-label="Filter by category"><option value="">All categories</option></select><select id="availability-filter" aria-label="Filter by availability"><option value="">All availability</option><option value="available">Available</option><option value="unavailable">Unavailable</option></select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Category</th><th>Description</th><th>Selling price</th><th>Status</th><th>Actions</th></tr></thead><tbody id="product-rows"></tbody></table></div><div class="table-footer"><span id="product-count"></span><span>Prices shown in Philippine pesos</span></div></section>
  <dialog id="product-dialog" aria-labelledby="product-dialog-title"><form id="product-form"><div class="dialog-header"><div><h2 id="product-dialog-title">Add product</h2><p>Product updates are reflected across connected modules.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field">Product ID<input id="product-id" name="id" required placeholder="PRD-000"></label><label class="field">Product name<input id="product-name" name="name" required></label><label class="field">Category<input id="product-category" name="category" required placeholder="Bread"></label><label class="field">Selling price<input id="product-price" name="price" type="number" min="0.01" step="0.01" required></label><label class="field field-span">Description<textarea id="product-description" name="description" required></textarea></label><label class="field field-span">Status<select id="product-status" name="status"><option value="available">Available</option><option value="unavailable">Unavailable</option></select></label></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Save product</button></div></form></dialog>`;

const dialog = document.querySelector('#product-dialog');
const form = document.querySelector('#product-form');
const search = document.querySelector('#product-search');
const categoryFilter = document.querySelector('#category-filter');
const availabilityFilter = document.querySelector('#availability-filter');
bindDialogDismiss(dialog);

function renderCategories() {
  const current = categoryFilter.value;
  const categories = [...new Set(products.map(product => product.category))].sort();
  categoryFilter.innerHTML = `<option value="">All categories</option>${categories.map(category => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('')}`;
  categoryFilter.value = categories.includes(current) ? current : '';
}

function renderSummary() {
  const prices = products.map(product => product.price);
  const priceRange = products.length ? `${formatCurrency(Math.min(...prices))}–${formatCurrency(Math.max(...prices))}` : '—';
  const items = [['Total products', products.length, 'Catalog records'], ['Available', products.filter(product => product.status === 'available').length, 'Ready to sell'], ['Categories', new Set(products.map(product => product.category)).size, 'Product groupings'], ['Price range', priceRange, 'Lowest to highest']];
  document.querySelector('#product-summary').innerHTML = items.map(([label, value, detail]) => `<article class="summary-card"><span class="summary-card-label">${label}</span><strong class="summary-card-value">${value}</strong><span class="summary-card-detail">${detail}</span></article>`).join('');
}

function visibleProducts() {
  const term = search.value.trim().toLowerCase();
  return products.filter(product => (!term || [product.id, product.name, product.description].some(value => value.toLowerCase().includes(term))) && (!categoryFilter.value || product.category === categoryFilter.value) && (!availabilityFilter.value || product.status === availabilityFilter.value));
}

function renderTable() {
  const visible = visibleProducts();
  document.querySelector('#product-rows').innerHTML = visible.length ? visible.map(product => `<tr><td class="primary-cell"><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.id)}</small></td><td><span class="category-chip">${escapeHtml(product.category)}</span></td><td class="description-cell">${escapeHtml(product.description)}</td><td><strong>${formatCurrency(product.price)}</strong></td><td><span class="status-badge ${statusClass(product.status)}">${escapeHtml(product.status)}</span></td><td><div class="actions"><button class="button button-icon" type="button" data-edit="${escapeHtml(product.id)}" aria-label="Edit ${escapeHtml(product.name)}">${icon('edit')}</button><button class="button button-icon button-danger" type="button" data-delete="${escapeHtml(product.id)}" aria-label="Delete ${escapeHtml(product.name)}">${icon('trash')}</button></div></td></tr>`).join('') : emptyTableRow(6);
  document.querySelector('#product-count').textContent = `Showing ${visible.length} of ${products.length} products`;
}

function render() { renderCategories(); renderSummary(); renderTable(); }
function openProductForm(product = null) {
  editingId = product?.id || null; form.reset();
  document.querySelector('#product-dialog-title').textContent = product ? 'Edit product' : 'Add product';
  ['id', 'name', 'category', 'price', 'description', 'status'].forEach(key => { document.querySelector(`#product-${key}`).value = product?.[key] ?? (key === 'status' ? 'available' : ''); });
  openDialog(dialog, '#product-id');
}

document.querySelector('#add-product').addEventListener('click', () => openProductForm());
[search, categoryFilter, availabilityFilter].forEach(control => control.addEventListener('input', renderTable));
document.querySelector('#product-rows').addEventListener('click', async event => {
  const edit = event.target.closest('[data-edit]'); const remove = event.target.closest('[data-delete]');
  if (edit) openProductForm(products.find(product => product.id === edit.dataset.edit));
  if (remove) { const product = products.find(item => item.id === remove.dataset.delete); if (await confirmAction({ title: 'Delete product?', message: `${product.name} will be removed from this static catalog.` })) { products = products.filter(item => item.id !== product.id); render(); showToast('Product deleted.'); } }
});
form.addEventListener('submit', event => {
  event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const id = data.id.trim().toUpperCase();
  document.querySelector('#product-id').setCustomValidity(products.some(product => product.id.toLowerCase() === id.toLowerCase() && product.id !== editingId) ? 'Product ID must be unique.' : '');
  if (!form.reportValidity()) return;
  const record = { id, name: data.name.trim(), category: data.category.trim(), price: Number(data.price), description: data.description.trim(), status: data.status };
  if (editingId) products[products.findIndex(product => product.id === editingId)] = record; else products.unshift(record);
  dialog.close(); render(); showToast(editingId ? 'Product updated.' : 'Product added.');
});
render();

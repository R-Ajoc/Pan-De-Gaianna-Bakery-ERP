import { initializeLayout } from './purchasing-layout.js';
import {
  demoManager, loadInventoryAlerts, loadOrders, loadRequisitions, saveProcurement, escapeHtml, manilaDate,
} from './procurement-store.js';
import { createTablePagination } from './table-pagination.js';
import { syncShortagesToPurchasing, markShortageArranged } from '../../../integration/services/operations-handoffs.js';
import { recordAudit } from '../../../core/api/audit.js';

initializeLayout('requisitions', 'Requisitions');
// Integration: Operations shortage reports appear here as alerts ("Baker feedback").
try { syncShortagesToPurchasing(); } catch (error) { console.warn('[integration] Operations shortages not loaded', error); }

let requisitions = loadRequisitions(demoManager.branchId);
let orders = loadOrders(demoManager.branchId);
const modal = document.querySelector('#modal');
let alerts = loadInventoryAlerts(demoManager.branchId);
const alertPagination = createTablePagination(document.querySelector('#alertsPagination'), renderAlerts);
const requisitionPagination = createTablePagination(document.querySelector('#requisitionsPagination'), renderRequisitions);

const ingredientCatalog = [
  {
    category: 'Flours & Starches',
    items: [
      { name: 'All-purpose flour', unit: 'kg' },
      { name: 'Cake flour', unit: 'kg' },
      { name: 'Whole wheat flour', unit: 'kg' },
      { name: 'Cornstarch', unit: 'kg' },
    ],
  },
  {
    category: 'Sugars & Sweeteners',
    items: [
      { name: 'Light brown sugar', unit: 'kg' },
      { name: 'Dark brown sugar', unit: 'kg' },
      { name: 'Confectioners’ / powdered sugar', unit: 'kg' },
      { name: 'Honey', unit: 'kg' },
      { name: 'Glucose syrup', unit: 'kg' },
    ],
  },
  {
    category: 'Fats & Oils',
    items: [
      { name: 'Vegetable shortening', unit: 'kg' },
      { name: 'Lard', unit: 'kg' },
      { name: 'Canola oil', unit: 'L' },
      { name: 'Vegetable oil', unit: 'L' },
      { name: 'Corn oil', unit: 'L' },
      { name: 'Margarine', unit: 'kg' },
    ],
  },
  {
    category: 'Leavening Agents & Conditioners',
    items: [
      { name: 'Baking powder', unit: 'kg' },
      { name: 'Baking soda', unit: 'kg' },
      { name: 'Cream of tartar', unit: 'kg' },
      { name: 'Bread improver / dough conditioner', unit: 'kg' },
    ],
  },
  {
    category: 'Dairy & Eggs',
    items: [
      { name: 'Fresh eggs', unit: 'dozen' },
      { name: 'Fresh whole milk', unit: 'L' },
      { name: 'Powdered skim milk', unit: 'kg' },
      { name: 'Heavy whipping cream', unit: 'L' },
      { name: 'Cream cheese', unit: 'kg' },
      { name: 'Cheddar cheese', unit: 'kg' },
    ],
  },
  {
    category: 'Flavorings, Seasonings & Fillings',
    items: [
      { name: 'Fine iodized salt', unit: 'kg' },
      { name: 'Kosher salt', unit: 'kg' },
      { name: 'Vanilla extract', unit: 'mL' },
      { name: 'Cocoa powder', unit: 'kg' },
      { name: 'Baking chocolate (chips or blocks)', unit: 'kg' },
      { name: 'Ground cinnamon', unit: 'kg' },
      { name: 'Ground nutmeg', unit: 'kg' },
      { name: 'Ube halaya', unit: 'kg' },
      { name: 'Jam', unit: 'kg' },
      { name: 'Fruit filling', unit: 'kg' },
    ],
  },
];
const ingredients = ingredientCatalog.flatMap(group => group.items);

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2600);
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

function statusClass(status) {
  return `status status-${status.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function nextId(prefix, records) {
  const used = prefix === 'REQ' ? [...records, ...orders.filter(order => order.requisitionId).map(order => ({ id: order.requisitionId }))] : records;
  const next = Math.max(0, ...used.map(record => Number(record.id.split('-').pop()) || 0)) + 1;
  return `${prefix}-${new Date().getFullYear()}-${String(next).padStart(3, '0')}`;
}

function createInventoryRequisitions() {
  const pendingAlerts = alerts.filter(alert =>
    alert.origin === 'inventory_reorder'
    && alert.autoRequisition === true
    && !requisitions.some(requisition => requisition.alertId === alert.id));
  if (!pendingAlerts.length) return;

  const createdAt = new Date().toISOString();
  const newRequisitions = [];
  pendingAlerts.forEach(alert => {
    const qty = Number(alert.suggestedQty);
    if (!alert.id || !alert.itemName || !alert.unit || !Number.isFinite(qty) || qty <= 0) {
      toast(`Could not create a requisition from inventory alert ${alert.id || '(unknown)'}: item, unit, and suggested quantity are required.`);
      return;
    }
    newRequisitions.push({
      id: nextId('REQ', [...requisitions, ...newRequisitions]),
      branchId: alert.branchId,
      branchName: alert.branchName || demoManager.branchName,
      requestedBy: demoManager.fullName,
      sourceType: 'low_stock',
      sourceLabel: 'Inventory Alerts',
      alertId: alert.id,
      reason: alert.message || 'Reorder suggestion sent from Inventory.',
      items: [{
        itemId: alert.itemId || undefined,
        name: alert.itemName,
        qty,
        unit: alert.unit,
      }],
      status: 'Open',
      createdAt,
    });
  });

  if (!newRequisitions.length) return;
  const updatedRequisitions = [...requisitions, ...newRequisitions];
  try {
    saveProcurement(orders, updatedRequisitions, demoManager.branchId);
  } catch (error) {
    toast(`Could not create requisitions from Inventory Alerts: ${error.message}`);
    return;
  }
  requisitions = updatedRequisitions;
  newRequisitions.forEach(requisition => recordAudit('Created requisition', 'Purchasing', requisition.id,
    `From Inventory alert ${requisition.alertId}: ${requisition.items.map(item => `${item.qty} ${item.unit} ${item.name}`).join(', ')}.`));
  requisitionPagination.reset();
  toast(`${newRequisitions.length} requisition${newRequisitions.length === 1 ? '' : 's'} created from Inventory Alerts.`);
}

function renderAlerts() {
  const linkedAlertIds = new Set(requisitions.map(requisition => requisition.alertId).filter(Boolean));
  const availableAlerts = alerts.filter(alert => !linkedAlertIds.has(alert.id));
  const visibleAlerts = alertPagination.render(availableAlerts, alert => `
    <tr>
      <td><b>${escapeHtml(alert.id)}</b><br><small class="muted">${alert.sourceType === 'low_stock' ? 'Low stock' : 'Baker feedback'}</small></td>
      <td>${escapeHtml(alert.itemName)}</td>
      <td>${alert.currentStock == null ? '—' : `${alert.currentStock} ${escapeHtml(alert.unit)} / ${alert.reorderLevel}`}</td>
      <td>${alert.suggestedQty == null ? '—' : `${alert.suggestedQty} ${escapeHtml(alert.unit)}`}</td>
      <td>${escapeHtml(alert.message || '—')}</td>
      <td>${escapeHtml((alert.createdAt || '').slice(0, 10) || '—')}</td>
      <td><button class="btn small" data-create-from-alert="${escapeHtml(alert.id)}">Create requisition</button></td>
    </tr>`);
  document.querySelector('#alertsBody').innerHTML = availableAlerts.length ? visibleAlerts : '<tr><td colspan="7" class="empty">No new alerts for this branch.</td></tr>';
}

function renderRequisitions() {
  const query = document.querySelector('#requisitionSearch').value.trim().toLowerCase();
  const rows = requisitions.filter(requisition =>
    `${requisition.id} ${requisition.sourceType} ${requisition.items.map(item => item.name).join(' ')} ${requisition.status}`
      .toLowerCase().includes(query))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const visibleRows = requisitionPagination.render(rows, requisition => `
    <tr>
      <td><b>${escapeHtml(requisition.id)}</b><br><small class="muted">${escapeHtml(requisition.branchName)}</small></td>
      <td>${escapeHtml(requisition.sourceLabel)}</td>
      <td>${requisition.items.map(item => `${escapeHtml(item.name)} · ${item.qty} ${escapeHtml(item.unit)}`).join('<br>')}</td>
      <td>${escapeHtml(requisition.createdAt.slice(0, 10))}</td>
      <td><span class="${statusClass(requisition.status)}">${escapeHtml(requisition.status)}</span></td>
      <td>${requisition.poId ? escapeHtml(requisition.poId) : '—'}</td>
      <td>${requisition.status === 'Open' ? `<button class="link-btn" data-create-po="${escapeHtml(requisition.id)}">Create PO</button>` : ''}</td>
    </tr>`);
  document.querySelector('#requisitionsBody').innerHTML = rows.length ? visibleRows : '<tr><td colspan="7" class="empty">No matching requisitions.</td></tr>';
}

function itemRow(item = {}) {
  const selectedIngredient = ingredients.find(ingredient =>
    ingredient.name.toLowerCase() === (item.name || '').toLowerCase());
  const customName = !selectedIngredient && item.name ? item.name : '';
  const selectedValue = selectedIngredient?.name || (customName ? 'custom' : '');
  const options = ingredientCatalog.map(group => `
    <optgroup label="${escapeHtml(group.category)}">${group.items.map(ingredient => `
      <option value="${escapeHtml(ingredient.name)}" ${selectedValue === ingredient.name ? 'selected' : ''}>${escapeHtml(ingredient.name)}</option>`).join('')}
    </optgroup>`).join('');
  const unit = selectedIngredient?.unit || item.unit || '';

  return `<td><select class="req-ingredient" required aria-label="Select ingredient">
      <option value="" ${selectedValue ? '' : 'selected'} disabled>Select ingredient</option>
      ${options}
      <option value="custom" ${selectedValue === 'custom' ? 'selected' : ''}>Other / alert item</option>
    </select>
    <input class="req-custom-name" value="${escapeHtml(customName)}" placeholder="Enter item name" ${customName ? '' : 'hidden'}>
    <input type="hidden" class="req-item-id" value="${escapeHtml(item.itemId || '')}"></td>
    <td><input class="req-qty" type="number" min=".01" step=".01" value="${item.qty ?? 1}" required></td>
    <td><input class="req-unit" value="${escapeHtml(unit)}" placeholder="Select ingredient first" ${selectedIngredient ? 'readonly' : ''} required></td>
    <td><button class="link-btn remove-row" type="button" aria-label="Remove item">×</button></td>`;
}

function openRequisitionModal(alert = null) {
  if (alert && requisitions.some(requisition => requisition.alertId === alert.id)) {
    toast('This alert already has a requisition.');
    return;
  }
  const sourceType = alert?.sourceType || 'manual';
  const sourceLabel = {
    low_stock: 'Low-stock inventory alert',
    baker_feedback: 'Baker feedback',
    manual: 'Manual request',
  }[sourceType];
  const item = alert ? {
    itemId: alert.itemId || '',
    name: alert.itemName,
    qty: alert.suggestedQty || 1,
    unit: alert.unit || 'kg',
  } : {};

  openModal('Create Requisition', `
    <div class="form-grid">
      <div class="field"><label>Branch *</label><input value="${escapeHtml(demoManager.branchName)}" readonly></div>
      <div class="field"><label>Request source *</label><select id="rSource" ${alert ? 'disabled' : ''}>
        <option value="manual" ${sourceType === 'manual' ? 'selected' : ''}>Manual request</option>
        <option value="low_stock" ${sourceType === 'low_stock' ? 'selected' : ''}>Low-stock inventory alert</option>
        <option value="baker_feedback" ${sourceType === 'baker_feedback' ? 'selected' : ''}>Baker feedback</option>
      </select></div>
      <div class="field full"><label>Reason / alert details</label><textarea id="rReason" rows="2">${escapeHtml(alert?.message || '')}</textarea></div>
    </div>
    <div class="requisition-items"><table><thead><tr><th>Ingredient / Material *</th><th>Quantity *</th><th>Unit *</th><th></th></tr></thead><tbody id="requisitionItems"><tr>${itemRow(item)}</tr></tbody></table></div>
    <button class="btn small" id="add-requisition-item" type="button" style="margin-top:9px">＋ Add item</button>`,
  'Create Requisition', () => saveRequisition(alert, sourceLabel));

  document.querySelector('#requisitionItems').addEventListener('click', event => {
    if (event.target.matches('.remove-row')) event.target.closest('tr').remove();
  });
  document.querySelector('#requisitionItems').addEventListener('change', event => {
    if (!event.target.matches('.req-ingredient')) return;
    const row = event.target.closest('tr');
    const ingredient = ingredients.find(item => item.name === event.target.value);
    const custom = event.target.value === 'custom';
    const customName = row.querySelector('.req-custom-name');
    const unit = row.querySelector('.req-unit');
    customName.hidden = !custom;
    customName.required = custom;
    if (!custom) customName.value = '';
    unit.readOnly = !custom;
    unit.value = ingredient?.unit || '';
    row.querySelector('.req-item-id').value = '';
  });
  document.querySelector('#add-requisition-item').addEventListener('click', () => {
    const row = document.createElement('tr');
    row.innerHTML = itemRow();
    document.querySelector('#requisitionItems').appendChild(row);
  });
}

function saveRequisition(alert, initialSourceLabel) {
  const items = [...document.querySelectorAll('#requisitionItems tr')].map(row => {
    const ingredient = ingredients.find(item => item.name === row.querySelector('.req-ingredient').value);
    return {
      itemId: row.querySelector('.req-item-id').value || undefined,
      name: ingredient?.name || row.querySelector('.req-custom-name').value.trim(),
      qty: Number(row.querySelector('.req-qty').value),
      unit: row.querySelector('.req-unit').value.trim(),
    };
  });
  if (!items.length || items.some(item => !item.name || !item.unit || !Number.isFinite(item.qty) || item.qty <= 0)) {
    toast('Enter a valid item name, quantity, and unit for each row.');
    return;
  }
  const sourceType = document.querySelector('#rSource').value;
  const sourceLabel = alert ? initialSourceLabel : ({
    low_stock: 'Low-stock inventory alert',
    baker_feedback: 'Baker feedback',
    manual: 'Manual request',
  }[sourceType]);
  const requisition = {
    id: nextId('REQ', requisitions),
    branchId: demoManager.branchId,
    branchName: demoManager.branchName,
    requestedBy: demoManager.fullName,
    sourceType,
    sourceLabel,
    alertId: alert?.id || '',
    reason: document.querySelector('#rReason').value.trim(),
    items,
    status: 'Open',
    createdAt: new Date().toISOString(),
  };
  const updatedRequisitions = [...requisitions, requisition];
  try {
    saveProcurement(orders, updatedRequisitions, demoManager.branchId);
  } catch (error) {
    toast(`Could not save requisition: ${error.message}`);
    return;
  }
  requisitions = updatedRequisitions;
  if (alert) markShortageArranged(alert.id); // Integration: Operations sees "Purchase arranged"
  recordAudit('Created requisition', 'Purchasing', requisition.id, requisition.items.map(item => `${item.qty} ${item.unit} ${item.name}`).join(', '));
  requisitionPagination.reset();
  closeModal();
  renderAlerts();
  renderRequisitions();
  toast('Requisition created.');
}

function openPOModal(requisition) {
  const itemRows = requisition.items.map(item => `
    <tr><td>${escapeHtml(item.name)}<input type="hidden" class="po-item-id" value="${escapeHtml(item.itemId || '')}"><input type="hidden" class="po-name" value="${escapeHtml(item.name)}"></td>
      <td>${item.qty}<input type="hidden" class="po-qty" value="${item.qty}"></td>
      <td>${escapeHtml(item.unit)}<input type="hidden" class="po-unit" value="${escapeHtml(item.unit)}"></td>
      <td><input class="po-price" type="number" min="0" step=".01" value="0" required aria-label="Unit price for ${escapeHtml(item.name)}"></td></tr>`).join('');
  openModal(`Create PO from ${requisition.id}`, `
    <p class="muted">Procurement type is fixed to Spot Purchasing. The PO will be sent to Finance and cannot be placed until approved.</p>
    <div class="form-grid" style="margin-top:14px">
      <div class="field"><label>PO name</label><input id="poName" value="Purchase Order" readonly></div>
      <div class="field"><label>Procurement Type</label><input value="Spot Purchasing" readonly></div>
      <div class="field"><label>Vendor type *</label><select id="poVendorType"><option>Maxim Order</option><option>Local Store</option></select></div>
      <div class="field" id="localCategoryField" hidden><label>Local store type *</label><select id="poVendorCategory"><option value="">Select type</option><option>Nearby Store</option><option>Public Market</option><option>Other Local Store</option></select></div>
      <div class="field"><label>Vendor / store name *</label><input id="poVendorName" placeholder="Type the name shown on the order or receipt" required></div>
      <div class="field"><label>PO date *</label><input id="poDate" type="date" value="${manilaDate()}" required></div>
      <div class="field"><label>Estimated delivery date *</label><input id="poExpected" type="date" min="${manilaDate()}" required></div>
      <div class="field full"><label>Notes</label><textarea id="poNotes" rows="2">${escapeHtml(requisition.reason || '')}</textarea></div>
    </div>
    <div class="requisition-items"><table><thead><tr><th>Ingredient / Material</th><th>Qty</th><th>Unit</th><th>Unit price (₱) *</th></tr></thead><tbody id="poItems">${itemRows}</tbody></table></div>`,
  'Send to Finance', () => savePurchaseOrder(requisition));

  const vendorType = document.querySelector('#poVendorType');
  vendorType.addEventListener('change', () => {
    const localField = document.querySelector('#localCategoryField');
    localField.hidden = vendorType.value !== 'Local Store';
  });
}

function savePurchaseOrder(requisition) {
  const vendorType = document.querySelector('#poVendorType').value;
  const vendorCategory = vendorType === 'Local Store' ? document.querySelector('#poVendorCategory').value : '';
  const vendorName = document.querySelector('#poVendorName').value.trim();
  const date = document.querySelector('#poDate').value;
  const expected = document.querySelector('#poExpected').value;
  const items = [...document.querySelectorAll('#poItems tr')].map(row => ({
    itemId: row.querySelector('.po-item-id').value || undefined,
    name: row.querySelector('.po-name').value,
    qty: Number(row.querySelector('.po-qty').value),
    unit: row.querySelector('.po-unit').value,
    price: Number(row.querySelector('.po-price').value),
  }));
  if (!vendorName || !date || !expected || (vendorType === 'Local Store' && !vendorCategory)
    || items.some(item => !Number.isFinite(item.price) || item.price < 0)) {
    toast('Complete vendor, local store type when applicable, PO date, estimated delivery date, and valid item prices.');
    return;
  }
  if (expected < date) {
    toast('The estimated delivery date cannot be before the PO date.');
    return;
  }

  const order = {
    id: nextId('PO', orders),
    poName: 'Purchase Order',
    branchId: demoManager.branchId,
    branchName: demoManager.branchName,
    requisitionId: requisition.id,
    requestedBy: requisition.requestedBy,
    sourceType: requisition.sourceType,
    sourceReference: requisition.alertId || '',
    procurementType: 'Spot Purchasing',
    vendorType,
    vendorCategory,
    vendorName,
    date,
    expected,
    status: 'Pending Finance',
    financeStatus: 'Pending',
    financeSubmittedAt: new Date().toISOString(),
    items,
    notes: document.querySelector('#poNotes').value.trim(),
  };
  const updatedOrders = [...orders, order];
  const updatedRequisitions = requisitions.map(item => item.id === requisition.id
    ? { ...item, status: 'PO Created', poId: order.id }
    : item);
  try {
    saveProcurement(updatedOrders, updatedRequisitions, demoManager.branchId);
  } catch (error) {
    toast(`Could not save purchase order: ${error.message}`);
    return;
  }
  orders = updatedOrders;
  requisitions = updatedRequisitions;
  requisitionPagination.reset();
  closeModal();
  renderRequisitions();
  recordAudit('Sent purchase order to Finance', 'Purchasing', order.id, `${order.vendorName || 'Vendor'} · from ${order.requisitionId || 'manual'}`);
  toast(`${order.id} sent to Finance for confirmation.`);
}

document.querySelector('#new-requisition').addEventListener('click', () => openRequisitionModal());
document.querySelector('#requisitionSearch').addEventListener('input', () => {
  requisitionPagination.reset();
  renderRequisitions();
});
document.querySelector('#alertsBody').addEventListener('click', event => {
  const button = event.target.closest('[data-create-from-alert]');
  if (button) openRequisitionModal(alerts.find(alert => alert.id === button.dataset.createFromAlert));
});
document.querySelector('#requisitionsBody').addEventListener('click', event => {
  const button = event.target.closest('[data-create-po]');
  if (button) {
    const requisition = requisitions.find(item => item.id === button.dataset.createPo && item.status === 'Open');
    if (requisition) openPOModal(requisition);
  }
});

window.addEventListener('storage', event => {
  if (event.key === 'gis_inventory_alerts') {
    alerts = loadInventoryAlerts(demoManager.branchId);
    // Another page may have saved Purchasing records since this page loaded: start from the saved ones.
    requisitions = loadRequisitions(demoManager.branchId);
    orders = loadOrders(demoManager.branchId);
    createInventoryRequisitions();
    renderAlerts();
    renderRequisitions();
  }
});

createInventoryRequisitions();
renderAlerts();
renderRequisitions();

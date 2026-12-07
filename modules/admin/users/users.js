import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getUserAccounts } from '../data/admin-repository.js';
import { bindDialogDismiss, confirmAction, emptyTableRow, escapeHtml, formatDateTime, openDialog, showToast, statusClass } from '../components/admin-ui.js';

initializeAdminLayout('users', 'User Accounts');
let accounts = getUserAccounts();
let editingId = null;

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>User Accounts</h1><p class="page-description">Create and manage secure employee access.</p><span class="sample-note">Static sample data · changes reset on reload</span></div><button id="add-account" class="button button-primary" type="button">${icon('plus')} Add account</button></div>
  <section id="account-summary" class="summary-grid" aria-label="Account summary"></section>
  <section class="surface" aria-label="User accounts">
    <div class="toolbar"><div class="search-field">${icon('search')}<label class="skip-link" for="account-search">Search accounts</label><input id="account-search" type="search" placeholder="Search name, username, or employee ID"></div><select id="role-filter" aria-label="Filter by role"><option value="">All roles</option><option value="owner">Owner</option><option value="cashier">Cashier</option><option value="baker">Baker</option></select><select id="status-filter" aria-label="Filter by status"><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Employee</th><th>Username</th><th>Role</th><th>Status</th><th>Last activity</th><th>Actions</th></tr></thead><tbody id="account-rows"></tbody></table></div><div class="table-footer"><span id="account-count"></span><span>Session-only account management</span></div>
  </section>
  <dialog id="account-dialog" aria-labelledby="account-dialog-title"><form id="account-form"><div class="dialog-header"><div><h2 id="account-dialog-title">Add account</h2><p>Assign an employee’s sign-in details and role.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field">Employee ID<input id="employee-id" name="employeeId" required placeholder="EMP-000"></label><label class="field">Full name<input id="full-name" name="fullName" required autocomplete="name"></label><label class="field">Username<input id="username" name="username" required autocomplete="username"></label><label class="field">Role<select id="account-role" name="role" required><option value="owner">Owner</option><option value="cashier">Cashier</option><option value="baker">Baker</option></select></label><label class="field field-span">Status<select id="account-status" name="status" required><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Save account</button></div></form></dialog>`;

const dialog = document.querySelector('#account-dialog');
const form = document.querySelector('#account-form');
const search = document.querySelector('#account-search');
const roleFilter = document.querySelector('#role-filter');
const statusFilter = document.querySelector('#status-filter');
bindDialogDismiss(dialog);

function renderSummary() {
  const active = accounts.filter(account => account.status === 'active').length;
  const roles = new Set(accounts.map(account => account.role)).size;
  const items = [
    ['Total accounts', accounts.length, 'Employee sign-ins', '#A66A3F'],
    ['Active accounts', active, 'Can access the ERP', '#4F7A4F'],
    ['Inactive accounts', accounts.length - active, 'Access is suspended', '#A94438'],
    ['Roles', roles, 'Owner, cashier, baker', '#C08A28'],
  ];
  document.querySelector('#account-summary').innerHTML = items.map(([label, value, detail, color]) => `<article class="summary-card" style="--card-accent:${color}"><span class="summary-card-label">${label}</span><strong class="summary-card-value">${value}</strong><span class="summary-card-detail">${detail}</span></article>`).join('');
}

function filteredAccounts() {
  const term = search.value.trim().toLowerCase();
  return accounts.filter(account => (!term || [account.fullName, account.username, account.employeeId].some(value => value.toLowerCase().includes(term))) && (!roleFilter.value || account.role === roleFilter.value) && (!statusFilter.value || account.status === statusFilter.value));
}

function renderTable() {
  const visible = filteredAccounts();
  document.querySelector('#account-rows').innerHTML = visible.length ? visible.map(account => `
    <tr><td class="primary-cell"><strong>${escapeHtml(account.fullName)}</strong><small>${escapeHtml(account.employeeId)}</small></td><td>${escapeHtml(account.username)}</td><td><span class="role-chip">${escapeHtml(account.role)}</span></td><td><span class="status-badge ${statusClass(account.status)}">${escapeHtml(account.status)}</span></td><td>${formatDateTime(account.lastActivity)}</td><td><div class="actions"><button class="button button-icon" type="button" data-edit="${escapeHtml(account.employeeId)}" aria-label="Edit ${escapeHtml(account.fullName)}">${icon('edit')}</button><button class="button button-small" type="button" data-toggle="${escapeHtml(account.employeeId)}">${account.status === 'active' ? 'Deactivate' : 'Activate'}</button><button class="button button-icon button-danger" type="button" data-delete="${escapeHtml(account.employeeId)}" aria-label="Delete ${escapeHtml(account.fullName)}">${icon('trash')}</button></div></td></tr>`).join('') : emptyTableRow(6);
  document.querySelector('#account-count').textContent = `Showing ${visible.length} of ${accounts.length} accounts`;
}

function render() { renderSummary(); renderTable(); }

function openAccountForm(account = null) {
  editingId = account?.employeeId || null;
  document.querySelector('#account-dialog-title').textContent = account ? 'Edit account' : 'Add account';
  form.reset();
  document.querySelector('#employee-id').value = account?.employeeId || '';
  document.querySelector('#full-name').value = account?.fullName || '';
  document.querySelector('#username').value = account?.username || '';
  document.querySelector('#account-role').value = account?.role || 'cashier';
  document.querySelector('#account-status').value = account?.status || 'active';
  openDialog(dialog, '#employee-id');
}

document.querySelector('#add-account').addEventListener('click', () => openAccountForm());
[search, roleFilter, statusFilter].forEach(control => control.addEventListener('input', renderTable));

document.querySelector('#account-rows').addEventListener('click', async event => {
  const editButton = event.target.closest('[data-edit]');
  const toggleButton = event.target.closest('[data-toggle]');
  const deleteButton = event.target.closest('[data-delete]');
  if (editButton) openAccountForm(accounts.find(account => account.employeeId === editButton.dataset.edit));
  if (toggleButton) {
    const account = accounts.find(item => item.employeeId === toggleButton.dataset.toggle);
    account.status = account.status === 'active' ? 'inactive' : 'active';
    account.lastActivity = new Date().toISOString();
    render(); showToast(`${account.fullName} is now ${account.status}.`);
  }
  if (deleteButton) {
    const account = accounts.find(item => item.employeeId === deleteButton.dataset.delete);
    if (await confirmAction({ title: 'Delete account?', message: `${account.fullName} will be removed from this static account list.` })) {
      accounts = accounts.filter(item => item.employeeId !== account.employeeId);
      render(); showToast('Account deleted.');
    }
  }
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const employeeId = data.employeeId.trim().toUpperCase();
  const username = data.username.trim();
  const duplicateId = accounts.some(account => account.employeeId.toLowerCase() === employeeId.toLowerCase() && account.employeeId !== editingId);
  const duplicateUsername = accounts.some(account => account.username.toLowerCase() === username.toLowerCase() && account.employeeId !== editingId);
  document.querySelector('#employee-id').setCustomValidity(duplicateId ? 'Employee ID must be unique.' : '');
  document.querySelector('#username').setCustomValidity(duplicateUsername ? 'Username must be unique.' : '');
  if (!form.reportValidity()) return;
  const record = { employeeId, fullName: data.fullName.trim(), username, role: data.role, status: data.status, lastActivity: new Date().toISOString() };
  if (editingId) accounts[accounts.findIndex(account => account.employeeId === editingId)] = record;
  else accounts.unshift(record);
  dialog.close(); render(); showToast(editingId ? 'Account updated.' : 'Account added.');
});

render();

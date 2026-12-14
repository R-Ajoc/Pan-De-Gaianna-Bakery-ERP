import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getRoles, getUserAccounts, saveUserAccount, deleteUserAccount, saveRole, getEmployeesWithoutAccount, savesToDatabase } from '../data/admin-repository.js';
import { bindDialogDismiss, confirmAction, emptyTableRow, escapeHtml, formatDateTime, openDialog, showToast, statusClass } from '../components/admin-ui.js';

initializeAdminLayout('users', 'User Accounts');
let accounts = getUserAccounts();
let roles = getRoles();
let editingId = null;

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>User Accounts</h1><p class="page-description">Create and manage secure employee access.</p></div><div class="page-actions"><button id="add-role" class="button" type="button">${icon('shield')} Add role</button><button id="add-account" class="button button-primary" type="button">${icon('plus')} Add account</button></div></div>
  <section id="account-summary" class="summary-grid" aria-label="Account summary"></section>
  <section class="surface" aria-label="User accounts">
    <div class="toolbar"><div class="search-field">${icon('search')}<label class="skip-link" for="account-search">Search accounts</label><input id="account-search" type="search" placeholder="Search name, username, or employee ID"></div><select id="role-filter" aria-label="Filter by role"></select><select id="status-filter" aria-label="Filter by status"><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Employee</th><th>Username</th><th>Role</th><th>Status</th><th>Last activity</th><th>Actions</th></tr></thead><tbody id="account-rows"></tbody></table></div><div class="table-footer"><span id="account-count"></span></div>
  </section>
  <dialog id="account-dialog" aria-labelledby="account-dialog-title"><form id="account-form"><div class="dialog-header"><div><h2 id="account-dialog-title">Add account</h2><p>Assign an employee’s sign-in details and role.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field">Employee ID<input id="employee-id" name="employeeId" required placeholder="EMP-000" list="hr-employees" autocomplete="off"></label><label class="field">Full name<input id="full-name" name="fullName" required autocomplete="name"></label><datalist id="hr-employees"></datalist><span id="employee-help" class="field-help field-span"></span><label class="field">Username<input id="username" name="username" required autocomplete="username"></label><label class="field">Role<select id="account-role" name="roleId" required></select></label><label class="field">Status<select id="account-status" name="status" required><option value="active">Active</option><option value="inactive">Inactive</option></select></label><label class="field">Password<input id="account-password" name="password" type="password" minlength="8" autocomplete="new-password"></label><span id="password-help" class="field-help field-span">At least 8 characters. Required for a new account.</span></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Save account</button></div></form></dialog>
  <dialog id="role-dialog" aria-labelledby="role-dialog-title"><form id="role-form"><div class="dialog-header"><div><h2 id="role-dialog-title">Add role</h2><p>Create a role that can be assigned to user accounts.</p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field">Role ID<input id="role-id" name="id" readonly aria-describedby="role-id-help"></label><label class="field">Role name<input id="role-name" name="name" required autocomplete="off" placeholder="e.g. Inventory Clerk"></label><span id="role-id-help" class="field-help field-span">Generated automatically from the Pan De Gianna ROL-## identifier sequence.</span><label class="field field-span">Main responsibility<textarea id="role-responsibility" name="responsibility" required placeholder="Describe what this role manages or performs."></textarea></label></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Add role</button></div></form></dialog>`;

const accountDialog = document.querySelector('#account-dialog');
const accountForm = document.querySelector('#account-form');
const roleDialog = document.querySelector('#role-dialog');
const roleForm = document.querySelector('#role-form');
const search = document.querySelector('#account-search');
const roleFilter = document.querySelector('#role-filter');
const statusFilter = document.querySelector('#status-filter');
const accountRole = document.querySelector('#account-role');
bindDialogDismiss(accountDialog);
bindDialogDismiss(roleDialog);

function getRole(roleId) {
  return roles.find(role => role.id === roleId);
}

function nextRoleId() {
  const nextNumber = roles.reduce((highest, role) => {
    const match = /^ROL-(\d+)$/.exec(role.id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0) + 1;
  return `ROL-${String(nextNumber).padStart(2, '0')}`;
}

function renderRoleControls() {
  const selectedFilter = roleFilter.value;
  const selectedAccountRole = accountRole.value;
  const options = roles.map(role => `<option value="${escapeHtml(role.id)}">${escapeHtml(role.name)}</option>`).join('');
  roleFilter.innerHTML = `<option value="">All roles</option>${options}`;
  accountRole.innerHTML = options;
  if (roles.some(role => role.id === selectedFilter)) roleFilter.value = selectedFilter;
  if (roles.some(role => role.id === selectedAccountRole)) accountRole.value = selectedAccountRole;
}

function renderSummary() {
  const active = accounts.filter(account => account.status === 'active').length;
  const items = [
    ['Total accounts', accounts.length, 'Employee sign-ins', '#A66A3F'],
    ['Active accounts', active, 'Can access the ERP', '#4F7A4F'],
    ['Inactive accounts', accounts.length - active, 'Access is suspended', '#A94438'],
    ['Roles', roles.length, 'Available for assignment', '#C08A28'],
  ];
  document.querySelector('#account-summary').innerHTML = items.map(([label, value, detail, color]) => `<article class="summary-card" style="--card-accent:${color}"><span class="summary-card-label">${label}</span><strong class="summary-card-value">${value}</strong><span class="summary-card-detail">${detail}</span></article>`).join('');
}

function filteredAccounts() {
  const term = search.value.trim().toLowerCase();
  return accounts.filter(account => (!term || [account.fullName, account.username, account.employeeId].some(value => value.toLowerCase().includes(term))) && (!roleFilter.value || account.roleId === roleFilter.value) && (!statusFilter.value || account.status === statusFilter.value));
}

function renderTable() {
  const visible = filteredAccounts();
  document.querySelector('#account-rows').innerHTML = visible.length ? visible.map(account => {
    const role = getRole(account.roleId);
    return `<tr><td class="primary-cell"><strong>${escapeHtml(account.fullName)}</strong><small>${escapeHtml(account.employeeId)}</small></td><td>${escapeHtml(account.username)}</td><td><span class="role-chip" title="${escapeHtml(account.roleId)}">${escapeHtml(role?.name || 'Unassigned')}</span></td><td><span class="status-badge ${statusClass(account.status)}">${escapeHtml(account.status)}</span></td><td>${(account.lastActivity ? formatDateTime(account.lastActivity) : 'Never signed in')}</td><td><div class="actions"><button class="button button-icon" type="button" data-edit="${escapeHtml(account.employeeId)}" aria-label="Edit ${escapeHtml(account.fullName)}">${icon('edit')}</button><button class="button button-small" type="button" data-toggle="${escapeHtml(account.employeeId)}">${account.status === 'active' ? 'Deactivate' : 'Activate'}</button><button class="button button-icon button-danger" type="button" data-delete="${escapeHtml(account.employeeId)}" aria-label="Delete ${escapeHtml(account.fullName)}">${icon('trash')}</button></div></td></tr>`;
  }).join('') : emptyTableRow(6);
  document.querySelector('#account-count').textContent = `Showing ${visible.length} of ${accounts.length} accounts`;
}

function render() {
  renderRoleControls();
  renderSummary();
  renderTable();
}

function openAccountForm(account = null) {
  editingId = account?.employeeId || null;
  document.querySelector('#account-dialog-title').textContent = account ? 'Edit account' : 'Add account';
  accountForm.reset();
  document.querySelector('#employee-id').value = account?.employeeId || '';
  document.querySelector('#full-name').value = account?.fullName || '';
  document.querySelector('#username').value = account?.username || '';
  accountRole.value = account?.roleId || 'ROL-06';
  document.querySelector('#account-status').value = account?.status || 'active';
  document.querySelector('#employee-id').readOnly = Boolean(account);
  // With the database, people come from HR's employee register: pick one, and their name is filled in.
  const fromHr = savesToDatabase();
  hrEmployees = fromHr && !account ? getEmployeesWithoutAccount() : [];
  document.querySelector('#hr-employees').innerHTML = hrEmployees.map(e => `<option value="${escapeHtml(e.employeeId)}">${escapeHtml(e.fullName)}${e.position ? ` · ${escapeHtml(e.position)}` : ''}</option>`).join('');
  document.querySelector('#full-name').readOnly = fromHr;
  document.querySelector('#employee-help').textContent = fromHr
    ? (account ? 'Name comes from HR → Employees.' : hrEmployees.length ? 'Choose an employee from HR. The name comes from HR → Employees.' : 'Everyone in HR already has an account. Add the person in HR → Employees first.')
    : '';
  document.querySelector('#account-password').required = !account;
  document.querySelector('#password-help').textContent = account
    ? 'Leave blank to keep the current password.'
    : 'At least 8 characters. Required for a new account.';
  openDialog(accountDialog, account ? '#full-name' : '#employee-id');
}

function openRoleForm() {
  roleForm.reset();
  document.querySelector('#role-id').value = nextRoleId();
  document.querySelector('#role-name').setCustomValidity('');
  openDialog(roleDialog, '#role-name');
}

let hrEmployees = [];
document.querySelector('#employee-id').addEventListener('input', event => {
  const match = hrEmployees.find(e => e.employeeId.toLowerCase() === event.target.value.trim().toLowerCase());
  if (!match) return;
  document.querySelector('#full-name').value = match.fullName;
  // Suggest the ERP role named like the employee's HR position (e.g. Baker → Baker).
  const role = roles.find(item => item.name.toLowerCase() === String(match.position || '').toLowerCase());
  if (role) accountRole.value = role.id;
});
document.querySelector('#add-account').addEventListener('click', () => openAccountForm());
document.querySelector('#add-role').addEventListener('click', openRoleForm);
[search, roleFilter, statusFilter].forEach(control => control.addEventListener('input', renderTable));

document.querySelector('#account-rows').addEventListener('click', async event => {
  const editButton = event.target.closest('[data-edit]');
  const toggleButton = event.target.closest('[data-toggle]');
  const deleteButton = event.target.closest('[data-delete]');
  if (editButton) openAccountForm(accounts.find(account => account.employeeId === editButton.dataset.edit));
  if (toggleButton) {
    const account = accounts.find(item => item.employeeId === toggleButton.dataset.toggle);
    const status = account.status === 'active' ? 'inactive' : 'active';
    const saved = saveUserAccount({ ...account, status });
    if (!saved.ok) return showToast(saved.message);
    accounts = getUserAccounts();
    render();
    showToast(`${account.fullName} is now ${status}.`);
  }
  if (deleteButton) {
    const account = accounts.find(item => item.employeeId === deleteButton.dataset.delete);
    if (await confirmAction({ title: 'Delete account?', message: `${account.fullName} will be removed from User Accounts.` })) {
      const saved = deleteUserAccount(account.employeeId);
      if (!saved.ok) return showToast(saved.message);
      accounts = getUserAccounts();
      render();
      showToast('Account deleted.');
    }
  }
});

accountForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(accountForm));
  const employeeId = data.employeeId.trim().toUpperCase();
  const username = data.username.trim();
  const duplicateId = accounts.some(account => account.employeeId.toLowerCase() === employeeId.toLowerCase() && account.employeeId !== editingId);
  const duplicateUsername = accounts.some(account => account.username.toLowerCase() === username.toLowerCase() && account.employeeId !== editingId);
  document.querySelector('#employee-id').setCustomValidity(duplicateId ? 'Employee ID must be unique.' : '');
  document.querySelector('#username').setCustomValidity(duplicateUsername ? 'Username must be unique.' : '');
  if (!accountForm.reportValidity()) return;
  const record = { employeeId, fullName: data.fullName.trim(), username, roleId: data.roleId, status: data.status };
  const saved = saveUserAccount(record, data.password || '');
  if (!saved.ok) return showToast(saved.message);
  accounts = getUserAccounts();
  accountDialog.close();
  render();
  showToast(editingId ? 'Account updated.' : 'Account added.');
});

roleForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(roleForm));
  const name = data.name.trim();
  const duplicateName = roles.some(role => role.name.toLowerCase() === name.toLowerCase());
  document.querySelector('#role-name').setCustomValidity(duplicateName ? 'Role name must be unique.' : '');
  if (!roleForm.reportValidity()) return;
  const role = { id: data.id, name, responsibility: data.responsibility.trim() };
  const saved = saveRole(role);
  if (!saved.ok) return showToast(saved.message);
  roles = getRoles();
  roleDialog.close();
  render();
  accountRole.value = role.id;
  showToast(`${role.name} added without module permissions.`);
});

render();

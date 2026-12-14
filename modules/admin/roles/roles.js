import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getRolePermissions, getRoles, saveRolePermissions } from '../data/admin-repository.js';
import { escapeHtml, showToast } from '../components/admin-ui.js';

initializeAdminLayout('roles', 'Roles & Permissions');
const roles = getRoles();
const rolePermissions = getRolePermissions();
const modules = ['Dashboard', 'Sales', 'Inventory', 'Purchasing', 'Operations', 'Finance', 'HR', 'Administration'];
const actions = ['View', 'Add', 'Edit', 'Delete', 'Print'];
let activeRoleId = 'ROL-01';

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Roles &amp; Permissions</h1><p class="page-description">Define what each employee role may access and do.</p></div><button id="save-permissions" class="button button-primary" type="button">${icon('save')} Save changes</button></div>
  <section id="role-selector" class="role-selector" aria-label="Select a role"></section>
  <section class="surface" aria-labelledby="permission-title"><div class="permission-head"><div><h2 id="permission-title">Permission matrix</h2><p class="page-description" id="permission-help"></p></div><span id="permission-count" class="permission-count"></span></div><div class="table-wrap"><table class="data-table permission-table"><thead><tr><th>Module</th>${actions.map(action => `<th scope="col">${action}</th>`).join('')}</tr></thead><tbody id="permission-rows"></tbody></table></div><div class="table-footer"><span>View · Add · Edit · Delete · Print</span></div></section>`;

function activeRole() {
  return roles.find(role => role.id === activeRoleId);
}

function selectedCount() {
  return Object.values(rolePermissions[activeRoleId]).reduce((total, selected) => total + selected.length, 0);
}

function renderRoles() {
  document.querySelector('#role-selector').innerHTML = roles.map(role => `<button class="role-option ${role.id === activeRoleId ? 'is-active' : ''}" type="button" data-role="${escapeHtml(role.id)}" aria-pressed="${role.id === activeRoleId}"><span class="role-option-id">${escapeHtml(role.id)}</span><strong>${escapeHtml(role.name)}</strong><small>${escapeHtml(role.responsibility)}</small></button>`).join('');
}

function renderMatrix() {
  const role = activeRole();
  const locked = activeRoleId === 'ROL-01';
  document.querySelector('#permission-help').textContent = locked ? 'System Admin permissions cannot be removed.' : `Configure access for the ${role.name} role.`;
  document.querySelector('#permission-count').textContent = `${selectedCount()} of ${modules.length * actions.length} selected`;
  document.querySelector('#permission-rows').innerHTML = modules.map(module => `<tr><td><strong>${escapeHtml(module)}</strong></td>${actions.map(action => {
    const checked = rolePermissions[activeRoleId][module].includes(action);
    return `<td><input type="checkbox" data-module="${escapeHtml(module)}" data-action="${action}" aria-label="Allow ${escapeHtml(role.name)} to ${action.toLowerCase()} ${escapeHtml(module)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}></td>`;
  }).join('')}</tr>`).join('');
}

document.querySelector('#role-selector').addEventListener('click', event => {
  const button = event.target.closest('[data-role]');
  if (!button) return;
  activeRoleId = button.dataset.role;
  renderRoles();
  renderMatrix();
});

document.querySelector('#permission-rows').addEventListener('change', event => {
  const checkbox = event.target.closest('input[type="checkbox"]');
  if (!checkbox) return;
  const selected = rolePermissions[activeRoleId][checkbox.dataset.module];
  if (checkbox.checked && !selected.includes(checkbox.dataset.action)) selected.push(checkbox.dataset.action);
  if (!checkbox.checked) rolePermissions[activeRoleId][checkbox.dataset.module] = selected.filter(action => action !== checkbox.dataset.action);
  document.querySelector('#permission-count').textContent = `${selectedCount()} of ${modules.length * actions.length} selected`;
});

document.querySelector('#save-permissions').addEventListener('click', () => {
  if (activeRoleId === 'ROL-01') return showToast('System Admin permissions cannot be changed.');
  const saved = saveRolePermissions(activeRoleId, rolePermissions[activeRoleId]);
  showToast(saved.ok ? `${activeRole().name} permissions saved.` : saved.message);
});
renderRoles();
renderMatrix();

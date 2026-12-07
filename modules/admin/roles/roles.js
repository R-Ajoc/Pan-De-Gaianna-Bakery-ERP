import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getRolePermissions } from '../data/admin-repository.js';
import { escapeHtml, showToast } from '../components/admin-ui.js';

initializeAdminLayout('roles', 'Roles & Permissions');
const rolePermissions = getRolePermissions();
const modules = ['Dashboard', 'Sales', 'Inventory', 'Purchasing', 'Operations', 'Finance', 'HR', 'Administration'];
const actions = ['View', 'Add', 'Edit', 'Delete', 'Print'];
const roleDetails = {
  owner: ['Owner', 'Full access across all ERP modules'],
  cashier: ['Cashier', 'Primarily handles sales and counter activity'],
  baker: ['Baker', 'Primarily handles inventory and operations'],
};
let activeRole = 'owner';

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Roles &amp; Permissions</h1><p class="page-description">Define what each employee role may access and do.</p><span class="sample-note">Static sample permissions · owner access is always enabled</span></div><button id="save-permissions" class="button button-primary" type="button">${icon('save')} Save changes</button></div>
  <section id="role-selector" class="role-selector" aria-label="Select a role"></section>
  <section class="surface" aria-labelledby="permission-title"><div class="permission-head"><div><h2 id="permission-title">Permission matrix</h2><p class="page-description" id="permission-help"></p></div><span id="permission-count" class="permission-count"></span></div><div class="table-wrap"><table class="data-table permission-table"><thead><tr><th>Module</th>${actions.map(action => `<th scope="col">${action}</th>`).join('')}</tr></thead><tbody id="permission-rows"></tbody></table></div><div class="table-footer"><span>Changes apply to this static browser session.</span><span>View · Add · Edit · Delete · Print</span></div></section>`;

function selectedCount() {
  return Object.values(rolePermissions[activeRole]).reduce((total, selected) => total + selected.length, 0);
}

function renderRoles() {
  document.querySelector('#role-selector').innerHTML = Object.entries(roleDetails).map(([role, [label, detail]]) => `<button class="role-option ${role === activeRole ? 'is-active' : ''}" type="button" data-role="${role}" aria-pressed="${role === activeRole}"><strong>${label}</strong><small>${detail}</small></button>`).join('');
}

function renderMatrix() {
  const locked = activeRole === 'owner';
  document.querySelector('#permission-help').textContent = locked ? 'Owner permissions cannot be removed.' : `Configure access for the ${roleDetails[activeRole][0].toLowerCase()} role.`;
  document.querySelector('#permission-count').textContent = `${selectedCount()} of ${modules.length * actions.length} selected`;
  document.querySelector('#permission-rows').innerHTML = modules.map(module => `<tr><td><strong>${escapeHtml(module)}</strong></td>${actions.map(action => {
    const checked = rolePermissions[activeRole][module].includes(action);
    return `<td><input type="checkbox" data-module="${escapeHtml(module)}" data-action="${action}" aria-label="Allow ${activeRole} to ${action.toLowerCase()} ${escapeHtml(module)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}></td>`;
  }).join('')}</tr>`).join('');
}

document.querySelector('#role-selector').addEventListener('click', event => {
  const button = event.target.closest('[data-role]');
  if (!button) return;
  activeRole = button.dataset.role; renderRoles(); renderMatrix();
});

document.querySelector('#permission-rows').addEventListener('change', event => {
  const checkbox = event.target.closest('input[type="checkbox"]');
  if (!checkbox) return;
  const selected = rolePermissions[activeRole][checkbox.dataset.module];
  if (checkbox.checked && !selected.includes(checkbox.dataset.action)) selected.push(checkbox.dataset.action);
  if (!checkbox.checked) rolePermissions[activeRole][checkbox.dataset.module] = selected.filter(action => action !== checkbox.dataset.action);
  document.querySelector('#permission-count').textContent = `${selectedCount()} of ${modules.length * actions.length} selected`;
});

document.querySelector('#save-permissions').addEventListener('click', () => showToast(`${roleDetails[activeRole][0]} permissions saved for this session.`));
renderRoles(); renderMatrix();

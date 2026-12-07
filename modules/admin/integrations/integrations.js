import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getIntegrationErrors, getIntegrations } from '../data/admin-repository.js';
import { bindDialogDismiss, emptyTableRow, escapeHtml, formatDateTime, openDialog, showToast, statusClass } from '../components/admin-ui.js';

initializeAdminLayout('integrations', 'Integrations');
let connections = getIntegrations();
let errors = getIntegrationErrors();
let editingId = null;

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Integrations</h1><p class="page-description">Monitor data-sharing connections between ERP modules.</p><span class="sample-note">Static connection health · no live services are contacted</span></div></div>
  <section id="integration-summary" class="summary-grid" aria-label="Integration summary"></section>
  <section class="surface" aria-label="Integration connections"><div class="toolbar toolbar-single-filter"><div class="search-field">${icon('search')}<label class="skip-link" for="integration-search">Search integrations</label><input id="integration-search" type="search" placeholder="Search module, shared data, or connection ID"></div><select id="connection-filter" aria-label="Filter by status"><option value="">All statuses</option><option value="Connected">Connected</option><option value="Paused">Paused</option><option value="Error">Error</option></select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Connection</th><th>Route</th><th>Shared data</th><th>Schedule</th><th>Last update</th><th>Status</th><th>Action</th></tr></thead><tbody id="integration-rows"></tbody></table></div><div class="table-footer"><span id="integration-count"></span><span>Routes connect data owners, not page navigation</span></div></section>
  <h2 class="subsection-title">Recent integration errors</h2><section class="surface integration-errors" aria-label="Recent integration errors"><div class="table-wrap"><table class="data-table"><thead><tr><th>Date and time</th><th>Connection</th><th>Error description</th><th>Current status</th></tr></thead><tbody id="error-rows"></tbody></table></div></section>
  <dialog id="integration-dialog" aria-labelledby="integration-dialog-title"><form id="integration-form"><div class="dialog-header"><div><h2 id="integration-dialog-title">Edit connection</h2><p id="integration-route"></p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div class="dialog-body"><div class="field-grid"><label class="field field-span">Shared data<textarea id="shared-data" name="sharedData" required></textarea></label><label class="field">Synchronization schedule<input id="schedule" name="schedule" required></label><label class="field">Status<select id="integration-status" name="status"><option value="Connected">Connected</option><option value="Paused">Paused</option><option value="Error">Error</option></select></label><label class="field field-span">Error message <span class="field-help">Optional unless the connection is in Error status.</span><textarea id="error-message" name="errorMessage"></textarea></label></div></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Cancel</button><button class="button button-primary" type="submit">Save connection</button></div></form></dialog>`;

const search = document.querySelector('#integration-search'); const statusFilter = document.querySelector('#connection-filter'); const dialog = document.querySelector('#integration-dialog'); const form = document.querySelector('#integration-form');
bindDialogDismiss(dialog);
function renderSummary() {
  const connected = connections.filter(connection => connection.status === 'Connected').length;
  const failed = connections.filter(connection => connection.status === 'Error').length;
  const latest = connections.length ? formatDateTime(connections.map(connection => connection.lastUpdate).sort().at(-1)) : '—';
  const items = [['Total connections', connections.length, 'Configured routes'], ['Connected routes', connected, 'Sharing data normally'], ['Errors', failed, failed ? 'Needs attention' : 'No current errors'], ['Latest update', latest, 'Most recent synchronization']];
  document.querySelector('#integration-summary').innerHTML = items.map(([label, value, detail]) => `<article class="summary-card"><span class="summary-card-label">${label}</span><strong class="summary-card-value">${value}</strong><span class="summary-card-detail">${detail}</span></article>`).join('');
}
function visibleConnections() { const term = search.value.trim().toLowerCase(); return connections.filter(connection => (!term || [connection.id, connection.source, connection.destination, connection.sharedData].some(value => value.toLowerCase().includes(term))) && (!statusFilter.value || connection.status === statusFilter.value)); }
function renderConnections() {
  const visible = visibleConnections();
  document.querySelector('#integration-rows').innerHTML = visible.length ? visible.map(connection => `<tr><td class="primary-cell"><strong>${escapeHtml(connection.id)}</strong><small>Module connection</small></td><td><span class="route">${escapeHtml(connection.source)} ${icon('arrow')} ${escapeHtml(connection.destination)}</span></td><td class="description-cell">${escapeHtml(connection.sharedData)}</td><td>${escapeHtml(connection.schedule)}</td><td>${formatDateTime(connection.lastUpdate)}</td><td><span class="status-badge ${statusClass(connection.status)}">${escapeHtml(connection.status)}</span></td><td><button class="button button-icon" type="button" data-edit="${escapeHtml(connection.id)}" aria-label="Edit ${escapeHtml(connection.id)}">${icon('edit')}</button></td></tr>`).join('') : emptyTableRow(7);
  document.querySelector('#integration-count').textContent = `Showing ${visible.length} of ${connections.length} connections`;
}
function renderErrors() {
  document.querySelector('#error-rows').innerHTML = errors.length ? errors.map(error => `<tr><td>${formatDateTime(error.timestamp)}</td><td class="primary-cell"><strong>${escapeHtml(error.connectionId)}</strong><small>${escapeHtml(error.route)}</small></td><td class="description-cell">${escapeHtml(error.description)}</td><td><span class="status-badge ${error.status === 'Resolved' ? 'status-success' : 'status-error'}">${escapeHtml(error.status)}</span></td></tr>`).join('') : emptyTableRow(4, 'No recent integration errors.');
}
function render() { renderSummary(); renderConnections(); renderErrors(); }
function openConnection(connection) {
  editingId = connection.id; form.reset(); document.querySelector('#integration-route').textContent = `${connection.id} · ${connection.source} → ${connection.destination}`;
  document.querySelector('#shared-data').value = connection.sharedData; document.querySelector('#schedule').value = connection.schedule; document.querySelector('#integration-status').value = connection.status; document.querySelector('#error-message').value = connection.errorMessage;
  openDialog(dialog, '#shared-data');
}
[search, statusFilter].forEach(control => control.addEventListener('input', renderConnections));
document.querySelector('#integration-rows').addEventListener('click', event => { const button = event.target.closest('[data-edit]'); if (button) openConnection(connections.find(connection => connection.id === button.dataset.edit)); });
form.addEventListener('submit', event => {
  event.preventDefault(); const data = Object.fromEntries(new FormData(form)); const errorField = document.querySelector('#error-message');
  errorField.setCustomValidity(data.status === 'Error' && !data.errorMessage.trim() ? 'Describe the current integration error.' : '');
  if (!form.reportValidity()) return;
  const connection = connections.find(item => item.id === editingId); const wasError = connection.status === 'Error';
  Object.assign(connection, { sharedData: data.sharedData.trim(), schedule: data.schedule.trim(), status: data.status, errorMessage: data.errorMessage.trim(), lastUpdate: new Date().toISOString() });
  if (data.status === 'Error') errors.unshift({ timestamp: connection.lastUpdate, connectionId: connection.id, route: `${connection.source} → ${connection.destination}`, description: connection.errorMessage, status: 'Open' });
  if (wasError && data.status !== 'Error') errors = errors.map(error => error.connectionId === connection.id && error.status === 'Open' ? { ...error, status: 'Resolved' } : error);
  dialog.close(); render(); showToast('Integration connection updated.');
});
render();

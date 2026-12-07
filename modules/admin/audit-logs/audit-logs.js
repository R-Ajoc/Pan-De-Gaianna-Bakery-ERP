import { initializeAdminLayout } from '../components/admin-layout.js';
import { icon } from '../components/icons.js';
import { getAuditLogs } from '../data/admin-repository.js';
import { bindDialogDismiss, emptyTableRow, escapeHtml, formatDateTime, openDialog, statusClass } from '../components/admin-ui.js';

initializeAdminLayout('audit-logs', 'Audit Logs');
const logs = getAuditLogs();

document.querySelector('#main-content').innerHTML = `
  <div class="page-heading"><div><h1>Audit Logs</h1><p class="page-description">Read-only traceability for important system activity.</p><span class="sample-note">Static sample records · cannot be edited or deleted</span></div><button id="print-audit" class="button" type="button">${icon('print')} Print logs</button></div>
  <section class="surface" aria-label="Audit activity"><div class="toolbar toolbar-audit"><div class="search-field">${icon('search')}<label class="skip-link" for="audit-search">Search audit logs</label><input id="audit-search" type="search" placeholder="Search user, record, or action"></div><select id="module-filter" aria-label="Filter by module"><option value="">All modules</option></select><select id="result-filter" aria-label="Filter by result"><option value="">All results</option><option value="Success">Success</option><option value="Failed">Failed</option></select><label class="skip-link" for="date-filter">Filter by date</label><input id="date-filter" type="date" aria-label="Filter by exact date"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date and time</th><th>User</th><th>Action</th><th>Module</th><th>Record / entity ID</th><th>Result</th></tr></thead><tbody id="audit-rows"></tbody></table></div><div class="table-footer"><span id="audit-count"></span><span>Select a row to view full activity details</span></div></section>
  <dialog id="audit-dialog" aria-labelledby="audit-dialog-title"><div class="dialog-header"><div><h2 id="audit-dialog-title">Activity details</h2><p id="audit-dialog-id"></p></div><button class="dialog-close" type="button" aria-label="Close" data-dialog-close>${icon('close')}</button></div><div id="audit-detail" class="dialog-body"></div><div class="dialog-actions"><button class="button" type="button" data-dialog-close>Close</button></div></dialog>`;

const search = document.querySelector('#audit-search'); const moduleFilter = document.querySelector('#module-filter'); const resultFilter = document.querySelector('#result-filter'); const dateFilter = document.querySelector('#date-filter'); const dialog = document.querySelector('#audit-dialog');
bindDialogDismiss(dialog);
moduleFilter.innerHTML += [...new Set(logs.map(log => log.module))].sort().map(module => `<option value="${escapeHtml(module)}">${escapeHtml(module)}</option>`).join('');

function visibleLogs() {
  const term = search.value.trim().toLowerCase();
  return logs.filter(log => (!term || [log.user, log.role, log.action, log.recordId, log.description].some(value => value.toLowerCase().includes(term))) && (!moduleFilter.value || log.module === moduleFilter.value) && (!resultFilter.value || log.result === resultFilter.value) && (!dateFilter.value || log.timestamp.slice(0, 10) === dateFilter.value));
}
function renderTable() {
  const visible = visibleLogs();
  document.querySelector('#audit-rows').innerHTML = visible.length ? visible.map(log => `<tr class="clickable-row" tabindex="0" data-id="${escapeHtml(log.id)}" aria-label="View details for ${escapeHtml(log.action)} by ${escapeHtml(log.user)}"><td>${formatDateTime(log.timestamp)}</td><td class="primary-cell"><strong>${escapeHtml(log.user)}</strong><small>${escapeHtml(log.role)}</small></td><td>${escapeHtml(log.action)}</td><td>${escapeHtml(log.module)}</td><td>${escapeHtml(log.recordId)}</td><td><span class="status-badge ${statusClass(log.result)}">${escapeHtml(log.result)}</span></td></tr>`).join('') : emptyTableRow(6);
  document.querySelector('#audit-count').textContent = `Showing ${visible.length} of ${logs.length} recorded events`;
}
function showDetail(id) {
  const log = logs.find(item => item.id === id); if (!log) return;
  document.querySelector('#audit-dialog-id').textContent = `${log.id} · ${log.recordId}`;
  document.querySelector('#audit-detail').innerHTML = `<dl class="detail-list"><div><dt>Timestamp</dt><dd>${formatDateTime(log.timestamp)}</dd></div><div><dt>User and role</dt><dd>${escapeHtml(log.user)} · ${escapeHtml(log.role)}</dd></div><div><dt>Module</dt><dd>${escapeHtml(log.module)}</dd></div><div><dt>Action</dt><dd>${escapeHtml(log.action)}</dd></div><div><dt>Record / entity ID</dt><dd>${escapeHtml(log.recordId)}</dd></div><div><dt>Result</dt><dd><span class="status-badge ${statusClass(log.result)}">${escapeHtml(log.result)}</span></dd></div></dl><p class="detail-description">${escapeHtml(log.description)}</p>`;
  openDialog(dialog, '[data-dialog-close]');
}
[search, moduleFilter, resultFilter, dateFilter].forEach(control => control.addEventListener('input', renderTable));
document.querySelector('#audit-rows').addEventListener('click', event => { const row = event.target.closest('[data-id]'); if (row) showDetail(row.dataset.id); });
document.querySelector('#audit-rows').addEventListener('keydown', event => { const row = event.target.closest('[data-id]'); if (row && ['Enter', ' '].includes(event.key)) { event.preventDefault(); showDetail(row.dataset.id); } });
document.querySelector('#print-audit').addEventListener('click', () => window.print());
renderTable();

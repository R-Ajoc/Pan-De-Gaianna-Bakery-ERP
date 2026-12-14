// Administration data repository. Each getter returns a fresh clone so pages
// can manage their own working copy without mutating the source records.
// With the backend running, accounts, roles and permissions are read from and saved to the
// database (the same users table sign-in uses); the arrays below are the seed and offline fallback.
import { requestJsonSync, requestJson, backendConnected } from '../../../core/api/backend.js';
import { getCurrentUser } from '../../../core/auth/session.js';
const dashboard = {
    kpis: [
    { label: 'Needs attention', value: 3, tone: 'danger' },
    { label: 'Active accounts', value: '6 of 7', tone: 'success' },
    { label: 'Failed sign-ins today', value: 3, tone: 'danger' },
    { label: 'Temporary access expiring', value: 2, tone: 'warning' },
    { label: 'Permission changes (7 days)', value: 4, tone: 'info' },
    { label: 'Activities recorded today', value: 214, tone: 'success' },
  ],
  attention: [
    { title: '2 events in the failed queue', detail: 'Inventory → Purchasing (timeout)', action: 'Open', href: '../integrations/integrations.html' },
    { title: '2 temporary accesses expire in 3 days', detail: 'HR Staff, Cashier', action: 'Review', href: '../roles/roles.html' },
    { title: 'Security alert', detail: '3 failed logins for rico.b at 08:02', action: 'Open', href: '../audit-logs/audit-logs.html' },
  ],
  automated: [
    { title: 'Accounts created from HR hires', detail: 'Role assigned from job position, invite sent', value: '3' },
    { title: 'Accounts deactivated after resignation', detail: 'Sessions ended, access removed', value: '1' },
    { title: 'Failed deliveries retried by the hub', detail: 'Delivered without anyone clicking', value: '41' },
    { title: 'Low-risk alerts auto-closed', detail: 'Matched a known safe pattern', value: '12' },
    { title: 'Nightly backup', detail: 'Completed 02:00, verified', value: 'Done' },
  ],
};

const roles = [
  { id: 'ROL-01', name: 'System Admin', responsibility: 'Manages accounts, roles, configuration, integrations and audit logs' },
  { id: 'ROL-02', name: 'Manager', responsibility: 'Oversees all business modules and decides approvals' },
  { id: 'ROL-03', name: 'HR Staff', responsibility: 'Manages employee records and HR processes' },
  { id: 'ROL-04', name: 'Finance Staff', responsibility: 'Manages financial records and reports' },
  { id: 'ROL-05', name: 'Baker', responsibility: 'Handles production and ingredient use' },
  { id: 'ROL-06', name: 'Cashier', responsibility: 'Handles counter sales' },
];

const users = [
  { employeeId: 'EMP-001', fullName: 'Mia Santos', username: 'mia.santos', roleId: 'ROL-02', status: 'active', lastActivity: '2026-12-07T14:18:00+08:00' },
  { employeeId: 'EMP-002', fullName: 'Carlo Dizon', username: 'carlo.d', roleId: 'ROL-01', status: 'active', lastActivity: '2026-12-07T09:00:00+08:00' },
  { employeeId: 'EMP-009', fullName: 'Joy Villanueva', username: 'joy.v', roleId: 'ROL-03', status: 'active', lastActivity: '2026-12-07T11:20:00+08:00' },
  { employeeId: 'EMP-011', fullName: 'Ben Ramos', username: 'ben.r', roleId: 'ROL-04', status: 'active', lastActivity: '2026-12-07T13:05:00+08:00' },
  { employeeId: 'EMP-018', fullName: 'Ana Mendoza', username: 'ana.m', roleId: 'ROL-05', status: 'active', lastActivity: '2026-12-07T12:31:00+08:00' },
  { employeeId: 'EMP-014', fullName: 'Paolo Reyes', username: 'paolo.r', roleId: 'ROL-06', status: 'active', lastActivity: '2026-12-07T13:42:00+08:00' },
  { employeeId: 'EMP-022', fullName: 'Rico Bautista', username: 'rico.b', roleId: 'ROL-06', status: 'inactive', lastActivity: '2026-12-07T08:02:00+08:00' },
];

const allActions = ['View', 'Add', 'Edit', 'Delete', 'Print'];
const permissions = {
  'ROL-01': { Dashboard: allActions, Sales: allActions, Inventory: allActions, Purchasing: allActions, Operations: allActions, Finance: allActions, HR: allActions, Administration: allActions },
  'ROL-02': { Dashboard: allActions, Sales: allActions, Inventory: allActions, Purchasing: allActions, Operations: allActions, Finance: allActions, HR: allActions, Administration: ['View'] },
  'ROL-03': { Dashboard: ['View'], Sales: [], Inventory: [], Purchasing: [], Operations: [], Finance: [], HR: allActions, Administration: [] },
  'ROL-04': { Dashboard: ['View'], Sales: ['View', 'Print'], Inventory: [], Purchasing: ['View', 'Print'], Operations: [], Finance: allActions, HR: [], Administration: [] },
  'ROL-05': { Dashboard: ['View'], Sales: [], Inventory: ['View', 'Add', 'Edit', 'Print'], Purchasing: ['View'], Operations: ['View', 'Add', 'Edit', 'Print'], Finance: [], HR: [], Administration: [] },
  'ROL-06': { Dashboard: ['View'], Sales: ['View', 'Add', 'Edit', 'Print'], Inventory: ['View'], Purchasing: [], Operations: [], Finance: ['View'], HR: [], Administration: [] },
};

const auditLogs = [
  { id: 'AUD-1048', timestamp: '2026-12-07T14:18:00+08:00', user: 'Mia Santos', role: 'Manager', action: 'Updated account', module: 'Administration', recordId: 'EMP-022', result: 'Success', description: 'Changed Rico Bautista’s account status from active to inactive after reviewing failed sign-in attempts.' },
  { id: 'AUD-1047', timestamp: '2026-12-07T13:42:00+08:00', user: 'Paolo Reyes', role: 'Cashier', action: 'Completed sale', module: 'Sales', recordId: 'SAL-9081', result: 'Success', description: 'Completed a ₱485.00 counter sale and sent the transaction to Inventory and Finance.' },
  { id: 'AUD-1046', timestamp: '2026-12-07T12:31:00+08:00', user: 'Ana Mendoza', role: 'Baker', action: 'Closed batch', module: 'Operations', recordId: 'BAT-2407', result: 'Success', description: 'Recorded 238 accepted pieces and 2 rejected pieces for the Classic Pandesal production batch.' },
  { id: 'AUD-1045', timestamp: '2026-12-07T11:54:00+08:00', user: 'System Integration', role: 'System', action: 'Synchronized stock', module: 'Inventory', recordId: 'INT-001', result: 'Success', description: 'Deducted sold quantities from available product stock after Sales synchronization.' },
  { id: 'AUD-1043', timestamp: '2026-12-07T08:02:00+08:00', user: 'Rico Bautista', role: 'Cashier', action: 'Sign-in attempt', module: 'Administration', recordId: 'EMP-022', result: 'Failed', description: 'Sign-in was rejected after an incorrect password. This was the third failed attempt within 15 minutes.' },
  { id: 'AUD-1041', timestamp: '2026-12-06T15:12:00+08:00', user: 'System Integration', role: 'System', action: 'Finance delivery', module: 'Integrations', recordId: 'INT-002', result: 'Failed', description: 'Could not deliver the Sales summary to Finance because the destination timed out.' },
];

const integrations = [
  { id: 'INT-001', source: 'Sales', destination: 'Inventory', sharedData: 'Sold quantities', schedule: 'Real time', lastUpdate: '2026-12-07T13:42:30+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-002', source: 'Sales', destination: 'Finance', sharedData: 'Sales totals, payment methods', schedule: 'Every 15 minutes', lastUpdate: '2026-12-07T13:30:00+08:00', status: 'Error', errorMessage: 'Finance endpoint timed out after three retries.' },
  { id: 'INT-003', source: 'Purchasing', destination: 'Inventory', sharedData: 'Received ingredients', schedule: 'Every 30 minutes', lastUpdate: '2026-12-07T13:30:00+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-004', source: 'Operations', destination: 'Inventory', sharedData: 'Ingredient usage, finished goods', schedule: 'Real time', lastUpdate: '2026-12-07T12:31:18+08:00', status: 'Connected', errorMessage: '' },
  { id: 'INT-005', source: 'HR', destination: 'Finance', sharedData: 'Attendance and payroll inputs', schedule: 'Daily at 18:00', lastUpdate: '2026-12-06T18:00:00+08:00', status: 'Paused', errorMessage: 'Paused during payroll policy review.' },
];

const integrationErrors = [
  { timestamp: '2026-12-07T13:15:00+08:00', connectionId: 'INT-002', route: 'Sales → Finance', description: 'Destination timed out after three retries.', status: 'Open' },
  { timestamp: '2026-12-07T09:45:00+08:00', connectionId: 'INT-002', route: 'Sales → Finance', description: 'Payment-method summary was temporarily unavailable.', status: 'Resolved' },
  { timestamp: '2026-12-06T17:02:00+08:00', connectionId: 'INT-004', route: 'Operations → Inventory', description: 'Batch reference was retried after a short connection loss.', status: 'Resolved' },
];

function clone(value) { return JSON.parse(JSON.stringify(value)); }

export function getAdminDashboard() {
  const live = remote('GET', '/api/admin/dashboard');
  return live && Array.isArray(live.kpis) ? live : clone(dashboard);
}
const remote = (method, url, body) => requestJsonSync(method, url, body);
// The database stores local time ("2026-12-14 08:30:00"); pages expect an ISO timestamp.
const isoFromDb = value => value ? `${value.replace(' ', 'T')}+08:00` : null;

export const savesToDatabase = () => backendConnected();
export function getRoles() {
  const rows = remote('GET', '/api/admin/roles');
  return Array.isArray(rows) ? rows : clone(roles);
}
export function getUserAccounts() {
  const rows = remote('GET', '/api/admin/accounts');
  return Array.isArray(rows) ? rows.map(row => ({ ...row, lastActivity: isoFromDb(row.lastActivity) })) : clone(users);
}
export function getRolePermissions() {
  const rows = remote('GET', '/api/admin/permissions');
  return rows && !('ok' in rows) ? rows : clone(permissions);
}

// HR employees who have no sign-in account yet (empty offline).
export function getEmployeesWithoutAccount() {
  const rows = remote('GET', '/api/admin/employees-without-account');
  return Array.isArray(rows) ? rows : [];
}

// Savers return { ok: true } or { ok: false, message }. Offline they report that nothing was saved.
const offline = { ok: false, message: 'The server is not running, so this change was not saved.' };
// Every change names the signed-in administrator, for the audit log.
const actor = () => { const user = getCurrentUser(); return user ? { fullName: user.fullName, role: user.role } : undefined; };
// The signed-in session, which System Admin-only endpoints check against the users table.
const session = () => { const user = getCurrentUser(); return user ? { username: user.username, employeeId: user.employeeId, roleId: user.roleId } : null; };
const sessionHeader = () => ({ 'X-PDG-Session': JSON.stringify(session()) });

// HR employees for the account form's employee selector: [{ employeeId, fullName, position, status, account }]
// where account is the username already linked to that employee (null when free).
// Resolves to { ok: true, employees } or { ok: false, message }.
export async function loadEmployeeOptions() {
  if (!backendConnected()) {
    // Static server: HR's list in this browser, linked to the sample accounts.
    let list;
    try { list = JSON.parse(globalThis.localStorage?.getItem('pdg_hr_employees_v1') || 'null'); } catch { list = null; }
    if (!Array.isArray(list)) return { ok: false, message: 'HR has not saved an employee list in this browser yet.' };
    const linked = new Map(users.map(user => [user.employeeId, user.username]));
    return { ok: true, employees: list.filter(e => e?.id && e?.name).map(e => ({ employeeId: String(e.id).toUpperCase(), fullName: e.name, position: e.role || '', status: e.status || 'Active', account: linked.get(String(e.id).toUpperCase()) || null })) };
  }
  const rows = await requestJson('GET', '/api/admin/employee-options', undefined, sessionHeader());
  return Array.isArray(rows) ? { ok: true, employees: rows } : { ok: false, message: rows?.message || 'Employees could not be loaded.' };
}

// create: true when adding an account (the server refuses an employee who already has one).
export const saveUserAccount = (account, password = '', { create = false } = {}) =>
  remote('PUT', `/api/admin/accounts/${encodeURIComponent(account.employeeId)}`, { ...account, password, create, actor: actor() }) || offline;

// Daily Wage Rates (System Admin only; the server checks the session too).
export const getWageRates = () => requestJson('GET', '/api/admin/wage-rates', undefined, sessionHeader()).then(result => result || offline);
export const previewWageRate = change => requestJson('POST', '/api/admin/wage-rates/preview', { ...change, session: session() }).then(result => result || offline);
export const saveWageRate = change => requestJson('PUT', '/api/admin/wage-rates', { ...change, session: session() }).then(result => result || offline);
export const deleteUserAccount = employeeId => remote('DELETE', `/api/admin/accounts/${encodeURIComponent(employeeId)}`, { actor: actor() }) || offline;
export const saveRole = role => remote('POST', '/api/admin/roles', { ...role, actor: actor() }) || offline;
export const saveRolePermissions = (roleId, modules) => remote('PUT', `/api/admin/permissions/${encodeURIComponent(roleId)}`, { ...modules, actor: actor() }) || offline;
export const runHrSync = () => remote('POST', '/api/admin/hr-sync', {}) || offline;
export function getAuditLogs() {
  const rows = remote('GET', '/api/admin/audit-logs');
  return Array.isArray(rows) ? rows : clone(auditLogs);
}
export const getIntegrations = () => clone(integrations);
export const getIntegrationErrors = () => clone(integrationErrors);

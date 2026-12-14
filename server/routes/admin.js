// Administration API: user accounts, roles and role permissions, stored in the database tables
// that sign-in uses. Used by modules/admin/data/admin-repository.js.
import express from 'express';
import { db, recordAudit, syncHrEmployees, hrEmployeesKey, kv } from '../db.js';
import { hashPassword } from '../seed/master.js';
import { requireSystemAdmin } from '../permissions.js';
import { listWageRates, previewWageRateChange, applyWageRateChange } from '../wage-rates.js';

export const adminRouter = express.Router();
adminRouter.use(express.json({ limit: '50kb' }));
adminRouter.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const fail = (res, message, status = 400) => res.status(status).json({ ok: false, message });
// Who made an Admin change: the signed-in administrator, sent by the Admin pages.
const actorOf = req => ({ user: req.body?.actor?.fullName || 'Administrator', role: req.body?.actor?.role || 'System Admin' });
const MODULES = ['Dashboard', 'Sales', 'Inventory', 'Purchasing', 'Operations', 'Finance', 'HR', 'Administration'];
const ACTIONS = ['View', 'Add', 'Edit', 'Delete', 'Print'];

const listAccounts = db.prepare(`SELECT u.employee_id AS employeeId, COALESCE(u.display_name, e.full_name) AS fullName, u.username, u.role_id AS roleId,
    u.status, u.last_login AS lastActivity
  FROM users u JOIN employees e ON e.id = u.employee_id ORDER BY u.employee_id`);

adminRouter.get('/accounts', (_req, res) => res.json(listAccounts.all()));

// HR employees who do not have a sign-in account yet (Add account suggestions).
adminRouter.get('/employees-without-account', (_req, res) => res.json(db.prepare(`SELECT e.id AS employeeId, e.full_name AS fullName, e.position
  FROM employees e LEFT JOIN users u ON u.employee_id = e.id WHERE u.employee_id IS NULL ORDER BY e.id`).all()));

// HR is the employee register: the employees HR saved (pdg_hr_employees_v1), or the employees table
// mirrored from it when HR has not saved a list in this database yet.
function hrEmployees() {
  const raw = kv.get(hrEmployeesKey);
  let list = null;
  try { list = raw == null ? null : JSON.parse(raw); } catch { list = null; }
  if (Array.isArray(list)) {
    return list.map(e => ({ employeeId: String(e?.id || '').trim().toUpperCase(), fullName: String(e?.name || '').trim(),
      position: String(e?.role || '').trim(), status: String(e?.status || 'Active') }))
      .filter(e => /^EMP-\d{3,}$/.test(e.employeeId) && e.fullName);
  }
  return db.prepare("SELECT id AS employeeId, full_name AS fullName, COALESCE(position, '') AS position, status FROM employees").all();
}
const accountOf = db.prepare('SELECT username FROM users WHERE employee_id = ?');

// GET /api/admin/employee-options: HR employees for the account form's employee selector, each with
// the username of the account already linked to it (null when free).
adminRouter.get('/employee-options', requireSystemAdmin('user accounts'), (_req, res) => {
  const seen = new Set();
  const options = hrEmployees().filter(e => !seen.has(e.employeeId) && seen.add(e.employeeId))
    .map(e => ({ ...e, account: accountOf.get(e.employeeId)?.username || null }))
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId, 'en', { numeric: true }));
  res.json(options);
});

// PUT /api/admin/accounts/:employeeId {fullName, username, roleId, status, password?, create?}
// Creates the account (password required) or updates it (password optional: blank keeps the current one).
// create: true (Add account) refuses an employee who already has an account, and only HR employees
// can get a new account. Full name is kept on the account when it differs from HR's name.
adminRouter.put('/accounts/:employeeId', (req, res) => {
  const employeeId = String(req.params.employeeId).trim().toUpperCase();
  const { fullName, username, roleId, status, password } = req.body || {};
  const create = req.body?.create === true;
  if (!/^EMP-\d{3,}$/.test(employeeId)) return fail(res, 'Employee ID must look like EMP-001.');
  if (!String(fullName || '').trim() || !String(username || '').trim()) return fail(res, 'Full name and username are required.');
  if (!['active', 'inactive'].includes(status)) return fail(res, 'Status must be active or inactive.');
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ?').get(roleId)) return fail(res, 'Choose an existing role.');
  const existing = db.prepare('SELECT username FROM users WHERE employee_id = ?').get(employeeId);
  if (create && existing) return fail(res, `${employeeId} is already linked to the account ${existing.username}. Choose another employee.`, 409);
  const hrEmployee = hrEmployees().find(e => e.employeeId === employeeId);
  if (!existing && !hrEmployee) return fail(res, `${employeeId} is not in HR's employee list. Add the person in HR → Employees first.`);
  const hrName = hrEmployee?.fullName || db.prepare('SELECT full_name FROM employees WHERE id = ?').get(employeeId)?.full_name || '';
  const displayName = fullName.trim() === hrName ? null : fullName.trim();
  const taken = db.prepare('SELECT employee_id FROM users WHERE lower(username) = lower(?) AND employee_id <> ?').get(username.trim(), employeeId);
  if (taken) return fail(res, 'Username must be unique.');
  if (!existing && (typeof password !== 'string' || password.length < 8)) return fail(res, 'Set a password of at least 8 characters for a new account.');
  if (password && password.length < 8) return fail(res, 'Passwords need at least 8 characters.');
  const role = db.prepare('SELECT name FROM roles WHERE id = ?').get(roleId);
  db.exec('BEGIN');
  try {
    // The employee record belongs to HR; an account only sets the employee's ERP role.
    db.prepare(`INSERT INTO employees (id, full_name, position, role_id, status) VALUES (?, ?, ?, ?, 'Active')
      ON CONFLICT(id) DO UPDATE SET role_id = excluded.role_id`)
      .run(employeeId, fullName.trim(), role.name, roleId);
    if (existing) {
      db.prepare('UPDATE users SET username = ?, role_id = ?, status = ?, display_name = ? WHERE employee_id = ?').run(username.trim(), roleId, status, displayName, employeeId);
      if (password) db.prepare('UPDATE users SET password_hash = ? WHERE employee_id = ?').run(hashPassword(password), employeeId);
    } else {
      db.prepare('INSERT INTO users (username, employee_id, role_id, password_hash, status, display_name) VALUES (?, ?, ?, ?, ?, ?)')
        .run(username.trim(), employeeId, roleId, hashPassword(password), status, displayName);
      db.prepare("INSERT OR IGNORE INTO id_crosswalk (entity, module, local_id, canonical_id, match_type, confirmed) VALUES ('employee', 'admin', ?, ?, 'exact', 1)")
        .run(employeeId, employeeId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    return fail(res, error.message, 500);
  }
  recordAudit({ ...actorOf(req), module: 'Administration', recordId: employeeId,
    action: existing ? 'Updated account' : 'Created account',
    description: existing ? `Updated ${fullName.trim()}'s account: role ${role.name}, status ${status}${password ? ', password changed' : ''}.`
      : `Created a ${role.name} account for ${fullName.trim()} (${username.trim()}).` });
  res.json({ ok: true, account: listAccounts.all().find(account => account.employeeId === employeeId) });
});

// DELETE /api/admin/accounts/:employeeId: removes the sign-in account; the employee record stays for HR.
adminRouter.delete('/accounts/:employeeId', (req, res) => {
  const employeeId = String(req.params.employeeId).toUpperCase();
  const result = db.prepare('DELETE FROM users WHERE employee_id = ?').run(employeeId);
  if (!result.changes) return fail(res, 'Account not found.', 404);
  recordAudit({ ...actorOf(req), action: 'Deleted account', module: 'Administration', recordId: employeeId, description: `Removed the sign-in account of ${employeeId}.` });
  res.json({ ok: true });
});

// Daily Wage Rates (Admin → Human Resources): System Admin only, checked here as well as on the page.
const sendError = (res, error) => res.status(error.status || 500).json({ ok: false, message: error.message });
adminRouter.get('/wage-rates', requireSystemAdmin('daily wage rates'), (_req, res) => res.json({ ok: true, ...listWageRates() }));
// POST /api/admin/wage-rates/preview {position, rate} → old rate, new rate, employees with that position.
adminRouter.post('/wage-rates/preview', requireSystemAdmin('daily wage rates'), (req, res) => {
  try { res.json({ ok: true, ...previewWageRateChange(req.body || {}) }); } catch (error) { sendError(res, error); }
});
// PUT /api/admin/wage-rates {mode: add|edit, position, rate, scope: new-only|existing, expectedOldCentavos}
adminRouter.put('/wage-rates', requireSystemAdmin('daily wage rates'), (req, res) => {
  try { res.json(applyWageRateChange(req.body || {}, req.account)); } catch (error) { sendError(res, error); }
});

adminRouter.get('/roles', (_req, res) => res.json(db.prepare('SELECT id, name, responsibility FROM roles ORDER BY id').all()));

// POST /api/admin/roles {id, name, responsibility}
adminRouter.post('/roles', (req, res) => {
  const { id, name, responsibility } = req.body || {};
  if (!/^ROL-\d{2,}$/.test(String(id)) || !String(name || '').trim()) return fail(res, 'A role needs an ID like ROL-07 and a name.');
  if (db.prepare('SELECT 1 FROM roles WHERE id = ? OR lower(name) = lower(?)').get(id, name.trim())) return fail(res, 'Role ID and name must be unique.');
  db.prepare('INSERT INTO roles (id, name, responsibility) VALUES (?, ?, ?)').run(id, name.trim(), String(responsibility || '').trim());
  const empty = db.prepare('INSERT INTO role_permissions (role_id, module, actions) VALUES (?, ?, ?)');
  for (const module of MODULES) empty.run(id, module, '[]');
  recordAudit({ ...actorOf(req), action: 'Created role', module: 'Administration', recordId: id, description: `Added the ${name.trim()} role without module permissions.` });
  res.json({ ok: true });
});

adminRouter.get('/permissions', (_req, res) => {
  const permissions = {};
  for (const row of db.prepare('SELECT role_id, module, actions FROM role_permissions').all()) {
    (permissions[row.role_id] ||= {})[row.module] = JSON.parse(row.actions);
  }
  res.json(permissions);
});

// PUT /api/admin/permissions/:roleId {Module: [actions]}
adminRouter.put('/permissions/:roleId', (req, res) => {
  const roleId = req.params.roleId;
  if (roleId === 'ROL-01') return fail(res, 'System Admin permissions cannot be changed.');
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ?').get(roleId)) return fail(res, 'Role not found.', 404);
  const upsert = db.prepare(`INSERT INTO role_permissions (role_id, module, actions) VALUES (?, ?, ?)
    ON CONFLICT(role_id, module) DO UPDATE SET actions = excluded.actions`);
  for (const module of MODULES) {
    const actions = Array.isArray(req.body?.[module]) ? ACTIONS.filter(action => req.body[module].includes(action)) : [];
    upsert.run(roleId, module, JSON.stringify(actions));
  }
  recordAudit({ ...actorOf(req), action: 'Changed permissions', module: 'Administration', recordId: roleId, description: `Saved module permissions for ${roleId}.` });
  res.json({ ok: true });
});

// GET /api/admin/audit-logs: newest first.
adminRouter.get('/audit-logs', (_req, res) => res.json(db.prepare(`SELECT 'AUD-' || id AS id, at AS timestamp, user, COALESCE(role, '') AS role, action, module,
  COALESCE(record_id, '') AS recordId, result, COALESCE(description, '') AS description FROM audit_log ORDER BY audit_log.id DESC LIMIT 500`).all()));

// POST /api/admin/hr-sync: copy HR's employee list into the employees table now.
adminRouter.post('/hr-sync', (req, res) => {
  const saved = kv.all()[hrEmployeesKey];
  if (!saved) return res.json({ ok: true, count: 0, message: 'HR has not saved an employee list yet.' });
  const count = syncHrEmployees(saved);
  res.json({ ok: true, count, message: `${count} HR employee records synchronized.` });
});

// GET /api/admin/dashboard: the Admin Dashboard's figures, computed from the database.
adminRouter.get('/dashboard', (_req, res) => {
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() + 8 * 3600e3 - 7 * 86400e3).toISOString().slice(0, 10);
  const count = (sql, ...args) => db.prepare(sql).get(...args).n;
  const accounts = db.prepare("SELECT COUNT(*) AS n, SUM(status = 'active') AS active FROM users").get();
  const failedToday = db.prepare("SELECT user, COUNT(*) AS n, MAX(at) AS last FROM audit_log WHERE result = 'Failed' AND substr(at, 1, 10) = ? GROUP BY user ORDER BY n DESC").all(today);
  const withoutAccount = count('SELECT COUNT(*) AS n FROM employees e LEFT JOIN users u ON u.employee_id = e.id WHERE u.employee_id IS NULL');
  const inactive = count("SELECT COUNT(*) AS n FROM users WHERE status <> 'active'");
  const changes = count("SELECT COUNT(*) AS n FROM audit_log WHERE module = 'Administration' AND action IN ('Created account','Updated account','Deleted account','Created role','Changed permissions') AND substr(at, 1, 10) >= ?", weekAgo);
  const activitiesToday = count('SELECT COUNT(*) AS n FROM audit_log WHERE substr(at, 1, 10) = ?', today);
  const attention = [
    ...failedToday.map(row => ({ title: `${row.n} failed sign-in${row.n === 1 ? '' : 's'} for ${row.user}`, detail: `Last at ${row.last.slice(11, 16)}`, action: 'Open', href: '../audit-logs/audit-logs.html' })),
    ...(withoutAccount ? [{ title: `${withoutAccount} HR employee${withoutAccount === 1 ? ' has' : 's have'} no sign-in account`, detail: 'Create accounts for staff who use the ERP', action: 'Review', href: '../users/users.html' }] : []),
    ...(inactive ? [{ title: `${inactive} inactive account${inactive === 1 ? '' : 's'}`, detail: 'Cannot sign in until reactivated', action: 'Review', href: '../users/users.html' }] : []),
  ];
  const todayCount = (actions) => count(`SELECT COUNT(*) AS n FROM audit_log WHERE substr(at, 1, 10) = ? AND action IN (${actions.map(() => '?').join(',')})`, today, ...actions);
  const automated = [
    { title: 'Ingredient deductions from Operations batches', detail: 'Inventory stock updated when a batch starts', value: String(todayCount(['Started batch'])) },
    { title: 'Purchase receipts added to Inventory', detail: 'Received POs added stock and a Finance expense', value: String(todayCount(['Received purchase order'])) },
    { title: 'Finished goods moved to Sales stock', detail: 'Confirmed by Inventory, sellable in POS', value: String(todayCount(['Received finished goods'])) },
    { title: 'Low-stock and shortage alerts sent to Purchasing', detail: 'Inventory and Operations requests', value: String(todayCount(['Sent to Purchasing', 'Sent shortage to Purchasing'])) },
    { title: 'HR employee records synchronized', detail: 'HR is the employee register for sign-in accounts', value: String(todayCount(['Synchronized employees'])) },
  ];
  res.json({
    kpis: [
      { label: 'Needs attention', value: attention.length, tone: attention.length ? 'danger' : 'success' },
      { label: 'Active accounts', value: `${accounts.active || 0} of ${accounts.n}`, tone: 'success' },
      { label: 'Failed sign-ins today', value: failedToday.reduce((sum, row) => sum + row.n, 0), tone: failedToday.length ? 'danger' : 'success' },
      { label: 'HR staff without an account', value: withoutAccount, tone: withoutAccount ? 'warning' : 'success' },
      { label: 'Account & permission changes (7 days)', value: changes, tone: 'info' },
      { label: 'Activities recorded today', value: activitiesToday, tone: 'success' },
    ],
    attention, automated,
  });
});

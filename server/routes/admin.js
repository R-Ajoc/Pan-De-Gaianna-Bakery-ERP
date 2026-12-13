// Administration API: user accounts, roles and role permissions, stored in the database tables
// that sign-in uses. Used by modules/admin/data/admin-repository.js.
import express from 'express';
import { db } from '../db.js';
import { hashPassword } from '../seed/master.js';

export const adminRouter = express.Router();
adminRouter.use(express.json({ limit: '50kb' }));
adminRouter.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const fail = (res, message, status = 400) => res.status(status).json({ ok: false, message });
const MODULES = ['Dashboard', 'Sales', 'Inventory', 'Purchasing', 'Operations', 'Finance', 'HR', 'Administration'];
const ACTIONS = ['View', 'Add', 'Edit', 'Delete', 'Print'];

const listAccounts = db.prepare(`SELECT u.employee_id AS employeeId, e.full_name AS fullName, u.username, u.role_id AS roleId,
    u.status, u.last_login AS lastActivity
  FROM users u JOIN employees e ON e.id = u.employee_id ORDER BY u.employee_id`);

adminRouter.get('/accounts', (_req, res) => res.json(listAccounts.all()));

// HR employees who do not have a sign-in account yet (Add account suggestions).
adminRouter.get('/employees-without-account', (_req, res) => res.json(db.prepare(`SELECT e.id AS employeeId, e.full_name AS fullName, e.position
  FROM employees e LEFT JOIN users u ON u.employee_id = e.id WHERE u.employee_id IS NULL ORDER BY e.id`).all()));

// PUT /api/admin/accounts/:employeeId {fullName, username, roleId, status, password?}
// Creates the account (password required) or updates it (password optional: blank keeps the current one).
adminRouter.put('/accounts/:employeeId', (req, res) => {
  const employeeId = String(req.params.employeeId).trim().toUpperCase();
  const { fullName, username, roleId, status, password } = req.body || {};
  if (!/^EMP-\d{3,}$/.test(employeeId)) return fail(res, 'Employee ID must look like EMP-001.');
  if (!String(fullName || '').trim() || !String(username || '').trim()) return fail(res, 'Full name and username are required.');
  if (!['active', 'inactive'].includes(status)) return fail(res, 'Status must be active or inactive.');
  if (!db.prepare('SELECT 1 FROM roles WHERE id = ?').get(roleId)) return fail(res, 'Choose an existing role.');
  const existing = db.prepare('SELECT username FROM users WHERE employee_id = ?').get(employeeId);
  const employee = db.prepare('SELECT full_name FROM employees WHERE id = ?').get(employeeId);
  if (!existing && !employee) return fail(res, `${employeeId} is not in HR's employee list. Add the person in HR → Employees first.`);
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
      db.prepare('UPDATE users SET username = ?, role_id = ?, status = ? WHERE employee_id = ?').run(username.trim(), roleId, status, employeeId);
      if (password) db.prepare('UPDATE users SET password_hash = ? WHERE employee_id = ?').run(hashPassword(password), employeeId);
    } else {
      db.prepare('INSERT INTO users (username, employee_id, role_id, password_hash, status) VALUES (?, ?, ?, ?, ?)')
        .run(username.trim(), employeeId, roleId, hashPassword(password), status);
      db.prepare("INSERT OR IGNORE INTO id_crosswalk (entity, module, local_id, canonical_id, match_type, confirmed) VALUES ('employee', 'admin', ?, ?, 'exact', 1)")
        .run(employeeId, employeeId);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    return fail(res, error.message, 500);
  }
  res.json({ ok: true, account: listAccounts.all().find(account => account.employeeId === employeeId) });
});

// DELETE /api/admin/accounts/:employeeId: removes the sign-in account; the employee record stays for HR.
adminRouter.delete('/accounts/:employeeId', (req, res) => {
  const result = db.prepare('DELETE FROM users WHERE employee_id = ?').run(String(req.params.employeeId).toUpperCase());
  if (!result.changes) return fail(res, 'Account not found.', 404);
  res.json({ ok: true });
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
  res.json({ ok: true });
});

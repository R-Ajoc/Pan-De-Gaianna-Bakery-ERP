import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startTestServer } from './harness.mjs';

const t = await startTestServer();
test.after(() => t.close());

const admin = t.sessionFor('ROL-01');
const manager = t.sessionFor('ROL-02');
const hrKey = 'pdg_hr_employees_v1';
// The demo password every seed account uses (data/Credentials.js).
const seedPassword = /password:\s*'([^']+)'/.exec(readFileSync(new URL('../../data/Credentials.js', import.meta.url), 'utf8'))[1];

const linked = t.db.prepare("SELECT u.username, u.employee_id AS employeeId, e.full_name AS fullName FROM users u JOIN employees e ON e.id = u.employee_id WHERE u.role_id = 'ROL-02' LIMIT 1").get();
const hrList = [
  ...t.db.prepare('SELECT id, full_name AS name, position AS role, status FROM employees ORDER BY id').all().map(row => ({ ...row })),
  { id: 'EMP-150', name: 'Lara Cruz', role: 'Cashier', status: 'Active', dailyRate: 550 },
];
const options = async () => (await t.api('GET', '/api/admin/employee-options', { session: admin })).data;
const saveAccount = (employeeId, body) => t.api('PUT', `/api/admin/accounts/${employeeId}`, { body });
const login = (username, password) => t.api('POST', '/api/auth/login', { body: { username, password } });

test('the employee list is for the System Admin only', async () => {
  assert.equal((await t.api('GET', '/api/admin/employee-options')).status, 401);
  assert.equal((await t.api('GET', '/api/admin/employee-options', { session: manager })).status, 403);
});

test('employees HR adds appear in the selector, with linked accounts marked', async () => {
  assert.equal(await t.putKv(hrKey, hrList), 204);
  const list = await options();
  const lara = list.find(option => option.employeeId === 'EMP-150');
  assert.deepEqual({ ...lara }, { employeeId: 'EMP-150', fullName: 'Lara Cruz', position: 'Cashier', status: 'Active', account: null });
  assert.equal(list.find(option => option.employeeId === linked.employeeId).account, linked.username);
  assert.deepEqual(list.map(o => o.employeeId), [...list.map(o => o.employeeId)].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
});

test('an employee already linked to an account cannot get a second one', async () => {
  const res = await saveAccount(linked.employeeId, { create: true, fullName: linked.fullName, username: 'someone.new', roleId: 'ROL-06', status: 'active', password: 'NewPassword1' });
  assert.equal(res.status, 409);
  assert.match(res.data.message, new RegExp(`already linked to the account ${linked.username.replace('.', '\\.')}`));
  assert.equal((await login(linked.username, seedPassword)).data.ok, true, 'the existing account and its password are unchanged');
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM users WHERE username = ?').get('someone.new').n, 0);
});

test('only employees in HR can get a new account', async () => {
  const res = await saveAccount('EMP-999', { create: true, fullName: 'Ghost', username: 'ghost', roleId: 'ROL-06', status: 'active', password: 'Password123' });
  assert.equal(res.status, 400);
  assert.match(res.data.message, /not in HR's employee list/);
});

test('a new account can keep an edited full name, and editing keeps its employee', async () => {
  const created = await saveAccount('EMP-150', { create: true, fullName: 'Lara C. Cruz', username: 'lara.c', roleId: 'ROL-06', status: 'active', password: 'Password123' });
  assert.equal(created.status, 200);
  assert.equal(created.data.account.fullName, 'Lara C. Cruz');
  assert.equal(created.data.account.employeeId, 'EMP-150');
  assert.equal((await login('lara.c', 'Password123')).data.user.fullName, 'Lara C. Cruz');
  assert.equal((await options()).find(o => o.employeeId === 'EMP-150').account, 'lara.c');

  const again = await saveAccount('EMP-150', { create: true, fullName: 'Lara Cruz', username: 'lara.two', roleId: 'ROL-06', status: 'active', password: 'Password123' });
  assert.equal(again.status, 409);

  // Editing: blank password keeps it; a name equal to HR's follows HR again.
  const edited = await saveAccount('EMP-150', { fullName: 'Lara Cruz', username: 'lara.c', roleId: 'ROL-06', status: 'inactive', password: '' });
  assert.equal(edited.status, 200);
  assert.deepEqual({ ...edited.data.account, lastActivity: null }, { employeeId: 'EMP-150', fullName: 'Lara Cruz', username: 'lara.c', roleId: 'ROL-06', status: 'inactive', lastActivity: null });
  assert.equal(t.db.prepare('SELECT display_name AS d FROM users WHERE employee_id = ?').get('EMP-150').d, null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate } from './auth.js';
import { clearSession, getCurrentUser, SESSION_KEY, startSession } from './session.js';
import { getRoleHomePath } from '../navigation/routes.js';

class MemoryStorage {
  #data = new Map();
  getItem(key) { return this.#data.get(key) ?? null; }
  setItem(key, value) { this.#data.set(key, String(value)); }
  removeItem(key) { this.#data.delete(key); }
}

test('active credentials authenticate with a normalized username and exact password', () => {
  const result = authenticate('  CARLO.D@GMAIL.COM ', 'Admin12345');
  assert.equal(result.ok, true);
  assert.equal(result.user.employeeId, 'EMP-002');
  assert.equal(result.user.roleId, 'ROL-01');
  assert.equal('password' in result.user, false);
});

test('invalid credentials use a generic error and inactive accounts are rejected', () => {
  assert.deepEqual(authenticate('carlo.d@gmail.com', 'wrong'), { ok: false, code: 'INVALID_CREDENTIALS', message: 'The username or password you entered is incorrect.' });
  const inactive = authenticate('rico.b@gmail.com', 'Admin12345');
  assert.equal(inactive.ok, false);
  assert.equal(inactive.code, 'ACCOUNT_INACTIVE');
});

test('session storage persists only public account fields and supports logout', () => {
  const storage = new MemoryStorage();
  const result = authenticate('paolo.r@gmail.com', 'Admin12345');
  const session = startSession(result.user, storage);
  assert.equal(session.employeeId, 'EMP-014');
  assert.equal('password' in JSON.parse(storage.getItem(SESSION_KEY)), false);
  assert.equal(getCurrentUser(storage).fullName, 'Paolo Reyes');
  clearSession(storage);
  assert.equal(getCurrentUser(storage), null);
});

test('corrupt, stale, and inactive session records are removed', () => {
  const storage = new MemoryStorage();
  storage.setItem(SESSION_KEY, '{bad json');
  assert.equal(getCurrentUser(storage), null);
  assert.equal(storage.getItem(SESSION_KEY), null);
  storage.setItem(SESSION_KEY, JSON.stringify({ employeeId: 'EMP-022', fullName: 'Rico Bautista', username: 'rico.b@gmail.com', roleId: 'ROL-06', role: 'Cashier', status: 'inactive' }));
  assert.equal(getCurrentUser(storage), null);
});

test('every active role has the approved home module', () => {
  assert.deepEqual([
    getRoleHomePath('ROL-01'), getRoleHomePath('ROL-02'), getRoleHomePath('ROL-03'),
    getRoleHomePath('ROL-04'), getRoleHomePath('ROL-05'), getRoleHomePath('ROL-06'),
  ], [
    'modules/admin/dashboard/dashboard.html', 'modules/manager/dashboard/dashboard.html',
    'modules/hr/dashboard/dashboard.html', 'modules/finance/dashboard/dashboard.html',
    'modules/operations/dashboard/dashboard.html', 'modules/sales/dashboard/dashboard.html',
  ]);
  assert.equal(getRoleHomePath('ROL-99'), null);
});

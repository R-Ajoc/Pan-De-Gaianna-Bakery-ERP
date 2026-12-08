import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAuditLogs,
  getIntegrations,
  getRolePermissions,
  getRoles,
  getUserAccounts,
} from '../admin-repository.js';

test('role master data uses the documented ROL identifiers', () => {
  const roles = getRoles();
  assert.deepEqual(roles.map(role => role.id), ['ROL-01', 'ROL-02', 'ROL-03', 'ROL-04', 'ROL-05', 'ROL-06']);
  assert.deepEqual(roles.map(role => role.name), ['System Admin', 'Manager', 'HR Staff', 'Finance Staff', 'Baker', 'Cashier']);
  assert(roles.every(role => role.responsibility));
});

test('every master user references a valid role', () => {
  const roles = new Set(getRoles().map(role => role.id));
  const users = getUserAccounts();
  assert.equal(users.length, 7);
  assert.deepEqual(users.map(user => user.employeeId), ['EMP-001', 'EMP-002', 'EMP-009', 'EMP-011', 'EMP-018', 'EMP-014', 'EMP-022']);
  assert(users.every(user => roles.has(user.roleId)));
  assert.equal(new Set(users.map(user => user.employeeId)).size, users.length);
  assert.equal(new Set(users.map(user => user.username.toLowerCase())).size, users.length);
});

test('permission fixtures cover each role and lock in System Admin full access', () => {
  const permissions = getRolePermissions();
  const roleIds = getRoles().map(role => role.id);
  const modules = ['Dashboard', 'Sales', 'Inventory', 'Purchasing', 'Operations', 'Finance', 'HR', 'Administration'];
  const allActions = ['View', 'Add', 'Edit', 'Delete', 'Print'];
  assert.deepEqual(Object.keys(permissions), roleIds);
  for (const roleId of roleIds) assert.deepEqual(Object.keys(permissions[roleId]), modules);
  for (const module of modules) assert.deepEqual(permissions['ROL-01'][module], allActions);
  assert.deepEqual(permissions['ROL-02'].Administration, ['View']);
  assert.deepEqual(permissions['ROL-03'].HR, allActions);
  assert.deepEqual(permissions['ROL-04'].Finance, allActions);
});

test('audit and integration fixtures match the Admin master record sets', () => {
  assert.deepEqual(getAuditLogs().map(log => log.id), ['AUD-1048', 'AUD-1047', 'AUD-1046', 'AUD-1045', 'AUD-1043', 'AUD-1041']);
  assert.deepEqual(getIntegrations().map(connection => connection.id), ['INT-001', 'INT-002', 'INT-003', 'INT-004', 'INT-005']);
  assert.equal(getIntegrations().find(connection => connection.id === 'INT-001').sharedData, 'Sold quantities');
});

test('repository getters return isolated working copies', () => {
  const roles = getRoles();
  roles[0].name = 'Changed';
  assert.equal(getRoles()[0].name, 'System Admin');

  const permissions = getRolePermissions();
  permissions['ROL-06'].Sales.push('Delete');
  assert(!getRolePermissions()['ROL-06'].Sales.includes('Delete'));
});

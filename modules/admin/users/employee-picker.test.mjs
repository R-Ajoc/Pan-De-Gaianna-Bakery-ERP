import test from 'node:test';
import assert from 'node:assert/strict';
import { exactOption, filterEmployeeOptions, optionLabel, unavailableReason } from './employee-picker.js';

const employees = [
  { employeeId: 'EMP-001', fullName: 'Mia Santos', position: 'Manager', status: 'Active', account: 'mia.santos@gmail.com' },
  { employeeId: 'EMP-101', fullName: 'Maria Santos', position: 'Head Baker', status: 'Active', account: null },
  { employeeId: 'EMP-103', fullName: 'Ana Lim', position: 'Assistant Baker', status: 'On Leave', account: null },
  { employeeId: 'EMP-150', fullName: 'José Dela Cruz', position: 'Cashier', status: 'Active', account: null },
];
const ids = list => list.map(option => option.employeeId);

test('options read "EMP-001 — Maria Santos"', () => {
  assert.equal(optionLabel(employees[1]), 'EMP-101 — Maria Santos');
  assert.equal(filterEmployeeOptions(employees)[1].label, 'EMP-101 — Maria Santos');
});

test('search matches the employee ID or name, any case, accents ignored', () => {
  assert.deepEqual(ids(filterEmployeeOptions(employees, 'santos')), ['EMP-001', 'EMP-101']);
  assert.deepEqual(ids(filterEmployeeOptions(employees, 'emp-10')), ['EMP-101', 'EMP-103']);
  assert.deepEqual(ids(filterEmployeeOptions(employees, '103')), ['EMP-103']);
  assert.deepEqual(ids(filterEmployeeOptions(employees, 'santos maria')), ['EMP-101'], 'words in any order');
  assert.deepEqual(ids(filterEmployeeOptions(employees, 'jose')), ['EMP-150']);
  assert.deepEqual(ids(filterEmployeeOptions(employees, '  ')), ids(employees), 'blank shows everyone');
  assert.deepEqual(filterEmployeeOptions(employees, 'baker'), [], 'position is not a search key');
  assert.deepEqual(filterEmployeeOptions(employees, 'zzz'), []);
});

test('employees linked to another account cannot be picked, except the account being edited', () => {
  const adding = filterEmployeeOptions(employees);
  assert.equal(adding.find(option => option.employeeId === 'EMP-001').unavailable, true);
  assert.equal(adding.find(option => option.employeeId === 'EMP-101').unavailable, false);
  assert.equal(unavailableReason(employees[0]), 'Already has the account mia.santos@gmail.com');
  const editing = filterEmployeeOptions(employees, '', { currentEmployeeId: 'EMP-001' });
  assert.equal(editing.find(option => option.employeeId === 'EMP-001').unavailable, false);
});

test('only an exact ID or label counts as typed-in selection', () => {
  assert.equal(exactOption(employees, 'emp-101').employeeId, 'EMP-101');
  assert.equal(exactOption(employees, 'EMP-150 — Jose Dela Cruz').employeeId, 'EMP-150');
  assert.equal(exactOption(employees, 'EMP-10'), null);
  assert.equal(exactOption(employees, 'Maria'), null);
  assert.equal(exactOption(employees, ''), null);
});

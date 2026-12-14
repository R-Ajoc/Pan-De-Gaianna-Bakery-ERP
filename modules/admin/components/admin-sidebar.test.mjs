import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { findModulePage, moduleNavigation } from './admin-sidebar.js';

test('Admin navigation exposes all six business modules', () => {
  assert.deepEqual(moduleNavigation.map(module => module.id), [
    'sales', 'inventory', 'purchasing', 'operations', 'finance', 'hr',
  ]);
  assert.ok(moduleNavigation.every(module => module.items.length > 0));
});

test('every Admin module link points to an existing page', async () => {
  for (const module of moduleNavigation) {
    for (const item of module.items) {
      const page = new URL(`../../${item.path}`, import.meta.url);
      await assert.doesNotReject(access(fileURLToPath(page)), `${item.label} should resolve to an existing page`);
    }
  }
});

test('employee-only and placeholder destinations are not exposed', () => {
  const paths = moduleNavigation.flatMap(module => module.items.map(item => item.path));
  assert.equal(paths.includes('hr/employee-portal.html'), false);
  assert.equal(paths.includes('hr/dashboard/dashboard.html'), false);
  assert.equal(paths.includes('finance/dashboard/dashboard.html'), false);
  assert.equal(paths.includes('operations/mock-receiver/mock-receiver.html'), false);
});

test('module pages resolve only from the Admin navigation allowlist', () => {
  const sales = findModulePage('sales-dashboard');
  assert.equal(sales.module.id, 'sales');
  assert.equal(sales.item.path, 'sales/dashboard/dashboard.html');
  assert.equal(findModulePage('sales/not-allowed.html'), null);
  assert.equal(findModulePage(''), null);
});

test('Daily Wage Rates is a System Admin page under Human Resources, never embedded', () => {
  const hr = moduleNavigation.find(module => module.id === 'hr');
  const item = hr.items.find(candidate => candidate.id === 'hr-wage-rates');
  assert.equal(item.label, 'Daily Wage Rates');
  assert.equal(item.path, 'admin/wage-rates/wage-rates.html');
  assert.equal(item.adminPage, true);
  assert.equal(findModulePage('hr-wage-rates'), null, 'the module viewer does not open it');
});

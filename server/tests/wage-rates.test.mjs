import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { startTestServer } from './harness.mjs';

const t = await startTestServer();
const { parseRateToCentavos, centavosToPesos, wageRatesKey } = await import('../wage-rates.js');
test.after(() => t.close());

const admin = t.sessionFor('ROL-01');
const manager = t.sessionFor('ROL-02');
const hrStaff = t.sessionFor('ROL-03');
const hrKey = 'pdg_hr_employees_v1';

// HR payroll's own conversion from the pesos saved on an employee record to centavos.
const payrollSource = readFileSync(new URL('../../modules/hr/payroll/payroll.js', import.meta.url), 'utf8');
const toCentsSource = /const toCents = ([^;]+);/.exec(payrollSource)?.[1];
const payrollToCents = toCentsSource && runInNewContext(toCentsSource);

const employees = () => JSON.parse(t.kv.get(hrKey));
const rateRow = position => {
  const row = t.db.prepare('SELECT position, rate_centavos AS rateCentavos FROM wage_rates WHERE position = ?').get(position);
  return row && { ...row };
};
const changeRows = () => t.db.prepare('SELECT * FROM wage_rate_changes ORDER BY id').all();
const auditRows = () => t.db.prepare("SELECT * FROM audit_log WHERE action LIKE '%daily wage rate' ORDER BY id").all();
const save = (body, session = admin) => t.api('PUT', '/api/admin/wage-rates', { body, session });

const staff = [
  { id: 'EMP-001', name: 'Mia Santos', role: 'Manager', status: 'Active', dailyRate: 1200 },
  { id: 'EMP-201', name: 'Lito Baker', role: 'Baker', status: 'Active', dailyRate: 600, phone: '0917', hireDate: '2026-01-05' },
  { id: 'EMP-202', name: 'Rosa Baker', role: 'baker', status: 'On Leave', dailyRate: 600 },
  { id: 'EMP-203', name: 'Nilo Baker', role: 'Baker', status: 'Active', dailyRate: 575.5 },
  { id: 'EMP-204', name: 'Ana Cashier', role: 'Cashier', status: 'Active', dailyRate: 550 },
];

test('rates parse to integer centavos: greater than zero, at most two decimals', () => {
  for (const [input, centavos] of [['650', 65000], ['650.5', 65050], ['650.05', 65005], ['1,250.75', 125075], [650.1, 65010], [' 0.01 ', 1], ['9999999.99', 999999999]]) {
    assert.deepEqual(parseRateToCentavos(input), { ok: true, centavos }, String(input));
  }
  for (const input of ['0', '0.00', '-5', '12.345', 'abc', '', null, undefined, '1e3', '.5', '10000000', Number.NaN]) {
    assert.equal(parseRateToCentavos(input).ok, false, String(input));
  }
});

test('only the System Admin can read or change daily wage rates', async () => {
  assert.equal((await t.api('GET', '/api/admin/wage-rates')).status, 401);
  assert.equal((await t.api('GET', '/api/admin/wage-rates', { session: manager })).status, 403);
  assert.equal((await t.api('GET', '/api/admin/wage-rates', { session: hrStaff })).status, 403);
  assert.equal((await t.api('GET', '/api/admin/wage-rates', { session: admin })).status, 200);
  // A session that does not match the account (here: a System Admin username with another role) is refused.
  assert.equal((await t.api('GET', '/api/admin/wage-rates', { session: { ...admin, roleId: 'ROL-02' } })).status, 401);

  const body = { mode: 'add', position: 'Baker', rate: '600', scope: 'new-only', expectedOldCentavos: null };
  assert.equal((await save(body, manager)).status, 403);
  assert.equal((await save(body, hrStaff)).status, 403);
  assert.equal((await t.api('PUT', '/api/admin/wage-rates', { body })).status, 401);
  assert.equal((await t.api('POST', '/api/admin/wage-rates/preview', { body: { position: 'Baker', rate: '600' }, session: manager })).status, 403);
  assert.equal(rateRow('Baker'), undefined, 'refused requests save nothing');

  // The published copy HR's form reads can only be written by the server.
  assert.equal(await t.putKv(wageRatesKey, { version: 1, rates: [{ position: 'Baker', rateCentavos: 1 }] }), 403);
  assert.equal((await fetch(`${t.base}/api/kv/${wageRatesKey}`, { method: 'DELETE' })).status, 403);
});

test('rates are validated and unique per position (ignoring case)', async () => {
  assert.equal(await t.putKv(hrKey, staff), 204);
  for (const rate of ['0', '-1', '12.345', 'abc', '']) {
    const res = await save({ mode: 'add', position: 'Baker', rate, scope: 'new-only', expectedOldCentavos: null });
    assert.equal(res.status, 400, `rate ${rate}`);
  }
  assert.equal((await save({ mode: 'add', position: '  ', rate: '600', scope: 'new-only', expectedOldCentavos: null })).status, 400);
  assert.equal((await save({ mode: 'add', position: 'Baker', rate: '600', scope: 'everyone', expectedOldCentavos: null })).status, 400);

  const added = await save({ mode: 'add', position: 'Baker', rate: '600', scope: 'new-only', expectedOldCentavos: null });
  assert.equal(added.status, 200);
  assert.deepEqual(rateRow('baker'), { position: 'Baker', rateCentavos: 60000 });

  const duplicate = await save({ mode: 'add', position: 'baker', rate: '610', scope: 'new-only', expectedOldCentavos: null });
  assert.equal(duplicate.status, 409);
  assert.match(duplicate.data.message, /already has a default daily rate/);
  assert.equal((await save({ mode: 'edit', position: 'Cashier', rate: '550', scope: 'new-only', expectedOldCentavos: null })).status, 404);
  assert.equal((await save({ mode: 'edit', position: 'Baker', rate: '600.00', scope: 'new-only', expectedOldCentavos: 60000 })).status, 400, 'same rate');
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM wage_rates').get().n, 1);
});

test('preview shows the old rate, new rate and employees with that position', async () => {
  const res = await t.api('POST', '/api/admin/wage-rates/preview', { body: { position: 'BAKER', rate: '650' }, session: admin });
  assert.equal(res.status, 200);
  assert.deepEqual({ ...res.data }, { ok: true, position: 'Baker', isNew: false, oldCentavos: 60000, newCentavos: 65000, affectedEmployees: 3 });
});

test('"new employees only" keeps every saved employee rate', async () => {
  const before = t.kv.get(hrKey);
  const res = await save({ mode: 'edit', position: 'Baker', rate: '650', scope: 'new-only', expectedOldCentavos: 60000 });
  assert.equal(res.status, 200);
  assert.equal(res.data.employeesUpdated, 0);
  assert.equal(t.kv.get(hrKey), before, 'HR employee records are untouched');
  assert.equal(rateRow('Baker').rateCentavos, 65000);
});

test('a change confirmed against an old rate is refused', async () => {
  const res = await save({ mode: 'edit', position: 'Baker', rate: '700', scope: 'existing', expectedOldCentavos: 60000 });
  assert.equal(res.status, 409);
  assert.equal(rateRow('Baker').rateCentavos, 65000);
});

test('"also update existing employees" updates only that position and keeps other fields', async () => {
  const res = await save({ mode: 'edit', position: 'Baker', rate: '700.25', scope: 'existing', expectedOldCentavos: 65000 });
  assert.equal(res.status, 200);
  assert.equal(res.data.employeesUpdated, 3);
  const after = employees();
  for (const id of ['EMP-201', 'EMP-202', 'EMP-203']) assert.equal(after.find(e => e.id === id).dailyRate, 700.25, id);
  assert.equal(after.find(e => e.id === 'EMP-204').dailyRate, 550, 'Cashier keeps its rate');
  assert.equal(after.find(e => e.id === 'EMP-001').dailyRate, 1200, 'Manager keeps its rate');
  assert.deepEqual(after.find(e => e.id === 'EMP-201'), { ...staff[1], dailyRate: 700.25 }, 'other fields are kept');
  const published = JSON.parse(t.kv.get(wageRatesKey));
  assert.deepEqual(published.rates, [{ position: 'Baker', rateCentavos: 70025 }]);
});

test('every change is recorded with role, rates, date, account, scope and count', async () => {
  const changes = changeRows();
  assert.equal(changes.length, 3);
  assert.deepEqual(changes.map(c => [c.position, c.old_rate_centavos, c.new_rate_centavos, c.scope, c.employees_updated]), [
    ['Baker', null, 60000, 'new-only', 0],
    ['Baker', 60000, 65000, 'new-only', 0],
    ['Baker', 65000, 70025, 'existing', 3],
  ]);
  const adminName = t.db.prepare('SELECT e.full_name AS name FROM users u JOIN employees e ON e.id = u.employee_id WHERE u.username = ?').get(admin.username).name;
  for (const change of changes) {
    assert.equal(change.changed_by_username, admin.username);
    assert.equal(change.changed_by_name, adminName);
    assert.match(change.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/);
  }
  const audits = auditRows();
  assert.deepEqual(audits.map(a => a.action), ['Added daily wage rate', 'Changed daily wage rate', 'Changed daily wage rate']);
  const last = audits.at(-1);
  assert.equal(last.user, adminName);
  assert.equal(last.role, 'System Admin');
  assert.equal(last.module, 'HR');
  assert.equal(last.record_id, 'Baker');
  assert.match(last.description, /₱650\.00 → ₱700\.25/);
  assert.match(last.description, /updated 3 existing employees/);
  assert.match(last.description, new RegExp(admin.username.replace('.', '\\.')));
});

test('if any part fails, the rate, employees, history and audit stay unchanged', async () => {
  const counts = () => [changeRows().length, auditRows().length];
  const before = counts();
  assert.equal(await t.putKv(hrKey, '{not json'), 204);
  const res = await save({ mode: 'edit', position: 'Baker', rate: '800', scope: 'existing', expectedOldCentavos: 70025 });
  assert.equal(res.status, 500);
  assert.equal(rateRow('Baker').rateCentavos, 70025);
  assert.deepEqual(counts(), before);
  assert.deepEqual(JSON.parse(t.kv.get(wageRatesKey)).rates, [{ position: 'Baker', rateCentavos: 70025 }]);
  assert.equal(await t.putKv(hrKey, staff), 204);
});

test('payroll reads back exactly the saved rate', async () => {
  assert.equal(typeof payrollToCents, 'function', "payroll.js still converts dailyRate with its toCents helper");
  for (let centavos = 1; centavos <= 2_000_000; centavos += 997) {
    assert.equal(payrollToCents(centavosToPesos(centavos)), centavos, `centavos ${centavos}`);
  }
  for (const centavos of [29, 1005, 57551, 999999999]) assert.equal(payrollToCents(centavosToPesos(centavos)), centavos);
  const res = await save({ mode: 'edit', position: 'Baker', rate: '575.29', scope: 'existing', expectedOldCentavos: 70025 });
  assert.equal(res.status, 200);
  for (const employee of employees().filter(e => /baker/i.test(e.role))) assert.equal(payrollToCents(employee.dailyRate), 57529);
});

test('rates list shows every position HR uses, with or without a default', async () => {
  const res = await t.api('GET', '/api/admin/wage-rates', { session: admin });
  const byPosition = Object.fromEntries(res.data.rates.map(r => [r.position, r]));
  assert.equal(byPosition.Baker.rateCentavos, 57529);
  assert.equal(byPosition.Baker.employees, 3);
  assert.equal(byPosition.Cashier.rateCentavos, null);
  assert.equal(byPosition.Cashier.employees, 1);
  assert.equal(res.data.changes[0].newCentavos, 57529);
});

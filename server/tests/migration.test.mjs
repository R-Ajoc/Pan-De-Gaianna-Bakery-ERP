import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// A database made before Daily Wage Rates: the schema up to section 5, users without display_name.
const dir = mkdtempSync(join(tmpdir(), 'pdg-erp-migration-'));
const path = join(dir, 'erp.db');
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const oldSchema = schema.slice(0, schema.indexOf('-- 5. Daily wage rates'));
assert.ok(oldSchema.length < schema.length, 'schema.sql still has its Daily Wage Rates section');
const old = new DatabaseSync(path);
old.exec(oldSchema);
old.exec(`INSERT INTO roles (id, name) VALUES ('ROL-06', 'Cashier');
  INSERT INTO employees (id, full_name, position, role_id, status) VALUES ('EMP-014', 'Paolo Reyes', 'Cashier', 'ROL-06', 'Active');
  INSERT INTO users (username, employee_id, role_id, password_hash, status) VALUES ('paolo.r', 'EMP-014', 'ROL-06', 'scrypt$x$y', 'active');
  INSERT INTO kv_store (key, value, module) VALUES ('pdg_hr_employees_v1', '[{"id":"EMP-014","name":"Paolo Reyes","role":"Cashier","dailyRate":550}]', 'hr');`);
assert.equal(old.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'display_name'), false);
old.close();

process.env.ERP_DB_PATH = path;
const { db, kv } = await import('../db.js');
test.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });

test('starting the server upgrades an older database without losing data', () => {
  assert.ok(db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'display_name'));
  for (const table of ['wage_rates', 'wage_rate_changes']) {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table), table);
  }
  assert.deepEqual({ ...db.prepare('SELECT username, employee_id AS e, display_name AS d FROM users').get() }, { username: 'paolo.r', e: 'EMP-014', d: null });
  assert.equal(JSON.parse(kv.get('pdg_hr_employees_v1'))[0].dailyRate, 550, 'saved employee rates are untouched');
});

test('the upgrade can run again safely', async () => {
  const { readFileSync: read } = await import('node:fs');
  assert.doesNotThrow(() => db.exec(read(new URL('../schema.sql', import.meta.url), 'utf8')));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

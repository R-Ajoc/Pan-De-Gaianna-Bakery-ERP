// SQLite access for the ERP backend (Node's built-in node:sqlite, no native build needed).
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedMaster } from './seed/master.js';

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(here, '..');
export const dbPath = process.env.ERP_DB_PATH || join(here, 'data', 'erp.db');

mkdirSync(dirname(dbPath), { recursive: true });
export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'));
// Columns added after the first release: add them to databases created before.
// users.display_name: the name shown for an account when the System Admin changed it from HR's name.
for (const [table, column, type] of [['roles', 'responsibility', 'TEXT'], ['users', 'last_login', 'TEXT'], ['users', 'display_name', 'TEXT']]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

// Rebuilds master data and the ID crosswalk from the modules' seed files.
export const reseedMaster = () => seedMaster(db, repoRoot);
export async function ensureMasterData() {
  if (db.prepare('SELECT COUNT(*) AS n FROM products').get().n === 0) return reseedMaster();
  return null;
}

// Which module owns a browser storage key (see docs/data-dictionary.md).
const modulePrefixes = [
  ['pan-de-gaianna.sales', 'sales'],
  ['pan-de-gaianna.finance', 'finance'],
  ['pan-de-gaianna.operations', 'operations'],
  ['pdg.operations', 'inventory'], // written by Inventory's ProductStock page
  ['pdg.inventory', 'inventory'],
  ['pdg_hr_', 'hr'],
  ['gis_inventory_alerts', 'inventory'],
  ['gis_', 'purchasing'],
  ['pan-de-gaianna.auth', 'auth'],
];
export function moduleOf(key) {
  const match = modulePrefixes.find(([prefix]) => key.startsWith(prefix));
  return match ? match[1] : 'other';
}

export function getEpoch() {
  const row = db.prepare('SELECT value FROM meta WHERE name = ?').get('epoch');
  if (row) return row.value;
  return newEpoch();
}

export function newEpoch() {
  const epoch = randomUUID();
  db.prepare('INSERT INTO meta (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value').run('epoch', epoch);
  return epoch;
}

const selectAll = db.prepare('SELECT key, value FROM kv_store');
const selectOne = db.prepare('SELECT value FROM kv_store WHERE key = ?');
const upsert = db.prepare(`INSERT INTO kv_store (key, value, module, updated_at) VALUES (?, ?, ?, datetime('now', 'localtime'))
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, module = excluded.module, updated_at = excluded.updated_at`);
const remove = db.prepare('DELETE FROM kv_store WHERE key = ?');
const summary = db.prepare(`SELECT module, COUNT(*) AS keys, SUM(LENGTH(value)) AS bytes, MAX(updated_at) AS last_updated
  FROM kv_store GROUP BY module ORDER BY module`);

export const kv = {
  all() {
    const items = {};
    for (const row of selectAll.all()) items[row.key] = row.value;
    return items;
  },
  get(key) { return selectOne.get(key)?.value ?? null; },
  set(key, value) { upsert.run(key, value, moduleOf(key)); },
  delete(key) { remove.run(key); },
  clear() { db.exec('DELETE FROM kv_store'); },
  summary() { return summary.all(); },
};

// HR is the employee register: whenever HR saves its employee list, mirror it into the employees
// table (name, position, branch, status). Sign-in accounts keep their role; nobody is deleted here.
export const hrEmployeesKey = 'pdg_hr_employees_v1';
export function syncHrEmployees(json) {
  let list;
  try { list = JSON.parse(json); } catch { return 0; }
  if (!Array.isArray(list)) return 0;
  const branchFor = db.prepare("SELECT canonical_id AS id FROM id_crosswalk WHERE entity = 'branch' AND module = 'hr' AND local_id = ?");
  const upsert = db.prepare(`INSERT INTO employees (id, full_name, position, branch_id, status) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET full_name = excluded.full_name, position = excluded.position,
      branch_id = COALESCE(excluded.branch_id, employees.branch_id), status = excluded.status`);
  const link = db.prepare(`INSERT OR IGNORE INTO id_crosswalk (entity, module, local_id, canonical_id, match_type, confirmed)
    VALUES ('employee', 'hr', ?, ?, 'exact', 1)`);
  let count = 0;
  db.exec('BEGIN');
  try {
    for (const e of list) {
      const id = String(e?.id || '').trim().toUpperCase();
      if (!/^EMP-\d{3,}$/.test(id) || !String(e.name || '').trim()) continue;
      upsert.run(id, String(e.name).trim(), e.role || null, branchFor.get(e.branch || '')?.id || null, e.status || 'Active');
      link.run(id, id);
      count += 1;
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    console.warn('HR employee sync failed:', error.message);
    return 0;
  }
  recordAudit({ action: 'Synchronized employees', module: 'HR', description: `${count} HR employee records copied to the employees table.` });
  return count;
}

// Audit log (Admin → Audit Logs, Admin Dashboard).
export const manilaNow = () => `${new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 19)}+08:00`;
const insertAudit = db.prepare('INSERT INTO audit_log (at, user, role, action, module, record_id, result, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
export function recordAudit({ user, role = null, action, module, recordId = null, result = 'Success', description = '' }) {
  if (!action || !module) return;
  insertAudit.run(manilaNow(), String(user || 'System Integration').slice(0, 120), role ? String(role).slice(0, 60) : null,
    String(action).slice(0, 120), String(module).slice(0, 60), recordId ? String(recordId).slice(0, 80) : null,
    result === 'Failed' ? 'Failed' : 'Success', String(description || '').slice(0, 500));
}

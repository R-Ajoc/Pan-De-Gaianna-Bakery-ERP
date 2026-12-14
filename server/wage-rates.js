// Daily wage rates: one default daily rate per HR position, kept by the System Admin
// (Admin → Human Resources → Daily Wage Rates). Amounts are integer centavos.
//
// HR's employee form reads the defaults from the read-only copy published under `pdg_hr_wage_rates_v1`
// (only this server writes it) and saves the rate on the employee record (`dailyRate`, in pesos, which
// HR payroll converts with Math.round(dailyRate * 100)). A change applies to new employees only, or
// also updates the saved rate of existing employees with that position, in one transaction with its
// history row and audit entry.
import { db, kv, hrEmployeesKey, manilaNow, recordAudit } from './db.js';

export const wageRatesKey = 'pdg_hr_wage_rates_v1';
export const MAX_RATE_CENTAVOS = 999_999_999; // ₱9,999,999.99, the HR form's limit
export const SCOPES = Object.freeze(['new-only', 'existing']);

const fail = (status, message) => Object.assign(new Error(message), { status });

// "650", "650.5", "650.50", "1,250.75" → centavos. Up to two decimals, greater than zero.
export function parseRateToCentavos(value) {
  const text = typeof value === 'number'
    ? (Number.isFinite(value) ? String(value) : '')
    : String(value ?? '').trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return { ok: false, message: 'Enter the daily rate in pesos with up to two decimal places, e.g. 650 or 650.50.' };
  }
  const [whole, fraction = ''] = text.split('.');
  const centavos = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(centavos) || centavos <= 0) return { ok: false, message: 'The daily rate must be greater than zero.' };
  if (centavos > MAX_RATE_CENTAVOS) return { ok: false, message: 'The daily rate must be at most ₱9,999,999.99.' };
  return { ok: true, centavos };
}

// The pesos value saved on an employee record. Math.round(pesos * 100) gives back the centavos exactly.
export const centavosToPesos = centavos => centavos / 100;
export const formatPeso = centavos => `₱${(centavos / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function normalizePosition(value) {
  const position = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!position) return { ok: false, message: 'Enter a role or position.' };
  if (position.length > 60) return { ok: false, message: 'Keep the role or position under 60 characters.' };
  return { ok: true, position };
}
const samePosition = (a, b) => String(a ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === String(b ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

// HR's saved employee list: null when HR has not saved one yet; throws when it cannot be read,
// so a change that must update employees never half-applies.
function readHrEmployees({ strict = false } = {}) {
  const raw = kv.get(hrEmployeesKey);
  if (raw == null) return null;
  try {
    const list = JSON.parse(raw);
    if (Array.isArray(list)) return list;
  } catch { /* handled below */ }
  if (strict) throw fail(500, "HR's employee list could not be read, so no rates were changed.");
  return null;
}

const getRate = db.prepare('SELECT position, rate_centavos AS rateCentavos, updated_at AS updatedAt, updated_by AS updatedBy FROM wage_rates WHERE position = ?');
const allRates = db.prepare('SELECT position, rate_centavos AS rateCentavos, updated_at AS updatedAt, updated_by AS updatedBy FROM wage_rates ORDER BY position');
const upsertRate = db.prepare(`INSERT INTO wage_rates (position, rate_centavos, updated_at, updated_by) VALUES (?, ?, ?, ?)
  ON CONFLICT(position) DO UPDATE SET rate_centavos = excluded.rate_centavos, updated_at = excluded.updated_at, updated_by = excluded.updated_by`);
const insertChange = db.prepare(`INSERT INTO wage_rate_changes
  (at, position, old_rate_centavos, new_rate_centavos, scope, employees_updated, changed_by_username, changed_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
const recentChanges = db.prepare(`SELECT id, at, position, old_rate_centavos AS oldCentavos, new_rate_centavos AS newCentavos, scope,
    employees_updated AS employeesUpdated, changed_by_username AS changedByUsername, changed_by_name AS changedByName
  FROM wage_rate_changes ORDER BY id DESC LIMIT ?`);

// Writes the read-only copy HR's form reads (hydrated into the browser by the storage bridge).
export function publishWageRates() {
  kv.set(wageRatesKey, JSON.stringify({ version: 1, rates: allRates.all().map(({ position, rateCentavos }) => ({ position, rateCentavos })) }));
}
export function ensureWageRatesPublished() {
  if (kv.get(wageRatesKey) == null) publishWageRates();
}

// Positions to show: every default rate plus every position HR employees hold, with head counts.
export function listWageRates({ changes = 20 } = {}) {
  const employees = readHrEmployees() || [];
  const rows = allRates.all().map(rate => ({ ...rate, employees: 0 }));
  for (const employee of employees) {
    const role = String(employee?.role ?? '').trim();
    if (!role) continue;
    let row = rows.find(item => samePosition(item.position, role));
    if (!row) rows.push(row = { position: role.replace(/\s+/g, ' '), rateCentavos: null, updatedAt: null, updatedBy: null, employees: 0 });
    row.employees += 1;
  }
  rows.sort((a, b) => a.position.localeCompare(b.position));
  return { rates: rows, changes: recentChanges.all(changes) };
}

// What a change would do, for the confirmation step.
export function previewWageRateChange({ position: positionInput, rate }) {
  const position = normalizePosition(positionInput);
  if (!position.ok) throw fail(400, position.message);
  const parsed = parseRateToCentavos(rate);
  if (!parsed.ok) throw fail(400, parsed.message);
  const existing = getRate.get(position.position);
  const employees = readHrEmployees() || [];
  return {
    position: existing?.position || position.position,
    isNew: !existing,
    oldCentavos: existing ? existing.rateCentavos : null,
    newCentavos: parsed.centavos,
    affectedEmployees: employees.filter(employee => samePosition(employee?.role, position.position)).length,
  };
}

// Adds (mode 'add') or changes (mode 'edit') a default rate. expectedOldCentavos is the old rate the
// System Admin confirmed (null for a new one): if it changed since, nothing is saved.
export function applyWageRateChange({ mode, position: positionInput, rate, scope, expectedOldCentavos }, account) {
  if (!['add', 'edit'].includes(mode)) throw fail(400, 'Choose whether to add or edit a rate.');
  if (!SCOPES.includes(scope)) throw fail(400, 'Choose whether the rate applies to new employees only or also to existing employees.');
  const preview = previewWageRateChange({ position: positionInput, rate });
  if (mode === 'add' && !preview.isNew) throw fail(409, `${preview.position} already has a default daily rate. Edit it instead.`);
  if (mode === 'edit' && preview.isNew) throw fail(404, `${preview.position} has no default daily rate yet. Add it instead.`);
  if ((expectedOldCentavos ?? null) !== preview.oldCentavos) {
    throw fail(409, `The ${preview.position} rate changed since you reviewed it. Review the change again.`);
  }
  if (preview.oldCentavos === preview.newCentavos) throw fail(400, `${preview.position} is already ${formatPeso(preview.newCentavos)} a day.`);

  const at = manilaNow();
  let employeesUpdated = 0;
  db.exec('BEGIN');
  try {
    upsertRate.run(preview.position, preview.newCentavos, at, account.username);
    if (scope === 'existing') {
      const employees = readHrEmployees({ strict: true });
      if (employees) {
        const pesos = centavosToPesos(preview.newCentavos);
        const next = employees.map(employee => {
          if (!samePosition(employee?.role, preview.position) || Math.round(Number(employee.dailyRate) * 100) === preview.newCentavos) return employee;
          employeesUpdated += 1;
          return { ...employee, dailyRate: pesos };
        });
        if (employeesUpdated) kv.set(hrEmployeesKey, JSON.stringify(next));
      }
    }
    insertChange.run(at, preview.position, preview.oldCentavos, preview.newCentavos, scope, employeesUpdated, account.username, account.fullName);
    const scopeText = scope === 'existing'
      ? `also updated ${employeesUpdated} existing employee${employeesUpdated === 1 ? '' : 's'} with this position`
      : 'new employees only; existing employees keep their saved rate';
    recordAudit({
      user: account.fullName, role: account.role, module: 'HR', recordId: preview.position,
      action: preview.isNew ? 'Added daily wage rate' : 'Changed daily wage rate',
      description: `${preview.position}: ${preview.isNew ? 'new default' : `${formatPeso(preview.oldCentavos)} →`} ${formatPeso(preview.newCentavos)} a day (${scopeText}). Changed by ${account.username} on ${at.slice(0, 10)}.`,
    });
    publishWageRates();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { ok: true, ...preview, scope, employeesUpdated, at };
}

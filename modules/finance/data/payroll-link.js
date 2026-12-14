// Payroll that HR distributes (browser key pdg_hr_payroll_v1) waits here for Finance to release the money.
// Finance reads HR's records and writes back only finance* fields; HR's own fields stay as they are.
// The bakery's pay rules: a weekly payroll from Monday to Saturday, a fixed 6 days, salary = daily rate x 6,
// paid in cash from Cash on hand on Saturday.
// Each employee's salary is released one by one. Controls: each salary must be 6 days x daily rate, enough cash on hand, no record paid twice,
// a reason to return it to HR, and the releaser's name and time are kept.
import { readState, writeState, nextReference, cents, requireName, cleanNote, cashAccountId, today } from './state.js';
import { cashBalances } from './cash.js';
import { recordAudit } from '../../../core/api/audit.js';

export const hrKey = 'pdg_hr_payroll_v1';

function readHr() {
  try {
    const data = JSON.parse(globalThis.localStorage?.getItem(hrKey));
    return Array.isArray(data?.records) ? data : {records: []};
  } catch { return {records: []}; }
}
const batchKey = record => [record.start, record.end, record.branch].join('|');
const salaryCents = record => Number(record.grossCents) || 0;

// HR's distributed payroll not yet decided by Finance, one batch per week and branch. total is in pesos.
export function pendingPayrolls() {
  const groups = new Map();
  for (const record of readHr().records) {
    if (record.status !== 'distributed' || record.financeStatus) continue;
    const key = batchKey(record);
    if (!groups.has(key)) groups.set(key, {key, start: record.start, end: record.end, branch: record.branch, records: []});
    groups.get(key).records.push(record);
  }
  return [...groups.values()].map(batch => ({...batch, total: cents(batch.records.reduce((sum, record) => sum + salaryCents(record), 0) / 100)}))
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));
}

// A pay week runs Monday to Saturday; the salary is released on its Saturday.
const day = date => new Date(`${date}T00:00:00Z`);
export const payDay = end => day(end).toLocaleDateString('en-PH', {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
export function weekProblem(batch) {
  if (day(batch.start).getUTCDay() !== 1 || day(batch.end).getUTCDay() !== 6 || day(batch.end) - day(batch.start) !== 5 * 86400000)
    return `The pay week must run Monday to Saturday, but HR sent ${batch.start} to ${batch.end}.`;
  return '';
}
// Every pay week is a fixed 6 days (Monday to Saturday): salary = daily rate x 6.
export const weekDays = 6;
export const salaryAddsUp = record => Number(record.paidDays) === weekDays && salaryCents(record) > 0 && salaryCents(record) === (Number(record.dailyRateCents) || 0) * weekDays;

// Each employee's salary is released (or returned) one at a time.
function findRecord(recordId) {
  const record = readHr().records.find(item => item.id === recordId && item.status === 'distributed' && !item.financeStatus);
  if (!record) throw new Error('This salary is no longer waiting for Finance.');
  return record;
}
function markHr(recordId, fields) {
  const data = readHr();
  data.records = data.records.map(record => record.id === recordId && record.status === 'distributed' ? {...record, ...fields} : record);
  globalThis.localStorage.setItem(hrKey, JSON.stringify(data));
}

export function releaseSalary(recordId, {by, note = ''}) {
  by = requireName(by); note = cleanNote(note);
  const record = findRecord(recordId), state = readState(), amount = cents(salaryCents(record) / 100);
  state.payrollReleases ||= [];
  const week = weekProblem(record);
  if (week) throw new Error(`${week} Return it to HR.`);
  if (today() < record.end) throw new Error(`Salary for this week is released on ${payDay(record.end)}.`);
  if (!salaryAddsUp(record)) throw new Error(`Salary for ${record.employeeName} is not 6 days x daily rate. Return it to HR.`);
  const paid = state.payrollReleases.find(release => release.recordIds.includes(record.id));
  if (paid) throw new Error(`${record.employeeName}'s salary was already released as ${paid.reference}. Return it to HR to check.`);
  const cash = cashBalances(state).find(item => item.id === cashAccountId);
  if (cash.balance < amount) throw new Error(`Cash on hand has ${cash.balance.toFixed(2)}, but ${record.employeeName}'s salary needs ${amount.toFixed(2)}.`);
  const now = new Date().toISOString();
  const release = {reference: nextReference(state.payrollReleases.map(item => item.reference), 'PAY'), batchKey: batchKey(record),
    employeeId: record.employeeId, employeeName: record.employeeName, start: record.start, end: record.end, branch: record.branch, amount,
    accountId: cashAccountId, date: today(), note, releasedBy: by, releasedAt: now, recordIds: [record.id]};
  state.payrollReleases.push(release);
  writeState(state);
  markHr(record.id, {financeStatus: 'Released', financeReference: release.reference, financeDecisionBy: by, financeDecisionAt: now, financeDecisionNote: note});
  recordAudit('Released salary', 'Finance', release.reference, `₱${amount.toFixed(2)} paid in cash to ${record.employeeName} (${record.employeeId}).`);
  return release;
}

export function returnSalary(recordId, by, reason) {
  by = requireName(by);
  reason = cleanNote(reason, 'Enter why the salary is returned to HR.');
  const record = findRecord(recordId);
  markHr(record.id, {financeStatus: 'Returned', financeDecisionBy: by, financeDecisionAt: new Date().toISOString(), financeDecisionNote: reason});
  recordAudit('Returned salary', 'Finance', record.employeeId, `${record.employeeName}: ${reason}`);
  return record;
}

export const listPayrollReleases = () => (readState().payrollReleases || []).slice().reverse();

import { businessDate } from '../data/sales-model.js';

function parseBusinessDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError('Choose a valid business date.');
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.toISOString().slice(0, 10) !== value) throw new TypeError('Choose a valid business date.');
  return date;
}

function formatBusinessDate(date) {
  return date.toISOString().slice(0, 10);
}

export function getSalesPeriodRange(period, selectedDate) {
  const date = parseBusinessDate(selectedDate);
  if (period === 'daily') return { startDate: selectedDate, endDate: selectedDate };
  if (period === 'monthly') {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
    return { startDate: formatBusinessDate(start), endDate: formatBusinessDate(end) };
  }
  if (period === 'yearly') {
    const year = date.getUTCFullYear();
    return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
  }
  if (period !== 'weekly') throw new TypeError('Sales history period must be daily, weekly, monthly, or yearly.');

  const weekdayFromMonday = (date.getUTCDay() + 6) % 7;
  const start = new Date(date.getTime() - weekdayFromMonday * 86400000);
  const end = new Date(start.getTime() + 6 * 86400000);
  return { startDate: formatBusinessDate(start), endDate: formatBusinessDate(end) };
}

export function getSalesPeriodHistory(transactions, period, selectedDate) {
  if (!Array.isArray(transactions)) throw new TypeError('Sales transactions must be an array.');
  const range = getSalesPeriodRange(period, selectedDate);
  const records = transactions.filter(transaction => {
    if (!transaction || transaction.status !== 'completed' || !transaction.createdAt) return false;
    const timestamp = new Date(transaction.createdAt);
    if (Number.isNaN(timestamp.getTime())) return false;
    const date = businessDate(timestamp);
    return date >= range.startDate && date <= range.endDate;
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const salesCentavos = records.reduce((sum, record) => sum + record.totalCentavos, 0);
  if (!Number.isSafeInteger(salesCentavos)) throw new RangeError('Sales history total exceeds the supported amount.');
  return { ...range, transactions: records, salesCentavos, transactionCount: records.length };
}

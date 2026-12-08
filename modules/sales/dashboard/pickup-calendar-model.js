import { customerDisplayName, pickupBusinessDate } from '../data/customer-model.js';
import { businessDate } from '../data/sales-model.js';

export function isoCalendarDate(year, monthIndex, day) {
  const date = new Date(Date.UTC(year, monthIndex, day));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function buildPickupCalendar(year, monthIndex, orders, today, selectedDate, { disablePast = false } = {}) {
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const byDate = new Map();
  for (const order of orders) {
    if (order.status === 'collected') continue;
    const date = pickupBusinessDate(order, businessDate);
    if (!date) continue;
    const list = byDate.get(date) || []; list.push(order); byDate.set(date, list);
  }
  const cells = Array.from({ length: totalCells }, (_, index) => {
    const dayOffset = index - firstWeekday + 1; const date = isoCalendarDate(year, monthIndex, dayOffset);
    const dayOrders = byDate.get(date) || [];
    return { date, day: Number(date.slice(-2)), inMonth: date.slice(0, 7) === `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
      isToday: date === today, isSelected: date === selectedDate,
      isPast: date < today,
      disabled: disablePast && date < today,
      confirmedCount: dayOrders.filter(order => order.status === 'confirmed').length,
      readyCount: dayOrders.filter(order => order.status === 'ready').length,
      pickupCount: dayOrders.length };
  });
  return Array.from({ length: totalCells / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
}

export function pickupsForDate(orders, date, businessDate) {
  return orders.filter(order => order.status !== 'collected' && pickupBusinessDate(order, businessDate) === date)
    .sort((a, b) => pickupTime(a).localeCompare(pickupTime(b)) || String(a.reference).localeCompare(String(b.reference)));
}

export function pickupTime(order) {
  if (/^\d{2}:\d{2}$/.test(order.pickupTime || '')) return order.pickupTime;
  const date = new Date(order.pickupAt || '');
  if (Number.isNaN(date.getTime())) return '99:99';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
}

export function shiftCalendarMonth(year, monthIndex, amount) {
  const next = new Date(Date.UTC(year, monthIndex + amount, 1));
  return { year: next.getUTCFullYear(), monthIndex: next.getUTCMonth() };
}

export function pickupCalendarCustomer(order) { return customerDisplayName(order); }

import test from 'node:test';
import assert from 'node:assert/strict';
import { businessDate } from '../data/sales-model.js';
import { buildPickupCalendar, pickupTime, pickupsForDate, shiftCalendarMonth } from './pickup-calendar-model.js';

const flat = cells => cells.flat();

test('calendar builds aligned weekday cells and handles leap-year February', () => {
  const feb = flat(buildPickupCalendar(2024, 1, [], '2024-02-29', '2024-02-29'));
  assert.equal(feb[0].date, '2024-01-28');
  assert.equal(feb[0].inMonth, false);
  assert.equal(feb.filter(day => day.inMonth).length, 29);
  assert.equal(feb.find(day => day.date === '2024-02-29').isToday, true);
  assert.equal(new Date(`${feb.find(day => day.inMonth).date}T12:00:00Z`).getUTCDay(), 4);
});

test('calendar navigation crosses year boundaries both directions', () => {
  assert.deepEqual(shiftCalendarMonth(2026, 11, 1), { year: 2027, monthIndex: 0 });
  assert.deepEqual(shiftCalendarMonth(2027, 0, -1), { year: 2026, monthIndex: 11 });
});

test('date selector calendar disables earlier dates and keeps a selected future day highlighted', () => {
  const cells = flat(buildPickupCalendar(2026, 11, [], '2026-12-08', '2026-12-10', { disablePast: true }));
  assert.equal(cells.find(day => day.date === '2026-12-07').disabled, true);
  assert.equal(cells.find(day => day.date === '2026-12-08').disabled, false);
  assert.equal(cells.find(day => day.date === '2026-12-10').isSelected, true);
});

test('pickups map to saved Manila date, show multiple statuses, sort by time, and exclude collected orders', () => {
  const orders = [
    { reference: 'PRE-B', status: 'ready', pickupAt: '2026-12-08T02:00:00.000Z', pickupDate: '2026-12-08', pickupTime: '10:00' },
    { reference: 'PRE-A', status: 'confirmed', pickupAt: '2026-12-08T01:00:00.000Z', pickupDate: '2026-12-08', pickupTime: '09:00' },
    { reference: 'PRE-C', status: 'collected', pickupDate: '2026-12-08', pickupTime: '08:00' },
    { reference: 'PRE-LEGACY', status: 'confirmed', pickupAt: '2026-12-07T18:30:00.000Z' },
  ];
  const grid = flat(buildPickupCalendar(2026, 11, orders, '2026-12-08', '2026-12-08'));
  const dec8 = grid.find(day => day.date === '2026-12-08');
  assert.equal(dec8.confirmedCount, 2); assert.equal(dec8.readyCount, 1); assert.equal(dec8.pickupCount, 3);
  const selected = pickupsForDate(orders, '2026-12-08', businessDate);
  assert.deepEqual(selected.map(order => order.reference), ['PRE-LEGACY', 'PRE-A', 'PRE-B']);
  assert.equal(pickupTime(selected[0]), '02:30');
  assert.ok(!selected.some(order => order.status === 'collected'));
});

test('an empty selected date has no scheduled pickups', () => {
  assert.deepEqual(pickupsForDate([{ reference: 'x', status: 'collected', pickupDate: '2026-12-08' }], '2026-12-08', businessDate), []);
});

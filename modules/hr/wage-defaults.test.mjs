import test from 'node:test';
import assert from 'node:assert/strict';
import { WAGE_RATES_KEY, positionRateError, rateForPosition, readWageDefaults } from './wage-defaults.js';

const storageWith = value => ({ getItem: key => (key === WAGE_RATES_KEY && value !== undefined ? JSON.stringify(value) : null) });
const published = readWageDefaults(storageWith({ version: 1, rates: [{ position: 'Baker', rateCentavos: 65050 }, { position: 'Cashier', rateCentavos: 55000 }] }));

test('reads the published defaults and ignores invalid entries', () => {
  assert.equal(published.available, true);
  assert.deepEqual(published.list.map(rate => rate.position), ['Baker', 'Cashier']);
  const messy = readWageDefaults(storageWith({ rates: [{ position: 'Baker', rateCentavos: 0 }, { position: '', rateCentavos: 100 }, { position: 'X', rateCentavos: 1.5 }] }));
  assert.deepEqual(messy.list, []);
  assert.equal(readWageDefaults(storageWith(undefined)).available, false, 'nothing published (static server)');
  assert.equal(readWageDefaults({ getItem: () => '{broken' }).available, false);
});

test('choosing a position fills Daily Rate from its default', () => {
  const result = rateForPosition(published, '  baker ');
  assert.equal(result.rate, '650.50');
  assert.equal(result.position, 'Baker');
  assert.match(result.message, /₱650\.50/);
});

test('a position without a default shows a validation error', () => {
  const result = rateForPosition(published, 'Head Baker');
  assert.equal(result.rate, null);
  assert.match(result.error, /Head Baker has no default daily rate yet/);
  assert.match(positionRateError(published, { position: 'Head Baker' }), /System Admin/);
  assert.equal(positionRateError(published, { position: 'Baker' }), '');
});

test('opening and saving an existing employee keeps their saved rate', () => {
  assert.equal(positionRateError(published, { position: 'Head Baker', previousPosition: 'Head Baker' }), '', 'unchanged position, no default needed');
  assert.match(positionRateError(published, { position: 'Head Baker', previousPosition: 'Cashier' }), /no default/, 'a changed position needs one');
});

test('without published defaults nothing is required', () => {
  const none = readWageDefaults(storageWith(undefined));
  assert.equal(positionRateError(none, { position: 'Baker' }), '');
  assert.deepEqual(rateForPosition(none, 'Baker'), { rate: null, error: '' });
  const empty = readWageDefaults(storageWith({ version: 1, rates: [] }));
  assert.match(positionRateError(empty, { position: 'Baker' }), /no default/, 'published but empty: required');
});

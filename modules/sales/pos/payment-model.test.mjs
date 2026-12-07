import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCashPayment, parseCashCentavos } from './payment-model.js';

test('cash parser accepts cents accurately and rejects malformed amounts', () => {
  assert.deepEqual(parseCashCentavos('35'), { valid: true, centavos: 3500, error: '' });
  assert.equal(parseCashCentavos('35.00').centavos, 3500);
  assert.equal(parseCashCentavos('0.50').centavos, 50);
  for (const value of ['', 'abc', '-1', '1.001', 'Infinity', '90071992547409.92']) {
    assert.equal(parseCashCentavos(value).valid, false, `Expected ${value} to be rejected.`);
  }
});

test('cash payment computes exact, overpayment, and insufficient balances', () => {
  assert.deepEqual(calculateCashPayment(3500, 3500), { valid: true, sufficient: true, changeCentavos: 0, amountDueCentavos: 0, error: '' });
  assert.equal(calculateCashPayment(5000, 3500).changeCentavos, 1500);
  assert.equal(calculateCashPayment(10000, 3500).changeCentavos, 6500);
  assert.equal(calculateCashPayment(2000, 3500).amountDueCentavos, 1500);
  assert.equal(calculateCashPayment(2000, 3500).valid, false);
  assert.equal(calculateCashPayment(10000, 0).valid, false);
});

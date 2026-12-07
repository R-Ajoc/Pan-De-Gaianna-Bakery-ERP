export function parseCashCentavos(rawValue) {
  const value = String(rawValue ?? '').trim();
  if (!value) return { valid: false, centavos: null, error: 'Enter the cash amount received.' };
  if (value.startsWith('-')) return { valid: false, centavos: null, error: 'Cash received cannot be negative.' };
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) {
    return { valid: false, centavos: null, error: 'Enter a valid amount with no more than two decimal places.' };
  }
  const [whole, fraction = ''] = value.split('.');
  try {
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
    if (cents > BigInt(Number.MAX_SAFE_INTEGER)) {
      return { valid: false, centavos: null, error: 'Cash amount exceeds the supported limit.' };
    }
    return { valid: true, centavos: Number(cents), error: '' };
  } catch {
    return { valid: false, centavos: null, error: 'Enter a valid cash amount.' };
  }
}

export function calculateCashPayment(cashReceivedCentavos, totalCentavos) {
  if (!Number.isSafeInteger(cashReceivedCentavos) || cashReceivedCentavos < 0) {
    return { valid: false, sufficient: false, changeCentavos: null, amountDueCentavos: null, error: 'Enter a valid cash amount.' };
  }
  if (!Number.isSafeInteger(totalCentavos) || totalCentavos <= 0) {
    return { valid: false, sufficient: false, changeCentavos: null, amountDueCentavos: null, error: 'The order total could not be verified.' };
  }
  if (cashReceivedCentavos < totalCentavos) {
    return { valid: false, sufficient: false, changeCentavos: null, amountDueCentavos: totalCentavos - cashReceivedCentavos, error: 'Cash received is not enough to cover this order.' };
  }
  return { valid: true, sufficient: true, changeCentavos: cashReceivedCentavos - totalCentavos, amountDueCentavos: 0, error: '' };
}

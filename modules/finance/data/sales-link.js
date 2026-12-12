// Sales income comes from the Sales module (browser key pan-de-gaianna.sales.v1). Finance only reads it.
// Every sale is paid in cash, so each paid Sales payment (walk-in sale, pre-order deposit or balance)
// is cash that came into Cash on hand. Finance shows one collection per business day (Asia/Manila).
export const salesKey = 'pan-de-gaianna.sales.v1';

const manilaDate = iso => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(iso));

function salesPayments() {
  try {
    const data = JSON.parse(globalThis.localStorage?.getItem(salesKey));
    return Array.isArray(data?.payments) ? data.payments : [];
  } catch { return []; }
}

// [{reference: 'SALES-2026-12-05', date, amount (pesos), receipts}], oldest first.
export function dailySales() {
  const days = new Map();
  for (const payment of salesPayments()) {
    const centavos = Number(payment.amountAppliedCentavos);
    if (payment.status !== 'paid' || !Number.isSafeInteger(centavos) || centavos <= 0 || Number.isNaN(Date.parse(payment.paidAt))) continue;
    const date = manilaDate(payment.paidAt), day = days.get(date) || {reference: `SALES-${date}`, date, centavos: 0, receipts: 0};
    day.centavos += centavos; day.receipts += 1; days.set(date, day);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
    .map(({centavos, ...day}) => ({...day, amount: centavos / 100}));
}

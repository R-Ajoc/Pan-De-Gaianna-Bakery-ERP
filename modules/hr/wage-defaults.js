// Default daily rates for HR's employee form. The System Admin sets them (Admin → Human Resources →
// Daily Wage Rates); the server publishes a read-only copy under this key, in integer centavos.
// Choosing a position fills Daily Rate with its default. The rate is then saved on the employee,
// and payroll keeps using that saved rate. Opening an employee never changes it.
export const WAGE_RATES_KEY = 'pdg_hr_wage_rates_v1';

const key = position => String(position ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
export const formatRate = centavos => peso.format(centavos / 100);

// { available, list: [{ position, rateCentavos }] }. available is false when no server ever
// published rates (static server); then the form cannot know the defaults and does not require them.
export function readWageDefaults(storage = globalThis.localStorage) {
  let saved = null;
  try { saved = JSON.parse(storage?.getItem(WAGE_RATES_KEY) ?? 'null'); } catch { saved = null; }
  const list = Array.isArray(saved?.rates)
    ? saved.rates.filter(rate => rate && String(rate.position ?? '').trim() && Number.isSafeInteger(rate.rateCentavos) && rate.rateCentavos > 0)
    : [];
  return { available: Array.isArray(saved?.rates), list };
}

export const defaultFor = (defaults, position) => defaults.list.find(rate => key(rate.position) === key(position)) || null;

const missingMessage = position => `${position} has no default daily rate yet. Ask the System Admin to add it in Daily Wage Rates.`;

// When HR picks a position: the value to put in Daily Rate (pesos, two decimals), or an error.
export function rateForPosition(defaults, position) {
  if (!String(position ?? '').trim()) return { rate: null, error: '' };
  const rate = defaultFor(defaults, position);
  if (rate) return { rate: (rate.rateCentavos / 100).toFixed(2), position: rate.position, message: `Filled with the ${rate.position} default, ${formatRate(rate.rateCentavos)} a day. You can adjust it for this employee.` };
  return { rate: null, error: defaults.available ? missingMessage(String(position).trim()) : '' };
}

// Check on save. New employees, and employees whose position changed, need a position with a default.
// An existing employee keeping their position keeps their saved rate, default or not.
export function positionRateError(defaults, { position, previousPosition = null }) {
  if (!defaults.available || !String(position ?? '').trim()) return '';
  if (previousPosition != null && key(previousPosition) === key(position)) return '';
  return defaultFor(defaults, position) ? '' : missingMessage(String(position).trim());
}

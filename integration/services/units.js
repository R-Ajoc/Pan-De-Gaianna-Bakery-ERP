// Unit conversion between modules (Operations recipes use g/mL/pcs, Inventory stocks kg/L/dozen,
// Purchasing orders in sacks/liters/kg/dozen).

// ASSUMPTION, confirm with Inventory/Purchasing: one sack of flour or sugar = 25 kg.
export const KG_PER_SACK = 25;

const synonyms = {
  g: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  sack: 'sack', sacks: 'sack',
  ml: 'mL', milliliter: 'mL', milliliters: 'mL',
  l: 'L', liter: 'L', liters: 'L', litre: 'L', litres: 'L',
  pc: 'pcs', pcs: 'pcs', piece: 'pcs', pieces: 'pcs',
  dozen: 'dozen', dozens: 'dozen',
};
// Size of each unit in its family's base unit.
const families = {
  mass: { g: 0.001, kg: 1, sack: KG_PER_SACK },
  volume: { mL: 0.001, L: 1 },
  count: { pcs: 1, dozen: 12 },
};

export const normalizeUnit = unit => synonyms[String(unit || '').trim().toLowerCase()] || String(unit || '').trim();

// Converts quantity from one unit to another; null when the units are not convertible.
export function convert(quantity, from, to) {
  const a = normalizeUnit(from), b = normalizeUnit(to);
  if (a === b) return quantity;
  const family = Object.values(families).find(units => a in units && b in units);
  if (!family) return null;
  return Number(((quantity * family[a]) / family[b]).toFixed(6));
}

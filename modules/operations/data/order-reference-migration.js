// Production order references changed from PO-### to PRO-###. Browser data saved before
// the change still uses the old prefix in record keys, values and derived references
// (for example "BR-001|PO-003" and "USE-BR-001-PO-003"), so it is rewritten once on load.
// Every store that reads saved Operations data imports this module first.
export const orderReferenceStorageKeys = Object.freeze([
  'pan-de-gaianna.operations.planning.v2',
  'pan-de-gaianna.operations.orders.v2',
  'pan-de-gaianna.operations.receiver.v2',
  'pan-de-gaianna.operations.batch-processing.v2',
  'pan-de-gaianna.operations.handoffs.v2',
  'pan-de-gaianna.operations.results.v2',
]);

// Only an order reference directly after a JSON quote, a key separator "|" or a reference
// hyphen is rewritten; PRO-### and unrelated text such as "PO-01" requirement IDs are untouched.
const legacyOrderReference = /(["|-])PO-(\d{3,})/g;

export function migrateOrderReferenceText(text) {
  return text.replace(legacyOrderReference, '$1PRO-$2');
}

export function migrateOrderReferences(storage = globalThis.localStorage) {
  if (typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function') return 0;
  let changed = 0;
  for (const key of orderReferenceStorageKeys) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const next = migrateOrderReferenceText(raw);
      if (next !== raw) {
        storage.setItem(key, next);
        changed++;
      }
    } catch {
      // Unreadable or unwritable storage is reported by the owning store when it loads.
    }
  }
  return changed;
}

migrateOrderReferences();

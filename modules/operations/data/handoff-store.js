export const handoffStorageKey = 'pan-de-gaianna.operations.handoffs.v1';

export function readHandoffs() {
  const raw = globalThis.localStorage?.getItem(handoffStorageKey);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error('Saved submissions could not be read.');
  return records;
}

export function findHandoff(kind, source, payload) {
  return readHandoffs().find(item => item.kind === kind && item.source === source && JSON.stringify(item.payload) === JSON.stringify(payload));
}

// A local outbox demonstrates submission; it never records departmental receipt or changes stock.
export function submitHandoff(kind, source, destination, payload) {
  if (!kind || !source || !destination || !payload) throw new Error('A prepared record is required.');
  const existing = findHandoff(kind, source, payload);
  if (existing) return existing;
  const records = readHandoffs();
  const record = {reference: `SUB-${String(records.length + 1).padStart(3, '0')}`, kind, source, destination,
    payload: structuredClone(payload), submittedAt: new Date().toISOString(), status: 'Submitted (mock)'};
  if (!globalThis.localStorage) throw new Error('Browser storage is unavailable. Submission was not saved.');
  globalThis.localStorage.setItem(handoffStorageKey, JSON.stringify([...records, record]));
  return record;
}

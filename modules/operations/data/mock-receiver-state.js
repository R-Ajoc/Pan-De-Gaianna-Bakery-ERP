import './order-reference-migration.js';
export const receiverStorageKey = 'pan-de-gaianna.operations.receiver.v2';

export function readReceiverState() {
  const raw = globalThis.localStorage?.getItem(receiverStorageKey);
  if (!raw) return {version: 1, approvals: {}, releases: [], issues: {}, decisions: {}, responses: {}, replenishments: {}};
  const state = JSON.parse(raw);
  if (state.version !== 1 || !Array.isArray(state.releases) || !state.responses) throw new Error('Mock receiver data could not be read.');
  // Older demo sessions may contain repeated releases; keep batch references unique.
  state.releases = [...new Map(state.releases.map(order=>[order.reference,order])).values()];
  return state;
}

export function writeReceiverState(state) {
  if (!globalThis.localStorage) throw new Error('Browser storage is unavailable. Receiver action was not saved.');
  globalThis.localStorage.setItem(receiverStorageKey, JSON.stringify(state));
}

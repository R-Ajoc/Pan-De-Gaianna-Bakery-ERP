// The ID crosswalk from the backend (GET /api/db/id-map.json), fetched once per page.
// Fetched synchronously (like the storage bridge) so module code can translate IDs while it renders.
// Returns null when there is no backend (static server, Node tests): callers then skip integration.
let cached;

// Integration runs only in a browser page served by the backend.
export const integrationAvailable = () => Boolean(globalThis.document && globalThis.window?.__pdgStorageBridge?.connected);

export function getIdMap() {
  if (cached !== undefined) return cached;
  cached = null;
  if (!integrationAvailable()) return cached;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/db/id-map.json', false);
    xhr.send();
    if (xhr.status === 200) cached = JSON.parse(xhr.responseText);
  } catch (error) {
    console.warn('[integration] ID map unavailable; cross-module updates are skipped.', error);
  }
  return cached;
}

export const loadIdMap = () => Promise.resolve(getIdMap());

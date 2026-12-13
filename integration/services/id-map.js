// Loads the ID crosswalk from the backend (GET /api/db/id-map.js) once per page.
// Resolves to null when there is no backend (static server, Node tests), so callers can skip integration.
let pending;

export function loadIdMap() {
  if (!globalThis.document) return Promise.resolve(null);
  pending ||= import('/api/db/id-map.js').then(module => module.default).catch(error => {
    console.warn('[integration] ID map unavailable; cross-module updates are skipped.', error);
    return null;
  });
  return pending;
}

// Integration runs only in a browser page served by the backend.
export const integrationAvailable = () => Boolean(globalThis.document && globalThis.window?.__pdgStorageBridge?.connected);

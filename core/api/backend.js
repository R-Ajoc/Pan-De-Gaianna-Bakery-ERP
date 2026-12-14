// Small helpers for calling the backend from module code that must stay synchronous
// (sign-in, session checks, Admin saves). Every helper returns null when there is no backend,
// so callers can fall back to their browser-only behaviour (static server, Node tests).

export const backendConnected = () => Boolean(globalThis.window?.__pdgStorageBridge?.connected);

export function requestJsonSync(method, url, body) {
  if (!backendConnected()) return null;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, false);
    if (body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(body === undefined ? null : JSON.stringify(body));
    const data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
    return xhr.status >= 200 && xhr.status < 300 ? data : { ok: false, message: data.message || `Request failed (${xhr.status}).` };
  } catch (error) {
    return { ok: false, message: 'The server could not be reached.' };
  }
}

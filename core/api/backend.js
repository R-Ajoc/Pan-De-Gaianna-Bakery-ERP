// Small helpers for calling the backend from module code that must stay synchronous
// (sign-in, session checks, Admin saves). Every helper returns null when there is no backend,
// so callers can fall back to their browser-only behaviour (static server, Node tests).

export const backendConnected = () => Boolean(globalThis.window?.__pdgStorageBridge?.connected);

export function requestJsonSync(method, url, body, headers = {}) {
  if (!backendConnected()) return null;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, false);
    if (body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.send(body === undefined ? null : JSON.stringify(body));
    const data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
    return xhr.status >= 200 && xhr.status < 300 ? data : { ok: false, message: data.message || `Request failed (${xhr.status}).` };
  } catch (error) {
    return { ok: false, message: 'The server could not be reached.' };
  }
}

// Asynchronous version, for pages that show a loading state. Resolves to null without a backend,
// otherwise to the JSON body, or { ok: false, message } for an error status or no connection.
export async function requestJson(method, url, body, headers = {}) {
  if (!backendConnected()) return null;
  try {
    const init = { method, headers: { ...headers } };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    const response = await fetch(url, init);
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    return response.ok ? data : { ok: false, message: data.message || `Request failed (${response.status}).` };
  } catch {
    return { ok: false, message: 'The server could not be reached.' };
  }
}

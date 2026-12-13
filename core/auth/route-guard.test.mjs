import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate } from './auth.js';
import { requireRoleAccess } from './route-guard.js';
import { startSession } from './session.js';

class MemoryStorage {
  #data = new Map();
  getItem(key) { return this.#data.get(key) ?? null; }
  setItem(key, value) { this.#data.set(key, String(value)); }
  removeItem(key) { this.#data.delete(key); }
}

function signedInStorage(username) {
  const result = authenticate(username, 'Admin12345');
  assert.equal(result.ok, true);
  const storage = new MemoryStorage();
  startSession(result.user, storage);
  return storage;
}

function withBrowserGlobals(storage, run) {
  const sessionDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const locationDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'location');
  let redirectedTo = '';
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { replace(url) { redirectedTo = String(url); } } });
  try { return run(() => redirectedTo); }
  finally {
    if (sessionDescriptor) Object.defineProperty(globalThis, 'sessionStorage', sessionDescriptor);
    else delete globalThis.sessionStorage;
    if (locationDescriptor) Object.defineProperty(globalThis, 'location', locationDescriptor);
    else delete globalThis.location;
  }
}

test('System Admin can enter a module guarded for another role', () => {
  const storage = signedInStorage('carlo.d@gmail.com');
  withBrowserGlobals(storage, getRedirect => {
    assert.equal(requireRoleAccess(['ROL-06'])?.roleId, 'ROL-01');
    assert.equal(getRedirect(), '');
  });
});

test('non-admin users still require an explicitly allowed role', () => {
  const storage = signedInStorage('paolo.r@gmail.com');
  withBrowserGlobals(storage, getRedirect => {
    assert.equal(requireRoleAccess(['ROL-05']), null);
    assert.match(getRedirect(), /modules\/sales\/dashboard\/dashboard\.html$/);
  });
});

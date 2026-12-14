import { credentials } from '../../data/Credentials.js';
import { requestJsonSync } from '../api/backend.js';

export const SESSION_KEY = 'pan-de-gaianna.auth.session.v1';
const PUBLIC_FIELDS = ['employeeId', 'fullName', 'username', 'roleId', 'role', 'status'];

function browserStorage() {
  try { return globalThis.sessionStorage || null; }
  catch { return null; }
}

function publicUser(user) {
  return Object.freeze(Object.fromEntries(PUBLIC_FIELDS.map(field => [field, user[field]])));
}

function isValidShape(user) {
  return user && typeof user === 'object' && !Array.isArray(user)
    && PUBLIC_FIELDS.every(field => typeof user[field] === 'string' && user[field]);
}

const checked = new Map(); // one server check per account per page load

function currentCredential(user) {
  // With the backend running, the account must still exist and be active in the database.
  const key = `${user.username}|${user.employeeId}|${user.roleId}`;
  if (!checked.has(key)) checked.set(key, requestJsonSync('POST', '/api/auth/session', { username: user.username, employeeId: user.employeeId, roleId: user.roleId }));
  const remote = checked.get(key);
  if (remote) return remote.ok ? remote.user : undefined;
  return credentials.find(account => account.employeeId === user.employeeId
    && account.username.toLowerCase() === user.username.toLowerCase()
    && account.roleId === user.roleId
    && account.status === 'active');
}

export function startSession(user, storage = browserStorage()) {
  if (!storage || !isValidShape(user) || !currentCredential(user)) return null;
  const safeUser = publicUser(user);
  try { storage.setItem(SESSION_KEY, JSON.stringify(safeUser)); }
  catch { return null; }
  return safeUser;
}

export function getCurrentUser(storage = browserStorage()) {
  if (!storage) return null;
  let parsed;
  try {
    const saved = storage.getItem(SESSION_KEY);
    if (!saved) return null;
    parsed = JSON.parse(saved);
  } catch {
    clearSession(storage);
    return null;
  }
  const account = isValidShape(parsed) ? currentCredential(parsed) : null;
  if (!account) {
    clearSession(storage);
    return null;
  }
  return publicUser(account);
}

export function clearSession(storage = browserStorage()) {
  try { storage?.removeItem(SESSION_KEY); }
  catch { /* Storage can be disabled; the caller can still return to login. */ }
}

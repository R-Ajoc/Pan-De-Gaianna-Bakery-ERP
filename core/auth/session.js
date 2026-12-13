import { credentials } from '../../data/Credentials.js';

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

function currentCredential(user) {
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

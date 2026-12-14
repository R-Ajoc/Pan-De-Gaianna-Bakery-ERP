// Sign-in against the users table (passwords stored as scrypt hashes).
import express from 'express';
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { db, recordAudit } from '../db.js';

export const authRouter = express.Router();
authRouter.use(express.json({ limit: '10kb' }));
authRouter.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const INVALID = { ok: false, code: 'INVALID_CREDENTIALS', message: 'The username or password you entered is incorrect.' };
const INACTIVE = { ok: false, code: 'ACCOUNT_INACTIVE', message: 'This account is inactive. Contact the system administrator for assistance.' };

const findAccount = db.prepare(`SELECT u.username, u.employee_id AS employeeId, u.role_id AS roleId, u.status, u.password_hash AS hash,
    COALESCE(u.display_name, e.full_name) AS fullName, r.name AS role
  FROM users u JOIN employees e ON e.id = u.employee_id JOIN roles r ON r.id = u.role_id
  WHERE lower(u.username) = lower(?)`);
const touchLogin = db.prepare("UPDATE users SET last_login = datetime('now', 'localtime') WHERE username = ?");

export function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored).split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = scryptSync(String(password), salt, expected.length);
  return timingSafeEqual(expected, actual);
}

const publicUser = account => ({ employeeId: account.employeeId, fullName: account.fullName, username: account.username,
  roleId: account.roleId, role: account.role, status: account.status });

// POST /api/auth/login {username, password} → {ok, user} or {ok:false, code, message}
authRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const account = typeof username === 'string' ? findAccount.get(username.trim()) : null;
  if (!account || typeof password !== 'string' || !verifyPassword(password, account.hash)) {
    recordAudit({ user: account?.fullName || String(username || '').trim() || 'Unknown', role: account?.role, action: 'Sign-in attempt', module: 'Administration',
      recordId: account?.employeeId, result: 'Failed', description: `Sign-in was rejected for ${String(username || '').trim() || 'a blank username'}: incorrect username or password.` });
    return res.json(INVALID);
  }
  if (account.status !== 'active') {
    recordAudit({ user: account.fullName, role: account.role, action: 'Sign-in attempt', module: 'Administration', recordId: account.employeeId,
      result: 'Failed', description: 'Sign-in was rejected because the account is inactive.' });
    return res.json(INACTIVE);
  }
  touchLogin.run(account.username);
  recordAudit({ user: account.fullName, role: account.role, action: 'Signed in', module: 'Administration', recordId: account.employeeId, description: `${account.fullName} signed in.` });
  res.json({ ok: true, user: publicUser(account) });
});

// POST /api/auth/session {username, employeeId, roleId} → {ok, user} while that account is still active and unchanged.
authRouter.post('/session', (req, res) => {
  const { username, employeeId, roleId } = req.body || {};
  const account = typeof username === 'string' ? findAccount.get(username) : null;
  if (!account || account.employeeId !== employeeId || account.roleId !== roleId || account.status !== 'active') return res.json({ ok: false });
  res.json({ ok: true, user: publicUser(account) });
});

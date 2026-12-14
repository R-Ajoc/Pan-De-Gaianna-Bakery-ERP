// Server-side role checks for data only some roles may change (e.g. Daily Wage Rates: System Admin).
//
// The pages send the signed-in session they already re-check with POST /api/auth/session:
// { username, employeeId, roleId } in the JSON body as `session`, or in the X-PDG-Session header
// (JSON) for GET requests. The account must still exist, be active and have an allowed role.
// Prototype note: sessions are not signed tokens, so this checks the session the page reports.
import { db } from './db.js';

const findAccount = db.prepare(`SELECT u.username, u.employee_id AS employeeId, u.role_id AS roleId, u.status,
    COALESCE(u.display_name, e.full_name) AS fullName, r.name AS role
  FROM users u JOIN employees e ON e.id = u.employee_id JOIN roles r ON r.id = u.role_id
  WHERE lower(u.username) = lower(?)`);

export function sessionFrom(req) {
  let session = req.body && typeof req.body === 'object' ? req.body.session : null;
  const header = req.get('x-pdg-session');
  if (!session && header) {
    try { session = JSON.parse(header); } catch { session = null; }
  }
  return session && typeof session === 'object' && !Array.isArray(session) ? session : null;
}

// The active account behind a session, or null.
export function accountForSession(session) {
  if (!session || typeof session.username !== 'string' || typeof session.employeeId !== 'string' || typeof session.roleId !== 'string') return null;
  const account = findAccount.get(session.username.trim());
  if (!account || account.status !== 'active' || account.employeeId !== session.employeeId || account.roleId !== session.roleId) return null;
  return account;
}

// Express middleware: 401 without a valid signed-in session, 403 for any other role.
export function requireRole(roleIds, what = 'this') {
  return (req, res, next) => {
    const account = accountForSession(sessionFrom(req));
    if (!account) return res.status(401).json({ ok: false, message: 'Sign in again to continue.' });
    if (!roleIds.includes(account.roleId)) return res.status(403).json({ ok: false, message: `Only the System Admin can manage ${what}.` });
    req.account = account;
    next();
  };
}

export const SYSTEM_ADMIN = 'ROL-01';
export const requireSystemAdmin = what => requireRole([SYSTEM_ADMIN], what);

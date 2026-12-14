import { credentials } from '../../data/Credentials.js';
import { requestJsonSync } from '../api/backend.js';

const INVALID_MESSAGE = 'The username or password you entered is incorrect.';

export function authenticate(username, password) {
  // With the backend running, accounts and hashed passwords come from the database (users table,
  // managed in Admin → User Accounts). Without it, the demo credentials file is used.
  const remote = requestJsonSync('POST', '/api/auth/login', { username: String(username ?? ''), password: String(password ?? '') });
  if (remote) {
    if (remote.ok) return { ok: true, user: Object.freeze({ ...remote.user }) };
    if (remote.code) return { ok: false, code: remote.code, message: remote.message };
    return { ok: false, code: 'SERVER_UNAVAILABLE', message: remote.message || 'Sign-in is temporarily unavailable.' };
  }
  const normalizedUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const suppliedPassword = typeof password === 'string' ? password : '';
  const account = credentials.find(item => item.username.toLowerCase() === normalizedUsername);

  if (!account || account.password !== suppliedPassword) {
    return { ok: false, code: 'INVALID_CREDENTIALS', message: INVALID_MESSAGE };
  }
  if (account.status !== 'active') {
    return { ok: false, code: 'ACCOUNT_INACTIVE', message: 'This account is inactive. Contact the system administrator for assistance.' };
  }

  const { password: _password, ...user } = account;
  return { ok: true, user: Object.freeze({ ...user }) };
}

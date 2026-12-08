import { credentials } from '../../data/Credentials.js';

const INVALID_MESSAGE = 'The username or password you entered is incorrect.';

export function authenticate(username, password) {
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

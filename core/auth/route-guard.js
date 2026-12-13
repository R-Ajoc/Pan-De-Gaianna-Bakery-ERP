import { getCurrentUser } from './session.js';
import { getLoginUrl, getRoleHomeUrl } from '../navigation/routes.js';

function redirect(url) {
  if (globalThis.document?.documentElement) globalThis.document.documentElement.style.visibility = 'hidden';
  globalThis.location?.replace?.(url);
}

export function requireRoleAccess(allowedRoleIds) {
  const user = getCurrentUser();
  if (!user) {
    redirect(getLoginUrl('authentication-required'));
    return null;
  }
  const isSystemAdmin = user.roleId === 'ROL-01';
  if (!isSystemAdmin && (!Array.isArray(allowedRoleIds) || !allowedRoleIds.includes(user.roleId))) {
    redirect(getRoleHomeUrl(user.roleId) || getLoginUrl('access-denied'));
    return null;
  }
  return user;
}

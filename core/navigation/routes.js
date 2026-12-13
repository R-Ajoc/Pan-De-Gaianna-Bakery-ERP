export const ROLE_HOME_PATHS = Object.freeze({
  'ROL-01': 'modules/admin/dashboard/dashboard.html',
  'ROL-02': 'modules/manager/dashboard/dashboard.html',
  'ROL-03': 'modules/hr/dashboard/dashboard.html',
  'ROL-04': 'modules/finance/dashboard/dashboard.html',
  'ROL-05': 'modules/operations/dashboard/dashboard.html',
  'ROL-06': 'modules/sales/dashboard/dashboard.html',
});

export function getRoleHomePath(roleId) {
  return ROLE_HOME_PATHS[roleId] || null;
}

export function getRoleHomeUrl(roleId) {
  const path = getRoleHomePath(roleId);
  return path ? new URL(`../../${path}`, import.meta.url).href : null;
}

export function getLoginUrl(reason = '') {
  const url = new URL('../../index.html', import.meta.url);
  if (reason) url.searchParams.set('reason', reason);
  return url.href;
}

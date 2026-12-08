import { icon } from './icons.js';
import { getCurrentUser } from '../../../core/auth/session.js';

function administrator() {
  const user = getCurrentUser() || { fullName: 'Administrator', role: 'System Admin' };
  const initials = user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return { ...user, initials };
}

export function renderHeader(pageTitle) {
  const currentAdministrator = administrator();
  document.querySelector('#admin-header').innerHTML = `
    <div class="breadcrumb"><span>Administration</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="profile"><span class="avatar" aria-hidden="true">${currentAdministrator.initials}</span><span><strong>${currentAdministrator.fullName}</strong><small>${currentAdministrator.role}</small></span></div>`;
}

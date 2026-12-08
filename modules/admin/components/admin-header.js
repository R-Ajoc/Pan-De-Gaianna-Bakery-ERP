import { icon } from './icons.js';

// Presentation context only. Replace at this layout boundary when central auth exists.
export const currentAdministrator = Object.freeze({ fullName: 'Carlo Dizon', initials: 'CD', role: ' System Admin' });

export function renderHeader(pageTitle) {
  document.querySelector('#admin-header').innerHTML = `
    <div class="breadcrumb"><span>Administration</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="profile"><span class="avatar" aria-hidden="true">${currentAdministrator.initials}</span><span><strong>${currentAdministrator.fullName}</strong><small>${currentAdministrator.role}</small></span></div>`;
}

import { icon } from './icons.js';

// Presentation context only. Replace at this layout boundary when central auth exists.
export const sampleAdministrator = Object.freeze({ fullName: 'Mia Santos', initials: 'MS', role: 'Administrator' });

export function renderHeader(pageTitle) {
  document.querySelector('#admin-header').innerHTML = `
    <div class="breadcrumb"><span>Administration</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="profile"><span class="avatar" aria-hidden="true">${sampleAdministrator.initials}</span><span><strong>${sampleAdministrator.fullName}</strong><small>${sampleAdministrator.role}</small></span></div>`;
}

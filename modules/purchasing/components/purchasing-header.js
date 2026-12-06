import { icon } from './purchasing-icons.js';

export const sampleManager = Object.freeze({ fullName: 'Manager', initials: 'MH', role: 'Pan de Gianna Bakery' });

export function renderHeader(pageTitle) {
  document.querySelector('#purchasing-header').innerHTML = `
    <div class="breadcrumb"><span>Purchasing</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-right"><time id="current-date"></time><div class="profile"><span class="avatar" aria-hidden="true">${sampleManager.initials}</span><span><strong>${sampleManager.fullName}</strong><small>${sampleManager.role}</small></span></div></div>`;
  document.querySelector('#current-date').textContent = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

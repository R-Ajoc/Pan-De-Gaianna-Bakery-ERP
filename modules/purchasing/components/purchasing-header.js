import { icon } from './purchasing-icons.js';
import { demoManager } from '../data/procurement-store.js';

export function renderHeader(pageTitle) {
  document.querySelector('#purchasing-header').innerHTML = `
    <div class="breadcrumb"><span>Purchasing</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-right"><time id="current-date"></time><div class="profile"><span class="avatar" aria-hidden="true">${demoManager.initials}</span><span><strong>${demoManager.fullName}</strong><small>${demoManager.branchName}</small></span></div></div>`;
  document.querySelector('#current-date').textContent = new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

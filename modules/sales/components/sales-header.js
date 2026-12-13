import { icon } from './icons.js';
import { currentCashier } from '../data/sales-seed.js';

export function renderHeader(pageTitle) {
  const cashier = currentCashier();
  document.querySelector('#sales-header').innerHTML = `<div class="breadcrumb"><span>Sales</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div><div class="profile"><span class="avatar" aria-hidden="true">${cashier.initials}</span><span><strong>${cashier.fullName}</strong><small>${cashier.role}</small></span></div>`;
}

import { icon } from './icons.js';
import { demoCashier } from '../data/sales-seed.js';

export function renderHeader(pageTitle) {
  document.querySelector('#sales-header').innerHTML = `<div class="breadcrumb"><span>Sales</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div><div class="profile"><span class="avatar" aria-hidden="true">${demoCashier.initials}</span><span><strong>${demoCashier.fullName}</strong><small>${demoCashier.role}</small></span></div>`;
}

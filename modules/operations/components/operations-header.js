import { assignedBranch, sampleBaker } from '../data/operations-context.js';
import { icon } from './icons.js';

export { sampleBaker };

export function renderHeader(pageTitle) {
  document.querySelector('#operations-header').innerHTML = `
    <div class="breadcrumb"><span>Operations</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-right"><span class="assigned-branch">${assignedBranch.name}</span>
      <div class="profile"><span class="avatar" aria-hidden="true">${sampleBaker.initials}</span><span><strong>${sampleBaker.fullName}</strong><small>${sampleBaker.role}</small></span></div>
    </div>`;
}

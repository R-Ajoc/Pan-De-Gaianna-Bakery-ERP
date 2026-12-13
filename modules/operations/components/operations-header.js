import { assignedBranch, currentBaker } from '../data/operations-context.js';
import { icon } from './icons.js';

export { currentBaker };

export function renderHeader(pageTitle) {
  const baker = currentBaker();
  document.querySelector('#operations-header').innerHTML = `
    <div class="breadcrumb"><span>Operations</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-right"><span class="assigned-branch">${assignedBranch.name}</span>
      <div class="profile"><span class="avatar" aria-hidden="true">${baker.initials}</span><span><strong>${baker.fullName}</strong><small>${baker.role}</small></span></div>
    </div>`;
}

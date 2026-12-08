import { assignedBranch } from '../data/operations-context.js';
import { icon } from './icons.js';

// Presentation context only. Replace this at the layout boundary with the future
// Administration user context; this object grants no permissions.
export const sampleBaker = Object.freeze({ firstName: 'Alex', fullName: 'Alex Reyes', initials: 'AR', role: 'Baker' });

export function renderHeader(pageTitle) {
  document.querySelector('#operations-header').innerHTML = `
    <div class="breadcrumb"><span>Operations</span>${icon('chevron')}<span class="breadcrumb-current">${pageTitle}</span></div>
    <div class="header-right"><span class="assigned-branch">${assignedBranch.name}</span>
      <div class="profile"><span class="avatar" aria-hidden="true">${sampleBaker.initials}</span><span><strong>${sampleBaker.fullName}</strong><small>${sampleBaker.role}</small></span></div>
    </div>`;
}

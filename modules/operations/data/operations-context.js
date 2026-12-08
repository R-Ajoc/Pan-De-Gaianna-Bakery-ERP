import { getCurrentUser } from '../../../core/auth/session.js';

// Replace with the assigned branch from the shared authenticated user context.
// Existing single-branch fixtures belong to this demonstration branch.
export const assignedBranch = Object.freeze({id:'BR-001', name:'Branch 01'});

// Presentation context only. Replace with the future Administration user context;
// this object grants no permissions. Its name is stamped on the records this user creates.
const sampleBaker = Object.freeze({ firstName: 'Alex', fullName: 'Alex Reyes', initials: 'AR', role: 'Baker' });

export function currentBaker() {
  const user = getCurrentUser();
  if (!user) return sampleBaker;
  const names = user.fullName.split(/\s+/).filter(Boolean);
  return Object.freeze({ ...user, firstName: names[0] || user.fullName, initials: names.slice(0, 2).map(name => name[0]).join('').toUpperCase() });
}

export const currentActor = () => currentBaker().fullName;

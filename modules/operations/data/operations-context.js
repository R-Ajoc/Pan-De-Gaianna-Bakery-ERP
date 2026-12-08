// Replace with the assigned branch from the shared authenticated user context.
// Existing single-branch fixtures belong to this demonstration branch.
export const assignedBranch = Object.freeze({id:'BR-001', name:'Branch 01'});

// Presentation context only. Replace with the future Administration user context;
// this object grants no permissions. Its name is stamped on the records this user creates.
export const sampleBaker = Object.freeze({ firstName: 'Alex', fullName: 'Alex Reyes', initials: 'AR', role: 'Baker' });
export const currentActor = () => sampleBaker.fullName;

// Shared, browser-local planning snapshot used by every Operations page.
import { getPlanningSnapshot } from './planning-store.js';
export const sampleProductionPlans = getPlanningSnapshot().plans;

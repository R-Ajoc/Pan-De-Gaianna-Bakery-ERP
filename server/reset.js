// Wipes all saved module data and starts a new epoch. Open pages clear their browser copy on next
// load, so every module re-creates its own seed data. Safe to run while the server is running.
import { kv, newEpoch, dbPath } from './db.js';

kv.clear();
const epoch = newEpoch();
console.log(`Database reset (${dbPath}). New epoch ${epoch}. Reload the browser to start from seed data.`);

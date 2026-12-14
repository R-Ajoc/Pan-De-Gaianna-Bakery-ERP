// Wipes all saved module data, rebuilds master data from the modules' seed files and starts a new
// epoch. Open pages clear their browser copy on next load, so every module re-creates its own seed
// data. Safe to run while the server is running.
import { db, kv, newEpoch, dbPath, reseedMaster } from './db.js';

kv.clear();
db.exec('DELETE FROM audit_log');
const counts = await reseedMaster();
const epoch = newEpoch();
console.log(`Database reset (${dbPath}).`);
console.log('Master data:', counts);
console.log(`New epoch ${epoch}. Reload the browser to start from seed data.`);

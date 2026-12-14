// Wipes all saved module data, rebuilds master data from the modules' seed files and starts a new
// epoch. Open pages clear their browser copy on next load, so every module re-creates its own seed
// data. Safe to run while the server is running.
import { db, kv, newEpoch, dbPath, reseedMaster } from './db.js';
import { publishWageRates } from './wage-rates.js';

kv.clear();
db.exec('DELETE FROM audit_log');
db.exec('DELETE FROM wage_rate_changes; DELETE FROM wage_rates;'); // Daily Wage Rates are set by the System Admin, not seeded
publishWageRates();
const counts = await reseedMaster();
const epoch = newEpoch();
console.log(`Database reset (${dbPath}).`);
console.log('Master data:', counts);
console.log(`New epoch ${epoch}. Reload the browser to start from seed data.`);

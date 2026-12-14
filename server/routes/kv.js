// Key-value API used by core/api/storage-bridge.js to keep every module's saved data in SQLite.
import express from 'express';
import { kv, getEpoch, hrEmployeesKey, syncHrEmployees } from '../db.js';
import { wageRatesKey } from '../wage-rates.js';

// Keys only the server writes (published copies of data a module may not change itself).
const readOnlyKeys = new Set([wageRatesKey]);
const readOnly = (req, res, next) => readOnlyKeys.has(req.params.key)
  ? res.status(403).json({ error: 'This data is managed by the System Admin (Admin → Human Resources → Daily Wage Rates).' })
  : next();

export const kvRouter = express.Router();
const textBody = express.text({ type: () => true, limit: '50mb' });

// Everything the browser needs to hydrate localStorage on page load.
kvRouter.get('/', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ epoch: getEpoch(), items: kv.all() });
});

// Rows and size per module, for showing what is in the database.
kvRouter.get('/summary', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ epoch: getEpoch(), modules: kv.summary() });
});

kvRouter.put('/:key', readOnly, textBody, (req, res) => {
  if (typeof req.body !== 'string') return res.status(400).json({ error: 'Value must be text.' });
  kv.set(req.params.key, req.body);
  if (req.params.key === hrEmployeesKey) syncHrEmployees(req.body); // HR → employees table
  res.status(204).end();
});

kvRouter.delete('/:key', readOnly, (req, res) => {
  kv.delete(req.params.key);
  res.status(204).end();
});

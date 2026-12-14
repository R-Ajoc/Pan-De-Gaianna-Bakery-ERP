// Pan de Gaianna ERP server: serves the existing frontend and stores all module data in SQLite.
import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { kvRouter } from './routes/kv.js';
import { masterRouter } from './routes/master.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin.js';
import { dbPath, ensureMasterData, recordAudit } from './db.js';
import { ensureWageRatesPublished } from './wage-rates.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 8123;
const app = express();

app.disable('x-powered-by');
app.use('/api/kv', kvRouter);
app.use('/api/db', masterRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
// POST /api/audit {user, role, action, module, recordId, result, description}: business events reported by the modules.
app.post('/api/audit', express.json({ limit: '10kb' }), (req, res) => { recordAudit(req.body || {}); res.status(204).end(); });
app.get('/api/health', (_req, res) => res.json({ ok: true }));
// Pages without an icon make the browser ask for /favicon.ico; answer quietly instead of a 404.
app.get('/favicon.ico', (_req, res) => res.status(204).end());
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Never serve backend code, the database file or dependencies as static files.
app.use(['/server', '/node_modules', '/.git', '/.claude', '/package.json', '/package-lock.json'], (_req, res) => res.status(404).end());
app.use(express.static(root, { dotfiles: 'ignore', setHeaders: res => res.setHeader('Cache-Control', 'no-cache') }));

const seeded = await ensureMasterData();
if (seeded) console.log('Master data seeded:', seeded);
ensureWageRatesPublished(); // HR's employee form reads the default daily rates from this copy

app.listen(port, '127.0.0.1', () => {
  console.log(`Pan de Gaianna ERP running at http://localhost:${port}/`);
  console.log(`Database: ${dbPath}`);
  console.log(`Database viewer: http://localhost:${port}/integration/database.html`);
});

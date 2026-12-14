// Starts the real API routers on a throwaway SQLite database (never server/data/erp.db).
// Each test file runs in its own process, so each gets its own database.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function startTestServer() {
  const dir = mkdtempSync(join(tmpdir(), 'pdg-erp-test-'));
  process.env.ERP_DB_PATH = join(dir, 'erp.db');
  const { default: express } = await import('express');
  const dbModule = await import('../db.js');
  await dbModule.ensureMasterData();
  const { ensureWageRatesPublished } = await import('../wage-rates.js');
  ensureWageRatesPublished();
  const { kvRouter } = await import('../routes/kv.js');
  const { authRouter } = await import('../routes/auth.js');
  const { adminRouter } = await import('../routes/admin.js');

  const app = express();
  app.use('/api/kv', kvRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  // The session a signed-in page sends ({username, employeeId, roleId}), looked up from the seed accounts.
  const sessionFor = roleId => {
    const row = dbModule.db.prepare("SELECT username, employee_id AS employeeId, role_id AS roleId FROM users WHERE role_id = ? AND status = 'active' ORDER BY employee_id LIMIT 1").get(roleId);
    if (!row) throw new Error(`No active seed account with ${roleId}`);
    return { ...row };
  };

  async function api(method, path, { body, session, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(session ? { ...body, session } : body);
    } else if (session) {
      init.headers['X-PDG-Session'] = JSON.stringify(session);
    }
    const response = await fetch(base + path, init);
    const text = await response.text();
    return { status: response.status, data: text ? JSON.parse(text) : null };
  }

  async function putKv(key, value) {
    const response = await fetch(`${base}/api/kv/${encodeURIComponent(key)}`, { method: 'PUT', body: typeof value === 'string' ? value : JSON.stringify(value) });
    return response.status;
  }

  async function close() {
    await new Promise(resolve => server.close(resolve));
    dbModule.db.close();
    rmSync(dir, { recursive: true, force: true });
  }

  return { base, api, putKv, sessionFor, close, ...dbModule };
}

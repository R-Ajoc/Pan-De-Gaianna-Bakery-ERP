// Read-only API over the master data, the ID crosswalk and the database tables.
import express from 'express';
import { db } from '../db.js';
import { ingredientAliases } from '../seed/aliases.js';

export const masterRouter = express.Router();
const noStore = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
masterRouter.use(noStore);

// Tables the viewer may read, and the columns it may show (password hashes are never sent).
const viewable = {
  branches: '*',
  roles: '*',
  employees: '*',
  users: 'username, employee_id, role_id, status',
  products: '*',
  ingredients: '*',
  id_crosswalk: '*',
  kv_store: "key, module, LENGTH(value) AS bytes, updated_at",
};
const relations = [
  ['employees.role_id', 'roles.id'],
  ['employees.branch_id', 'branches.id'],
  ['users.employee_id', 'employees.id'],
  ['users.role_id', 'roles.id'],
  ['id_crosswalk.canonical_id', 'products.id | ingredients.id | branches.id | employees.id (by entity)'],
];
const entityTable = { product: 'products', ingredient: 'ingredients', branch: 'branches', employee: 'employees' };

// GET /api/db/tables: every table with its columns and row count.
masterRouter.get('/tables', (_req, res) => {
  const tables = Object.keys(viewable).map(name => ({
    name,
    rows: db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get().n,
    columns: db.prepare(`PRAGMA table_info(${name})`).all()
      .filter(c => !(name === 'users' && c.name === 'password_hash'))
      .map(c => ({ name: c.name, type: c.type, primaryKey: c.pk > 0 })),
  }));
  res.json({ tables, relations });
});

// GET /api/db/tables/:name?q=text: the rows of one table, optionally filtered by text.
masterRouter.get('/tables/:name', (req, res) => {
  const columns = viewable[req.params.name];
  if (!columns) return res.status(404).json({ error: 'Unknown table.' });
  const rows = db.prepare(`SELECT ${columns} FROM ${req.params.name}`).all();
  const q = String(req.query.q || '').trim().toLowerCase();
  res.json({ rows: q ? rows.filter(row => Object.values(row).some(v => String(v ?? '').toLowerCase().includes(q))) : rows });
});

// GET /api/db/resolve?id=PRDCT-008[&entity=product][&module=operations]
// Finds the canonical record behind any module's ID and lists that record's ID in every module.
masterRouter.get('/resolve', (req, res) => {
  const id = String(req.query.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Give an id.' });
  const filters = ['(local_id = ? COLLATE NOCASE OR canonical_id = ? COLLATE NOCASE)'];
  const args = [id, id];
  if (req.query.entity) { filters.push('entity = ?'); args.push(String(req.query.entity)); }
  if (req.query.module) { filters.push('module = ?'); args.push(String(req.query.module)); }
  const hits = db.prepare(`SELECT DISTINCT entity, canonical_id FROM id_crosswalk WHERE ${filters.join(' AND ')}`).all(...args);
  res.json({
    query: id,
    matches: hits.map(({ entity, canonical_id }) => ({
      entity,
      canonicalId: canonical_id,
      record: db.prepare(`SELECT * FROM ${entityTable[entity]} WHERE id = ?`).get(canonical_id) || null,
      ids: db.prepare('SELECT module, local_id AS id, match_type AS match, confirmed FROM id_crosswalk WHERE entity = ? AND canonical_id = ? ORDER BY module')
        .all(entity, canonical_id),
    })),
  });
});

// GET /api/db/id-map.json: the whole crosswalk in one response, so browser modules can translate
// IDs without a request per lookup (integration/services/id-map.js).
function buildIdMap() {
  const map = { product: {}, ingredient: {}, branch: {}, employee: {}, ingredientByName: {}, products: {}, ingredients: {} };
  for (const row of db.prepare('SELECT entity, module, local_id, canonical_id FROM id_crosswalk').all()) {
    (map[row.entity][row.module] ||= {})[row.local_id] = row.canonical_id;
    if (row.entity === 'ingredient' && row.module !== 'inventory') map.ingredientByName[row.local_id.split('|')[0].toLowerCase()] = row.canonical_id;
  }
  for (const p of db.prepare('SELECT id, name, selling_unit FROM products').all()) map.products[p.id] = { name: p.name, unit: p.selling_unit };
  for (const i of db.prepare('SELECT id, name, unit FROM ingredients').all()) {
    map.ingredients[i.id] = { name: i.name, unit: i.unit };
    map.ingredientByName[i.name.toLowerCase()] = i.id;
  }
  for (const [alias, canonical] of Object.entries(ingredientAliases)) {
    const id = map.ingredientByName[canonical.toLowerCase()];
    if (id) map.ingredientByName[alias.toLowerCase()] = id;
  }
  return map;
}
masterRouter.get('/id-map.json', (_req, res) => res.json(buildIdMap()));

// POST /api/db/products {operationsId, name, inventorySku?, category?, sellingUnit?}
// Registers a product created by an approved Operations recipe in the master list and links the
// module IDs to it. Idempotent. If Inventory links the recipe to a product it already had, the
// Operations ID moves to that product and the placeholder made at approval time is removed.
masterRouter.post('/products', express.json({ limit: '10kb' }), (req, res) => {
  const { operationsId, name, inventorySku, category, sellingUnit } = req.body || {};
  if (!/^PRDCT-\d+$/.test(String(operationsId)) || !String(name || '').trim()) return res.status(400).json({ ok: false, message: 'operationsId and name are required.' });
  const find = db.prepare("SELECT canonical_id AS id FROM id_crosswalk WHERE entity = 'product' AND module = ? AND local_id = ?");
  const link = db.prepare(`INSERT INTO id_crosswalk (entity, module, local_id, canonical_id, match_type, confirmed)
    VALUES ('product', ?, ?, ?, 'assigned', 1) ON CONFLICT(entity, module, local_id) DO UPDATE SET canonical_id = excluded.canonical_id`);
  const sku = inventorySku ? String(inventorySku).toUpperCase() : null;
  const fromOperations = find.get('operations', operationsId)?.id;
  const fromInventory = sku ? find.get('inventory', sku)?.id : null;
  db.exec('BEGIN');
  try {
    let canonicalId = fromInventory || fromOperations;
    if (!canonicalId) {
      const max = db.prepare("SELECT MAX(CAST(substr(id, 5) AS INTEGER)) AS n FROM products WHERE id LIKE 'PRD-%'").get().n || 0;
      canonicalId = `PRD-${String(max + 1).padStart(3, '0')}`;
      db.prepare("INSERT INTO products (id, name, category, selling_unit, price_centavos, source, active) VALUES (?, ?, ?, ?, NULL, 'baked', 1)")
        .run(canonicalId, name.trim(), category || null, sellingUnit || null);
    }
    link.run('operations', operationsId, canonicalId);
    if (sku) link.run('inventory', sku, canonicalId);
    if (fromOperations && fromOperations !== canonicalId
      && !db.prepare("SELECT 1 FROM id_crosswalk WHERE entity = 'product' AND canonical_id = ?").get(fromOperations)) {
      db.prepare('DELETE FROM products WHERE id = ?').run(fromOperations);
    }
    db.exec('COMMIT');
    res.json({ ok: true, canonicalId });
  } catch (error) {
    db.exec('ROLLBACK');
    res.status(500).json({ ok: false, message: error.message });
  }
});

// Builds the master-data tables and the ID crosswalk from the modules' own seed files, so the
// database always matches what the frontend modules ship with. Run on first start and on reset.
import { readFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as aliases from './aliases.js';

const load = (root, path) => import(pathToFileURL(join(root, path)).href);
const read = (root, path) => readFileSync(join(root, path), 'utf8');
const lower = text => String(text).trim().toLowerCase();
// Ignores punctuation, "&"/"and", and pack sizes such as 1.5L, 750ml, 1.4L tub.
const loose = text => lower(text).replace(/&/g, ' and ').replace(/\b\d+(\.\d+)?\s*(l|ml)\b/g, ' ').replace(/\btub\b/g, ' ')
  .replace(/[^a-z0-9]+/g, '');

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 32).toString('hex')}`;
}

// ---------- read module seed data ----------
async function readSources(root) {
  const { salesProducts, retiredSalesProducts } = await load(root, 'modules/sales/data/sales-seed.js');
  const { productCatalog } = await load(root, 'modules/operations/data/product-catalog.js');
  const { recipeTemplates } = await load(root, 'modules/operations/data/recipe-seeds.js');
  const admin = await load(root, 'modules/admin/data/admin-repository.js');
  const { credentials } = await load(root, 'data/Credentials.js');

  // Inventory keeps its product seed inside ProductsDB.html: run just the add(...) calls.
  const productsHtml = read(root, 'modules/inventory/ProductsDB/ProductsDB.html').split(/\r?\n/);
  const start = productsHtml.findIndex(line => /const add = \(sku/.test(line));
  const end = productsHtml.findIndex((line, index) => index > start && /frozen\.forEach/.test(line));
  const inventoryProducts = [];
  new Function('add', productsHtml.slice(start + 2, end + 1).join('\n'))(
    (sku, name, category, source, price, unit) => inventoryProducts.push({ sku, name, category, source, price, unit }));

  // Inventory ingredients are hard-coded table rows in IngredientsDB.html and IngredientStock.html.
  const inventoryIngredients = new Map();
  for (const match of read(root, 'modules/inventory/IngredientsDB/IngredientsDB.html')
    .matchAll(/text-on-surface">([^<]+)<\/p>\s*<p[^>]*>(ING-\d+) · ([^<]+)<\/p>/g)) {
    inventoryIngredients.set(match[2], { id: match[2], name: match[1].trim(), unit: match[3].trim() });
  }
  const stockHtml = read(root, 'modules/inventory/IngredientStock/IngredientStock.html');
  for (const match of stockHtml.matchAll(/(ING-\d+)<\/span><\/td>/g)) {
    if (inventoryIngredients.has(match[1])) continue;
    const text = stockHtml.slice(match.index, match.index + 1500).replace(/<[^>]+>/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
    const unit = text.find(s => /^[\d.]+ [a-zA-Z]+$/.test(s))?.split(' ')[1];
    if (text[1] && unit) inventoryIngredients.set(match[1], { id: match[1], name: text[1], unit });
  }

  const requisitions = read(root, 'shared/components/purchasing/requisitions.js');
  const purchasingIngredients = [...requisitions.matchAll(/\{ name: '([^']+)', unit: '([^']+)' \}/g)].map(m => ({ name: m[1], unit: m[2] }));
  const operationsIngredients = recipeTemplates.flatMap(recipe => recipe.ingredients || []);

  const financeProducts = [...read(root, 'modules/finance/data/sample-data.js').matchAll(/\['(PRD-\d+)', '([^']+)'/g)].map(m => m[1]);

  const hrSource = read(root, 'modules/hr/hr.js');
  const from = hrSource.indexOf('const DEFAULT_EMPLOYEES = [');
  const hrEmployees = new Function(`return ${hrSource.slice(from + 'const DEFAULT_EMPLOYEES = '.length, hrSource.indexOf('];', from) + 1)}`)();

  return { salesProducts, retiredSalesProducts, productCatalog, inventoryProducts, financeProducts,
    inventoryIngredients: [...inventoryIngredients.values()], purchasingIngredients, operationsIngredients,
    roles: admin.getRoles(), permissions: admin.getRolePermissions(), accounts: admin.getUserAccounts(), credentials, hrEmployees };
}

// ---------- build ----------
export async function seedMaster(db, root) {
  const src = await readSources(root);
  const crosswalk = [];
  const link = (entity, module, localId, canonicalId, matchType) =>
    crosswalk.push([entity, module, String(localId), canonicalId, matchType, matchType === 'exact' ? 1 : 0]);

  // Branches
  const branches = aliases.branches.map(({ id, name }) => [id, name]);
  const branchByAlias = new Map();
  for (const branch of aliases.branches) {
    for (const [module, ids] of Object.entries(branch.aliases)) {
      for (const localId of ids) {
        link('branch', module, localId, branch.id, localId === branch.id || localId === branch.name ? 'exact' : 'alias');
        branchByAlias.set(localId, branch.id);
      }
    }
  }

  // Products: Sales IDs are canonical (Finance already uses them); others get new PRD-### IDs.
  const products = new Map();
  const byExact = new Map(), byLoose = new Map();
  const index = (name, id) => { if (!byExact.has(lower(name))) byExact.set(lower(name), id); if (!byLoose.has(loose(name))) byLoose.set(loose(name), id); };
  const sales = new Map();
  for (const p of src.retiredSalesProducts) sales.set(p.productId, { ...p, active: false });
  for (const p of src.salesProducts) sales.set(p.productId, { ...p, active: true });
  for (const p of sales.values()) {
    products.set(p.productId, { id: p.productId, name: p.name, category: p.category, selling_unit: p.unit,
      price_centavos: p.priceCentavos, source: p.recipeReference ? 'baked' : 'unknown', active: p.active ? 1 : 0 });
    link('product', 'sales', p.productId, p.productId, 'exact');
  }
  // Index active products first so a name used by both an active and a retired product resolves to the active one.
  [...sales.values()].sort((a, b) => b.active - a.active).forEach(p => index(p.name, p.productId));

  let nextProduct = Math.max(...[...products.keys()].map(id => Number(id.slice(4)))) + 1;
  const newProductId = () => `PRD-${String(nextProduct++).padStart(3, '0')}`;
  const keptSeparate = name => aliases.productKeepSeparate.some(pair => pair.map(lower).includes(lower(name)));
  const findProduct = (name, unitHint) => {
    const base = name.replace(/\s*\(([^)]+)\)\s*$/, '');
    const variant = name.match(/\(([^)]+)\)\s*$/)?.[1];
    if (variant) { // "Banana cake (slice)" -> the Sales "Banana cake" sold per slice
      const hit = [...sales.values()].find(p => lower(p.name) === lower(base) && lower(p.unit).includes(lower(variant)));
      if (hit) return [hit.productId, 'exact'];
    }
    const alias = aliases.productAliases.find(([from]) => lower(from) === lower(name));
    if (alias && byExact.has(lower(alias[1]))) return [byExact.get(lower(alias[1])), 'alias'];
    if (byExact.has(lower(name))) return [byExact.get(lower(name)), 'exact'];
    if (!keptSeparate(name) && byLoose.has(loose(name))) return [byLoose.get(loose(name)), 'normalized'];
    return [null, null];
  };

  for (const p of src.productCatalog) {
    let [id, how] = findProduct(p.name);
    if (!id) {
      id = newProductId(); how = 'assigned';
      products.set(id, { id, name: p.name, category: p.categoryId, selling_unit: p.sellingUnit,
        price_centavos: p.price == null ? null : Math.round(p.price * 100), source: p.manufactured ? 'baked' : 'resold', active: 1 });
      index(p.name, id);
    }
    products.get(id).source = p.manufactured ? 'baked' : 'resold'; // Operations knows what it bakes
    link('product', 'operations', p.id, id, how);
  }
  for (const p of src.inventoryProducts) {
    let [id, how] = findProduct(p.name);
    if (!id) {
      id = newProductId(); how = 'assigned';
      products.set(id, { id, name: p.name, category: p.category, selling_unit: p.unit || null,
        price_centavos: p.price == null ? null : Math.round(p.price * 100), source: /baked/i.test(p.source) ? 'baked' : 'resold', active: 1 });
      index(p.name, id);
    }
    if (products.get(id).source === 'unknown') products.get(id).source = /baked/i.test(p.source) ? 'baked' : 'resold';
    link('product', 'inventory', p.sku, id, how);
  }
  for (const id of new Set(src.financeProducts)) if (products.has(id)) link('product', 'finance', id, id, 'exact');

  // Ingredients: Inventory ING-### IDs are canonical; names from other modules are matched by name.
  const ingredients = new Map(); // lower(name) -> {id, name, unit}
  let nextIngredient = Math.max(...src.inventoryIngredients.map(i => Number(i.id.slice(4)))) + 1;
  const canonicalName = name => aliases.ingredientAliases[name] || name;
  const ingredientFor = (name, unit, preferredId) => {
    const key = lower(canonicalName(name));
    if (!ingredients.has(key)) {
      const id = preferredId || `ING-${String(nextIngredient++).padStart(3, '0')}`;
      ingredients.set(key, { id, name: canonicalName(name), unit });
    }
    return [ingredients.get(key).id, lower(canonicalName(name)) === lower(name) ? 'exact' : 'alias'];
  };
  for (const i of src.inventoryIngredients) {
    const [id, how] = ingredientFor(i.name, i.unit, i.id);
    link('ingredient', 'inventory', i.id, id, how);
  }
  for (const i of src.purchasingIngredients) {
    const [id, how] = ingredientFor(i.name, i.unit);
    link('ingredient', 'purchasing', i.name, id, how);
  }
  for (const i of src.operationsIngredients) {
    const [id, how] = ingredientFor(i.name, i.unit);
    const localId = `${i.name}|${i.unit}`; // Operations' own ingredient key (planning-model.js ingredientKey)
    if (!crosswalk.some(row => row[0] === 'ingredient' && row[1] === 'operations' && row[2] === localId)) link('ingredient', 'operations', localId, id, how);
  }

  // Roles, employees and users. The login list (Credentials.js / Admin) keeps its EMP IDs.
  const roles = src.roles.map(r => [r.id, r.name, r.responsibility || null]);
  const permissions = Object.entries(src.permissions).flatMap(([roleId, modules]) =>
    Object.entries(modules).map(([module, actions]) => [roleId, module, JSON.stringify(actions)]));
  const roleName = new Map(roles.map(([id, name]) => [id, name]));
  // HR is the employee register; accounts (Admin / sign-in) refer to HR employees by the same ID.
  const employees = new Map();
  for (const e of src.hrEmployees) {
    employees.set(e.id, [e.id, e.name, e.role || null, null, branchByAlias.get(e.branch) || null, e.status || 'Active']);
    link('employee', 'hr', e.id, e.id, 'exact');
  }
  for (const a of src.accounts) {
    const hr = employees.get(a.employeeId);
    if (hr && hr[1].toLowerCase() !== a.fullName.toLowerCase()) throw new Error(`${a.employeeId} is ${hr[1]} in HR but ${a.fullName} in Admin.`);
    employees.set(a.employeeId, [a.employeeId, a.fullName, hr?.[2] || roleName.get(a.roleId) || null, a.roleId, hr?.[4] || null, hr?.[5] || 'Active']);
    link('employee', 'auth', a.employeeId, a.employeeId, 'exact');
    link('employee', 'admin', a.employeeId, a.employeeId, 'exact');
  }
  const users = src.credentials.map(c => [c.username, c.employeeId, c.roleId, hashPassword(c.password), c.status]);

  // ---------- write ----------
  const insert = (table, columns, rows) => {
    const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
    for (const row of rows) stmt.run(...row);
  };
  db.exec('BEGIN');
  try {
    for (const table of ['id_crosswalk', 'users', 'employees', 'role_permissions', 'roles', 'products', 'ingredients', 'branches']) db.exec(`DELETE FROM ${table}`);
    insert('branches', ['id', 'name'], branches);
    insert('roles', ['id', 'name', 'responsibility'], roles);
    insert('role_permissions', ['role_id', 'module', 'actions'], permissions);
    insert('employees', ['id', 'full_name', 'position', 'role_id', 'branch_id', 'status'], [...employees.values()]);
    insert('users', ['username', 'employee_id', 'role_id', 'password_hash', 'status'], users);
    insert('products', ['id', 'name', 'category', 'selling_unit', 'price_centavos', 'source', 'active'],
      [...products.values()].map(p => [p.id, p.name, p.category, p.selling_unit, p.price_centavos, p.source, p.active]));
    insert('ingredients', ['id', 'name', 'unit'], [...ingredients.values()].map(i => [i.id, i.name, i.unit]));
    insert('id_crosswalk', ['entity', 'module', 'local_id', 'canonical_id', 'match_type', 'confirmed'], crosswalk);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { branches: branches.length, roles: roles.length, permissions: permissions.length, employees: employees.size, users: users.length,
    products: products.size, ingredients: ingredients.size, crosswalk: crosswalk.length };
}

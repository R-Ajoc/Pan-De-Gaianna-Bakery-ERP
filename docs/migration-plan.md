# Full-Stack Migration Plan

Audited baseline: frozen `main` @ `8961403`. All 140 existing `*.test.mjs` tests pass on it (`node --test`).
Constraints: demo **tomorrow**, one Windows laptop, localhost, Node v24.15.0, team knows JavaScript.
Companion docs: [data-dictionary.md](data-dictionary.md) (every key and ID) and [integration-guide.md](integration-guide.md) (every cross-module flow).

## 1. Summary

1. The ERP has 40 HTML pages across 8 modules and **no backend**. Its data lives in **26 browser-storage keys** with 4 naming styles.
2. Modules never import each other. They integrate **only through shared storage keys**: Sales→Finance, HR↔Finance, Purchasing↔Finance and Admin→Finance work. Operations→Inventory, Inventory→Operations, Inventory→Purchasing and Sales↔Inventory are mocked or broken.
3. **Fastest way to put the whole ERP on a backend tonight:** a *storage bridge*. One script tag per page syncs every `localStorage` key to SQLite through a small Express server. **No module code changes**, and the 4 working flows keep working.
4. Normalizing data doesn't need renamed IDs. Master tables plus an `id_crosswalk` table map each module's ID to one canonical ID. That's the answer to "every group has different identifiers".
5. Identifier conflicts found: products have 3 schemes (`PRD-`, `PRDCT-`, `FG-/BEV-/FRZ-`); **`PRD-###` means a product in Sales but a production batch in Operations**; **`EMP-001`/`EMP-002` are different people in HR and in login**; branches have 3 schemes.
6. Four Inventory pages are hard-coded HTML with no data, and Admin is in-memory. A backend makes them *served*, not *dynamic*.
7. Risk: 6 Inventory pages load **Tailwind from a CDN** and every page loads Google Fonts. The demo needs internet or Inventory loses its styling.
8. Don't attempt tonight: rewriting modules, typed REST APIs for every module, or fixing the mocked flows.

## 2. Findings

### 2.1 Storage keys
Full table with file:line: [data-dictionary.md → Storage keys](data-dictionary.md#storage-keys). Summary:

| Module | Keys | Cross-module writers |
|---|---|---|
| Sales | `pan-de-gaianna.sales.v1` | Finance sample-data |
| Finance | `pan-de-gaianna.finance.v3`, `pan-de-gaianna.finance.user` | Admin writes `.finance.user` |
| HR | `pdg_hr_{employees,attendance,leaves,payroll,branches,shift_schedule,shift_options}_v1` | Finance writes `pdg_hr_payroll_v1` |
| Purchasing | `gis_purchasing_<branchId>`, `gis_purchasing_status_samples_v1_<branchId>`; reads legacy `gis_orders`, `gis_suppliers` and `gis_inventory_alerts` | Finance writes `gis_purchasing_*` |
| Operations | `pan-de-gaianna.operations.{planning,orders,results,handoffs,receiver,batch-processing}.v2`, `.recipe-workflow.v1` | — |
| Inventory | `pdg.inventory.{products,recipeRequests,stockRequests}.v1`, `pdg.operations.productionRequests.v1` | — |
| Auth | `pan-de-gaianna.auth.session.v1` (**sessionStorage**) | — |
| Admin | *(none: in-memory, `modules/admin/data/admin-repository.js`)* | — |

### 2.2 Identifiers and conflicts
Full table: [data-dictionary.md → Identifier formats](data-dictionary.md#identifier-formats). Conflicts that matter for the database:

| Conflict | Evidence | Resolution in schema |
|---|---|---|
| One product, three IDs | Ensaymada = `PRDCT-008` (Ops) = `PRD-003` (Sales/Finance) = `FG-003` (Inventory) | `products.id` canonical; `id_crosswalk` rows per module |
| `PRD-###` = product (Sales) **and** batch (Operations) | `sales/data/sales-seed.js:50` vs `operations/data/production-order-seed.js:5` | Crosswalk is scoped by `entity`, so `('product','sales','PRD-001')` ≠ `('batch','operations','PRD-001')` |
| `EMP-001`/`EMP-002` are different people | HR `hr/hr.js:28` "Maria Santos, Head Baker" vs `data/Credentials.js` "Mia Santos, Manager" | **Open question (HR + Admin).** Don't merge by ID. |
| Branch: `BR-001` vs `branch-pan-de-gaianna-main` vs "Pres. Magsaysay (Main Branch)" | `operations-context.js:5`, `purchasing/sample-purchasing.js:4`, `hr/hr.js:8` | `branches` table plus crosswalk. **Open question:** are these the same branch? |
| `REQ-` = Purchasing requisition (`REQ-YYYY-NNN`) **and** Inventory stock request (`REQ-###`) | `purchasing-unique-identifiers.md`, `ProductStock.html:451` | Scoped by entity, as above |
| No ingredient ID shared | Inventory `ING-###` (static HTML); Ops `name\|unit`; Purchasing free-text | `ingredients` table keyed by canonical ID; crosswalk maps `name\|unit` strings |

### 2.3 Cross-module flows
Diagram and table: [integration-guide.md](integration-guide.md). **Real:** Sales→Finance, HR↔Finance, Purchasing↔Finance, Admin→Finance. **Mock or broken:** Operations→Inventory and Operations→Manager handoffs (mock receiver only), Inventory→Operations (`pdg.operations.productionRequests.v1` written, never read), Inventory→Purchasing (`gis_inventory_alerts` read, never written), Sales↔Inventory stock (not connected).

### 2.4 Duplicated code
Pages load `shared/components/purchasing/*.js` only. `modules/purchasing/{components,data,…}/*.js` is unused at runtime. Leave it alone.

### 2.5 Storage-bridge blockers and how the bridge handles them

| Concern | Where | Handling |
|---|---|---|
| Modules read storage at import time | e.g. `hr/hr.js:110`, `planning-store.js:24` | The bridge is a **classic `<script>` placed first in `<head>`**. It hydrates `localStorage` with a **synchronous** XHR before any module or deferred script runs. |
| Finance enumerates keys with `localStorage.length` / `key(i)` | `finance/data/purchasing-link.js:9-11` | The bridge writes into the **real** `localStorage` instead of faking `getItem`, so enumeration still works. |
| Large values (base64 bill attachments) | `shared/components/purchasing/purchase-orders.js:128,187` | Send values as raw text; Express body limit `50mb`. |
| `storage` events across tabs | 20 files (Finance, HR, Ops, Sales, Purchasing) | Unchanged: the browser still fires them, because real `localStorage` is still written. |
| Write just before navigation or unload | `operations/production-results/production-results.js:225` (dirty guard) | Writes are sent with a **synchronous** XHR (~1 ms on localhost), so nothing is lost on navigation. |
| `sessionStorage` login | `core/auth/session.js:7` | Not bridged. Login stays per-tab, as it is today. |
| Stale browser data after a DB reset | — | The server returns an `epoch`. If the page's stored epoch differs, the bridge clears `localStorage` before hydrating. |
| Backend down during the demo | — | If `/api/kv` fails, the bridge does nothing and the app runs exactly as today (localStorage only). |

## 3. Target layout

```text
package.json                  # "type":"module"; deps: express
server/
  index.js                    # express.static(repo root) + routes; port 8123
  db.js                       # node:sqlite DatabaseSync('server/data/erp.db'), runs schema.sql
  schema.sql                  # kv_store, meta(epoch), master tables, id_crosswalk, users
  routes/kv.js                # GET /api/kv, PUT /api/kv/:key, DELETE /api/kv/:key
  routes/master.js            # (SHOULD) GET /api/master/products?module=sales …
  routes/auth.js              # (SHOULD) POST /api/login
  seed/master.js              # (SHOULD) loads crosswalk from module seed files
  reset.js                    # wipes kv_store, bumps epoch, reseeds master data
  data/.gitignore             # ignore *.db
core/api/storage-bridge.js    # classic script (not a module)
```

`package.json` scripts: `"start": "node server/index.js"`, `"reset-db": "node server/reset.js"`, `"test": "node --test"`.

### Core schema (MUST)

```sql
CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  module TEXT NOT NULL,            -- derived from key prefix, for reporting/ERD
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT NOT NULL); -- 'epoch'
```

Map prefixes to modules: `pan-de-gaianna.sales`→sales, `pan-de-gaianna.finance`→finance, `pdg_hr_`→hr, `gis_`→purchasing, `pan-de-gaianna.operations` and `pdg.operations`→operations, `pdg.inventory`→inventory.

### Master data schema (SHOULD)

```sql
CREATE TABLE branches   (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE roles      (id TEXT PRIMARY KEY, name TEXT NOT NULL);           -- ROL-01.. from Credentials.js
CREATE TABLE employees  (id TEXT PRIMARY KEY, full_name TEXT NOT NULL, role_id TEXT REFERENCES roles(id), branch_id TEXT REFERENCES branches(id), status TEXT);
CREATE TABLE users      (username TEXT PRIMARY KEY, employee_id TEXT REFERENCES employees(id), role_id TEXT REFERENCES roles(id), password_hash TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE products   (id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, selling_unit TEXT, price_centavos INTEGER, manufactured INTEGER);
CREATE TABLE ingredients(id TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL);
CREATE TABLE id_crosswalk (
  entity TEXT NOT NULL,        -- 'product' | 'batch' | 'branch' | 'employee' | 'ingredient' | 'requisition'
  module TEXT NOT NULL,        -- 'sales' | 'operations' | 'inventory' | 'finance' | 'hr' | 'purchasing' | 'auth'
  local_id TEXT NOT NULL,      -- the ID exactly as the module stores it (PRD-003, PRDCT-008, FG-003, 'Pres. Magsaysay (Main Branch)', 'Flour|kg')
  canonical_id TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 0,  -- 1 = exact match or confirmed by owning group
  PRIMARY KEY (entity, module, local_id)
);
```

Canonical product IDs: use the Sales `PRD-###` value where one exists, because Finance already uses it, and `PRDCT-###` only for products Sales doesn't sell. Seed the crosswalk from the appendix with `confirmed=1` for exact-name rows and `0` for ⚠ rows. **Employees and branches have no canonical rows until the open questions are answered.**

## 4. Tasks

| # | Task | Tag | Est. |
|---|---|---|---|
| 1 | Branch `feat/backend-bridge` from `main`. `npm init -y`, `npm i express`, set `"type":"module"`, add scripts, gitignore `node_modules` and `server/data/*.db` | MUST | 0.25 h |
| 2 | `server/db.js` + core schema + `server/index.js` (static root, `express.text({limit:'50mb', type:'*/*'})` on `/api/kv`) | MUST | 0.75 h |
| 3 | `routes/kv.js`: `GET /api/kv` → `{epoch, items:{key:value}}`; `PUT /api/kv/:key` (raw text body) upserts; `DELETE /api/kv/:key` | MUST | 0.5 h |
| 4 | `core/api/storage-bridge.js`: sync GET; on epoch mismatch clear `localStorage`; push browser-only keys up (first run); load server values with the *original* `setItem`; wrap `Storage.prototype.setItem/removeItem/clear` only when `this === localStorage`, then sync XHR PUT/DELETE; swallow network errors | MUST | 1 h |
| 5 | Insert `<script src="/core/api/storage-bridge.js"></script>` as the **first child of `<head>`** in all 40 pages (scripted; list in §5) | MUST | 0.25 h |
| 6 | `server/reset.js`: delete `kv_store`, set new epoch | MUST | 0.25 h |
| 7 | Click-through test (§6); run `node --test` | MUST | 1 h |
| 8 | Download Tailwind and Google Fonts locally, **or** confirm the venue has internet (see Risks) | MUST (decision) | 0.5 h |
| 9 | Master schema + `seed/master.js` + appendix crosswalk + `GET /api/master/*` (read-only, for the ERD/defense) | SHOULD | 2 h |
| 10 | `users` table with scrypt hashes (`node:crypto`) + `POST /api/login`; `core/auth/auth.js` calls it and falls back to `Credentials.js` if offline | SHOULD | 1 h |
| 11 | Small admin page or `GET /api/kv/summary` showing rows per module (shows "data is in the DB" during the defense) | SHOULD | 0.5 h |
| 12 | Wire broken flows 7 and 8 (Inventory→Operations, Inventory→Purchasing) | SKIP for demo | — |
| 13 | Typed REST endpoints per module, Admin persistence, Inventory static pages made dynamic | SKIP for demo | — |

MUST total ≈ 4.5 h. With SHOULD ≈ 8 h.

## 5. Pages that get the bridge tag (all 40)

`index.html`, then `modules/`:
admin: `audit-logs/audit-logs.html`, `dashboard/dashboard.html`, `integrations/integrations.html`, `module/module.html`, `roles/roles.html`, `users/users.html` ·
finance: `approvals/approvals.html`, `cash/cash.html`, `dashboard/dashboard.html`, `reports/reports.html` ·
hr: `index.html`, `branches.html`, `employee-portal.html`, `dashboard/dashboard.html`, `employees/employees.html`, `attendance/attendance.html`, `leave/leave.html`, `payroll/payroll.html` ·
inventory: `IngredientStock/IngredientStock.html`, `IngredientsDB/IngredientsDB.html`, `ProductStock/ProductStock.html`, `ProductsDB/ProductsDB.html`, `Reorder/Reorder.html`, `batch_deduction_dashboard/BatchDeduction.html` ·
manager: `dashboard/dashboard.html` ·
operations: `dashboard/dashboard.html`, `mock-receiver/mock-receiver.html`, `production-orders/production-orders.html`, `production-plans/production-plans.html`, `production-results/production-results.html`, `recipes/recipes.html` ·
purchasing: `dashboard/dashboard.html`, `purchase-orders/purchase-orders.html`, `reports/reports.html`, `requisitions/requisitions.html` ·
sales: `dashboard/dashboard.html`, `pos/pos.html`, `pre-orders/pre-orders.html`, `receipts/receipts.html`.

Check for each page: open it with DevTools → Network. There should be exactly one `GET /api/kv` (200) before any module script request, and no console errors.

## 6. Test checklist

- [ ] `node --test` passes all 140 tests (they don't touch the bridge).
- [ ] `npm start`, then log in as each role from `data/Credentials.js`. Each landing page loads.
- [ ] Per module, do one write, then **clear site data in the browser, reload**, and confirm the write is still there (it came from SQLite):
  - Sales: complete a POS sale; create a pre-order.
  - Purchasing: create requisition → PO → submit to Finance.
  - Finance: approve that PO; check Purchasing shows `Approved` (flow 3).
  - HR: add an employee; generate payroll; Finance releases it (flow 2).
  - Operations: create a plan, start a batch, submit results.
  - Inventory: add a product in ProductsDB; approve a stock request.
- [ ] Stop and restart the server, reload: the data is still there.
- [ ] `npm run reset-db`, reload: every module shows its seed data again.
- [ ] Two tabs open (Purchasing + Finance): an approval in one updates the other.
- [ ] Attach a bill image to a Service PO (large value) and confirm it survives a reload.

## 7. Demo-day runbook

1. `npm install` (once, the night before, while online).
2. `npm run reset-db`, then `npm start` and open `http://localhost:8123/`.
3. Logins are in `data/Credentials.js` (System Admin, Manager, HR Staff, Finance Staff, …).
4. **Fallback:** if the server fails, run `python -m http.server 8123` from the repo root. The bridge detects that `/api/kv` is missing and the app runs on browser storage exactly as before.
5. Before presenting, open each module once so its seeds are created and synced.

## 8. Open questions (paste into group chat)

**HR + Admin:** "In HR, EMP-001 is Maria Santos (Head Baker) and EMP-002 is Carlo Reyes (Cashier). In the login/Admin list, EMP-001 is Mia Santos (Manager) and EMP-002 is Carlo Dizon (System Admin). Which one is correct, or are they different people who need new IDs?"

**HR + Purchasing + Operations:** "HR branches are 'Pres. Magsaysay (Main Branch)', 'Zapatera Branch' and 'Sto. Niño Branch'. Purchasing uses `branch-pan-de-gaianna-main` and Operations uses `BR-001` 'Branch 01'. Are those both Pres. Magsaysay? Can we use `BR-001/002/003` as the official IDs?"

**Inventory (CyberSquad):**
- "Is Inventory 'Classic Pandesal' (FG-001) the same as Sales 'Pandesal' (PRD-001)? Are BEV-001–005 (Pepsi, Coke…) the 1.5L ones in Sales (PRD-023–027)?"
- "Sales has 22 frozen items (PRD-031–052) but Inventory has 20 (FRZ-001–020). Which ones are missing, and do the names map 1:1?"
- "Inventory has no Choco lanay, Donut, Star bread, Torta and others that Operations bakes and Sales sells. Should they be added to ProductsDB?"
- "BatchDeduction shows 'PRD-001 · 500 pcs'. Is PRD-001 a product or an Operations batch?"
- "IngredientsDB, IngredientStock, Reorder and BatchDeduction are fixed HTML tables. Is that intended for the demo?"
- "ProductStock writes `pdg.operations.productionRequests.v1` for Operations, but Operations never reads it, and Purchasing expects `gis_inventory_alerts`, which Inventory never writes. Are those flows needed for the demo?"

**Operations:** "Your production batches use `PRD-###`, which Sales/Finance use for products. Is that intended? Also, are 'Crinkles' (PRDCT-002) and Sales 'Chocolate Crinkles' (PRD-010) the same product? Is 'Papaya' (PRDCT-010) the same as 'Papaya Bread' (PRD-018)?"

**Sales (4 Marias):** "Sales keeps its own stock (`pos-stock.js` says 'replace with the agreed Inventory service'). For the demo, is Sales stock the source of truth for finished goods?"

**Finance:** "The Finance sample reset overwrites HR payroll, Purchasing and Sales data. OK to keep that for the demo, or should only Finance data reset?"

**Everyone:** "Should the presentation run offline? Inventory loads Tailwind from the internet and all pages load Google Fonts."

## 9. Risks and what not to do

- **Internet dependency:** without internet, Inventory pages lose all styling (Tailwind CDN) and fonts fall back. Either confirm Wi-Fi at the venue or vendor the files (task 8). Note that Tailwind's CDN build is a runtime script, so vendoring means saving that script locally.
- **Sync XHR deprecation warnings** show in the console. They're harmless on localhost, so mention them if a judge asks.
- **Two browsers writing the same key** means last write wins. It's one laptop, so that's acceptable.
- **Don't:** rename IDs inside modules, refactor modules into a framework, add Postgres or Docker, make a new super admin, or "fix" other groups' broken flows tonight. Each one risks breaking a working demo.

## Appendix: generated product crosswalk (exact normalized-name match)

Generated by matching names across `operations/data/product-catalog.js`, `sales/data/sales-seed.js`, `inventory/ProductsDB/ProductsDB.html:375-410` and `finance/data/sample-data.js`. Matching lowercases names and strips punctuation and parenthesized text. Rows with one ID per module only matched by exact name; near-matches (⚠ in the data dictionary) appear as **separate rows**.

| Name (normalized match) | Operations | Sales | Inventory | Finance sample |
|---|---|---|---|---|
| Choco lanay | PRDCT-001 | PRD-056 | — | — |
| Crinkles | PRDCT-002 | PRD-057 | — | PRD-057 |
| Donut | PRDCT-003 | PRD-058 | — | PRD-058 |
| Polvoron | PRDCT-004 | PRD-059 | — | PRD-059 |
| Shakoy | PRDCT-005 | PRD-060 | — | — |
| Pan burikat | PRDCT-006 | PRD-061 | — | — |
| Choco german | PRDCT-007 | PRD-016 | FG-019 | PRD-016 |
| Ensaymada | PRDCT-008 | PRD-003 | FG-003 | PRD-003 |
| Kingroll | PRDCT-009 | PRD-062, PRD-004 (retired) | FG-007 | — |
| Papaya | PRDCT-010 | PRD-063 | — | PRD-063 |
| Raisin bread | PRDCT-011 | PRD-064 | — | PRD-064 |
| Star bread | PRDCT-012 | PRD-065 | — | PRD-065 |
| Banana cake | PRDCT-013 (slice), PRDCT-018 (whole) | PRD-066 (slice), PRD-071 (whole) | — | PRD-066, PRD-071 |
| Torta | PRDCT-014 | PRD-067 | — | PRD-067 |
| Cinamon | PRDCT-015 | PRD-068 | — | PRD-068 |
| Pan de leche | PRDCT-016 | PRD-069 | — | PRD-069 |
| Sliced bread | PRDCT-017 | PRD-070 | — | PRD-070 |
| Softdrinks | PRDCT-019 | PRD-072 | — | PRD-072 |
| Water bottle | PRDCT-020 | PRD-073 | — | PRD-073 |
| Pudding bread | PRDCT-021 | — | FG-006 | — |
| Pandesal | — | PRD-001 | — | — |
| Spanish Bread | — | PRD-002 | FG-002 | — |
| Pan de Julia | — | PRD-005 | FG-008 | — |
| Hawaiian Bread | — | PRD-006 | FG-009 | — |
| Hopia | — | PRD-007 | FG-010 | — |
| Siacoy | — | PRD-008 | FG-011 | — |
| Francis Orig | — | PRD-009 | FG-012 | — |
| Chocolate Crinkles | — | PRD-010 | FG-013 | — |
| Fig Pie | — | PRD-011 | FG-014 | — |
| Everlasting | — | PRD-012 | FG-015 | — |
| Elorde | — | PRD-013 | FG-016 | — |
| Mushroom | — | PRD-014 | FG-017 | — |
| Corn Bread | — | PRD-015 | FG-018 | — |
| Binangkal | — | PRD-017 | FG-020 | — |
| Papaya Bread | — | PRD-018 | FG-021 | — |
| Cheese Bread | — | PRD-019 | FG-022 | — |
| Yoyo | — | PRD-020 | FG-023 | — |
| Pan de Coco | — | PRD-021 | FG-005 | — |
| Graciosa Loaf | — | PRD-022 | FG-024 | — |
| Pepsi 1.5L | — | PRD-023 | — | — |
| Coke 1.5L | — | PRD-024 | — | — |
| Royal 1.5L | — | PRD-025 | — | — |
| Sprite 1.5L | — | PRD-026 | — | — |
| Mountain Dew 1.5L | — | PRD-027 | — | — |
| Coke Mismo | — | PRD-028 | BEV-006 | — |
| Royal Mismo | — | PRD-029 | BEV-007 | — |
| Sprite Mismo | — | PRD-030 | BEV-008 | — |
| Coffee (Cup) | — | PRD-053 | — | — |
| Milo (Cup) | — | PRD-054 | — | — |
| Energen (Cup) | — | PRD-055 | — | — |
| Classic Pandesal | — | — | FG-001 | — |
| Monay | — | — | FG-004 | — |
| Pepsi | — | — | BEV-001 | — |
| Coke | — | — | BEV-002 | — |
| Royal | — | — | BEV-003 | — |
| Sprite | — | — | BEV-004 | — |
| Mountain Dew | — | — | BEV-005 | — |
| Cornetto Disc Matcha Crumble | — | — | FRZ-001 | — |
| Cornetto Disc Choco Almond | — | — | FRZ-002 | — |
| Cornetto Disc Choco Cookies | — | — | FRZ-003 | — |
| Cornetto Disc Cookies and Cream | — | — | FRZ-004 | — |
| Selecta Limited Edition: Tres Leches | — | — | FRZ-005 | — |
| Selecta Limited Edition: Strawberry Cheesecake | — | — | FRZ-006 | — |
| Selecta Limited Edition: Tiramisu | — | — | FRZ-007 | — |
| Selecta Cup: Choco | — | — | FRZ-008 | — |
| Selecta Cup: Boom Boom Chocolate | — | — | FRZ-009 | — |
| Selecta Cup: Boom Boom Cookies & Cream | — | — | FRZ-010 | — |
| Selecta Cup: Crunchy Max | — | — | FRZ-011 | — |
| 3-in-1 Birthday Ice Cream | — | — | FRZ-012 | — |
| Selecta Creamdae: Cookies & Rocky Road | — | — | FRZ-013 | — |
| Supreme: Cookies & Cream | — | — | FRZ-014 | — |
| Supreme: Choco Almond Fudge | — | — | FRZ-015 | — |
| Supreme: Coffee Crumble | — | — | FRZ-016 | — |
| Supreme: Rocky Road | — | — | FRZ-017 | — |
| Supreme: Double Dutch | — | — | FRZ-018 | — |
| Supreme: Super Thick Vanilla | — | — | FRZ-019 | — |
| Supreme: Super Thick Avocado | — | — | FRZ-020 | — |
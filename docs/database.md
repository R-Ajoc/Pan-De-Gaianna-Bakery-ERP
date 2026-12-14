# Database

SQLite file `server/data/erp.db`, created from [`server/schema.sql`](../server/schema.sql) when the server starts. To browse it while the server runs, open <http://localhost:8123/integration/database.html>.

The database has three layers:

1. **Master data** (`branches`, `roles`, `employees`, `users`, `products`, `ingredients`): one shared list of each thing every module refers to.
2. **ID crosswalk** (`id_crosswalk`): every module keeps its own IDs. This table links each one to the shared record, so nothing in the modules had to be renamed.
3. **Module data** (`kv_store`): each module's saved records (sales, purchase orders, payroll, production batches, …), synced live from the browser by [`core/api/storage-bridge.js`](../core/api/storage-bridge.js).

Next to these: the audit log (`audit_log`) and the **daily wage rates** (`wage_rates`, `wage_rate_changes`), which only the System Admin changes (Admin → Human Resources → Daily Wage Rates, [`server/wage-rates.js`](../server/wage-rates.js)).

## ERD

```mermaid
erDiagram
  branches ||--o{ employees : "works at"
  roles ||--o{ employees : "has role"
  roles ||--o{ users : "grants"
  roles ||--o{ role_permissions : "allows"
  employees ||--o| users : "logs in as"
  products ||--o{ id_crosswalk : "known in modules as"
  ingredients ||--o{ id_crosswalk : "known in modules as"
  branches ||--o{ id_crosswalk : "known in modules as"
  employees ||--o{ id_crosswalk : "known in modules as"

  branches { TEXT id PK "BR-001" TEXT name }
  roles { TEXT id PK "ROL-01" TEXT name TEXT responsibility }
  role_permissions { TEXT role_id PK TEXT module PK TEXT actions "JSON" }
  employees { TEXT id PK "EMP-001" TEXT full_name TEXT position TEXT role_id FK TEXT branch_id FK TEXT status }
  users { TEXT username PK TEXT employee_id FK TEXT role_id FK TEXT password_hash "scrypt" TEXT status TEXT last_login TEXT display_name "when the account name differs from HR" }
  products { TEXT id PK "PRD-###" TEXT name TEXT category TEXT selling_unit INTEGER price_centavos TEXT source INTEGER active }
  ingredients { TEXT id PK "ING-###" TEXT name TEXT unit }
  id_crosswalk { TEXT entity PK TEXT module PK TEXT local_id PK TEXT canonical_id TEXT match_type INTEGER confirmed }
  kv_store { TEXT key PK TEXT value "module JSON" TEXT module TEXT updated_at }
  meta { TEXT name PK TEXT value }
  wage_rates { TEXT position PK "unique, case-insensitive" INTEGER rate_centavos "> 0" TEXT updated_at TEXT updated_by }
  wage_rate_changes { INTEGER id PK TEXT at TEXT position INTEGER old_rate_centavos INTEGER new_rate_centavos TEXT scope "new-only | existing" INTEGER employees_updated TEXT changed_by_username TEXT changed_by_name }
```

`id_crosswalk.canonical_id` points to `products`, `ingredients`, `branches` or `employees`, depending on `entity`. `kv_store` rows reference master data through each module's own IDs, which the crosswalk resolves.

## Where the data comes from

[`server/seed/master.js`](../server/seed/master.js) builds the master tables from the modules' own seed files on first start and on every `npm run reset-db`:

| Table | Source | Canonical ID |
|---|---|---|
| products | Sales `sales-seed.js` (current and retired), Operations `product-catalog.js`, Inventory `ProductsDB.html` | Sales `PRD-###`. Products Sales never had get `PRD-074`+. |
| ingredients | Inventory `IngredientsDB.html` / `IngredientStock.html`, Purchasing requisition catalog, Operations recipe templates | Inventory `ING-###`. Others get `ING-012`+. |
| branches | [`server/seed/aliases.js`](../server/seed/aliases.js) | `BR-001`…`BR-003` |
| roles, employees | Admin `admin-repository.js`; HR `hr.js` sample employees | Login list keeps its `EMP-###`. HR's samples get `EMP-101`+ because their IDs collided. |
| users | `data/Credentials.js`, passwords hashed with scrypt | username |
| wage_rates, wage_rate_changes | Not seeded: the System Admin sets them. `npm run reset-db` empties them. | position |

**Daily wage rates.** Amounts are integer centavos. The server publishes a read-only copy as the `pdg_hr_wage_rates_v1` module key (browser writes to it are refused), and HR's employee form ([`modules/hr/wage-defaults.js`](../modules/hr/wage-defaults.js)) fills Daily Rate from it. The rate is then saved on the employee record (`dailyRate`, pesos), which HR payroll keeps using. A change applies to new employees only, or also rewrites the saved rate of employees with that position. Either way, the rate, the employees, the `wage_rate_changes` row and the audit entry are written in one transaction.

## Match types in the crosswalk

| match_type | Meaning | confirmed |
|---|---|---|
| exact | Same name (case-insensitive), or the module already uses the canonical ID | 1 |
| normalized | Same name once punctuation, "&"/"and" and pack sizes are ignored, e.g. Inventory "Pepsi" = Sales "Pepsi 1.5L" | 0 |
| alias | A decision listed in `server/seed/aliases.js`, e.g. Operations "Sugar" = Inventory "Refined white sugar" | 0 |
| assigned | No other module has it, so it got a new canonical ID | 0 |

Rows with `confirmed = 0` show as "check" in the viewer. The owning group should confirm them. To change a decision, edit `server/seed/aliases.js` and run `npm run reset-db`.

## API (read-only)

| Endpoint | Returns |
|---|---|
| `GET /api/db/tables` | Every table with its columns, row count and relations |
| `GET /api/db/tables/:name?q=text` | Rows of one table, optionally filtered (no password hashes) |
| `GET /api/db/resolve?id=PRDCT-008[&entity=product][&module=operations]` | The shared record behind any module's ID, plus its ID in every module |
| `GET /api/kv`, `PUT/DELETE /api/kv/:key`, `GET /api/kv/summary` | Module data used by the storage bridge |
| `GET /api/db/id-map.json` | The whole crosswalk, used by `integration/services/` |
| `POST /api/db/products` | Registers a product created by an approved Operations recipe (and Inventory's SKU for it) |
| `POST /api/auth/login`, `POST /api/auth/session` | Sign-in and session check against `users` (scrypt hashes) |
| `GET/PUT/DELETE /api/admin/accounts[/:employeeId]` | Admin → User Accounts (create needs a password of 8+ characters; `create: true` refuses an employee who already has an account, and only HR employees can get one) |
| `GET /api/admin/employee-options` * | HR's employees for the account form's employee selector, each with its linked account (if any) |
| `GET /api/admin/wage-rates`, `POST /api/admin/wage-rates/preview`, `PUT /api/admin/wage-rates` * | Admin → Human Resources → Daily Wage Rates: list with head counts and history, preview a change, apply it |
| `GET/POST /api/admin/roles`, `GET /api/admin/permissions`, `PUT /api/admin/permissions/:roleId` | Admin → Roles & Permissions |

\* System Admin only, checked on the server ([`server/permissions.js`](../server/permissions.js)): the page sends the signed-in session (`{username, employeeId, roleId}`, in the body as `session` or the `X-PDG-Session` header), which must match an active ROL-01 account. Sessions are not signed tokens in this prototype. The other Admin endpoints are still protected by the sign-in route guard only. Acceptable for a localhost demo; add real session tokens before exposing the server to a network.

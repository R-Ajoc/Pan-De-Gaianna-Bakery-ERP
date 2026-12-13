# Data Dictionary (derived from code, frozen `main` @ 8961403)

Every piece of persisted data in the ERP today is a JSON string in browser `localStorage`. Exception: the login session lives in `sessionStorage`. This file lists each key, who owns it, and who else touches it. "Owner" means the module that creates and seeds the key.

## Storage keys

| Key | Owner | Written by (file:line) | Read by other modules | Notes |
|---|---|---|---|---|
| `pan-de-gaianna.auth.session.v1` | core/auth | `core/auth/session.js:3,7` | all modules via route guard | **sessionStorage** (per tab). Leave as is. |
| `pan-de-gaianna.sales.v1` | Sales | `modules/sales/data/sales-store.js:4,40` | **Finance** reads (`finance/data/sales-link.js:4,10`); Finance sample-data **writes** (`finance/data/sample-data.js:110-116`) | Sales catalog, stock, transactions, pre-orders. Money is in integer centavos. |
| `pan-de-gaianna.finance.v3` | Finance | `modules/finance/data/state.js:3,23` | — | Budgets, cash, transactions. Sample reset removes it (`sample-data.js:122,131`). |
| `pan-de-gaianna.finance.user` | Finance | `finance/components/finance-ui.js:44,85` | **Admin writes it** (`admin/module/module.js:21`) | Plain string (approver name). |
| `pdg_hr_employees_v1` | HR | `hr/hr.js:2,103` | — | Employee records `{id:"EMP-###", name, role, branch, status, …}`. |
| `pdg_hr_attendance_v1` | HR | `hr/hr.js:3`, `hr/payroll/payroll.js:361` | — | |
| `pdg_hr_leaves_v1` | HR | `hr/hr.js:4,616` | — | |
| `pdg_hr_payroll_v1` | HR | `hr/payroll/payroll.js:1` | **Finance reads and writes** (`finance/data/payroll-link.js:10,14,55`; `sample-data.js:33-37`) | Finance writes release/return decisions back. |
| `pdg_hr_branches_v1` | HR | `hr/hr.js:13,236` | — | Array of branch **names**. There are no branch IDs. |
| `pdg_hr_shift_schedule_v1` | HR | `hr/hr.js:133` | — | |
| `pdg_hr_shift_options_v1` | HR | `hr/attendance/attendance.js:1` | — | |
| `gis_purchasing_<branchId>` | Purchasing | `shared/components/purchasing/procurement-store.js:12,73,95` | **Finance reads and writes** (`finance/data/purchasing-link.js:7-44`) by scanning `localStorage.key(i)` for the prefix; Finance sample-data writes (`sample-data.js:45,72`) | `{orders, requisitions}`. Orders can contain **base64 bill attachments** (`shared/components/purchasing/purchase-orders.js:128,187`). Only branch used: `branch-pan-de-gaianna-main`. |
| `gis_purchasing_status_samples_v1_<branchId>` | Purchasing | `shared/components/purchasing/procurement-store.js:13,65` | — | Flag `"true"`. Shares the `gis_purchasing_` prefix; Finance skips it on purpose (`purchasing-link.js:24`). |
| `gis_inventory_alerts` | *(nobody writes it)* | — | Purchasing reads (`procurement-store.js:86`) with seed fallback, listens via `storage` event (`requisitions.js:430`) | Meant to come from Inventory, but **Inventory never writes it**. |
| `gis_orders`, `gis_suppliers` | Purchasing (legacy) | — | Purchasing reads once for migration (`procurement-store.js:25,28`) | Legacy keys. |
| `pan-de-gaianna.operations.planning.v2` | Operations | `operations/data/planning-store.js:15,110` | — | |
| `pan-de-gaianna.operations.orders.v2` | Operations | `operations/data/production-orders-store.js:11,49` | — | Production orders `PRO-###` with `batchReference: PRD-###`. |
| `pan-de-gaianna.operations.results.v2` | Operations | `operations/data/production-results-state.js:6,47` | — | |
| `pan-de-gaianna.operations.handoffs.v2` | Operations | `operations/data/handoff-store.js:4,40` | — | Outbox to Inventory/Manager. **No other module reads it.** |
| `pan-de-gaianna.operations.receiver.v2` | Operations | `operations/data/mock-receiver-state.js:2,16` | — | Mock Inventory/Manager receiving desk. |
| `pan-de-gaianna.operations.batch-processing.v2` | Operations | `operations/data/batch-inventory-adapter.js:9,81` | — | Ingredient deduction per batch. Simulated inventory. |
| `pan-de-gaianna.operations.recipe-workflow.v1` | Operations | `operations/data/recipe-seeds.js:4`, `recipe-workflow.js:12` | — | Recipes and approvals, plus new `PRDCT-###` products. |
| `pdg.inventory.products.v1` | Inventory | `inventory/ProductsDB/ProductsDB.html:413,422` | — | Inline script. Product master `{sku, name, category, source, price, unit, status}`. |
| `pdg.inventory.recipeRequests.v1` | Inventory | `inventory/ProductsDB/ProductsDB.html:641,648` | — | Inline script. |
| `pdg.inventory.stockRequests.v1` | Inventory | `inventory/ProductStock/ProductStock.html:456,459` | — | Inline script. IDs `REQ-###`. |
| `pdg.operations.productionRequests.v1` | **Inventory** | `inventory/ProductStock/ProductStock.html:457,459` | **Operations never reads it** | The comment says Operations can read it, but no Operations code does. |

**Not persisted:** Admin (`modules/admin/data/admin-repository.js`, in-memory arrays, so changes are lost on refresh). Inventory `IngredientsDB`, `IngredientStock`, `Reorder` and `BatchDeduction` are **hard-coded HTML tables** with no storage. Login users are hard-coded in `data/Credentials.js`.

## Identifier formats

| Entity | Format | Generated by | Notes / conflicts |
|---|---|---|---|
| Product (Sales) | `PRD-###` | `sales/data/sales-seed.js` | Also used by Finance sample data, which matches Sales names exactly. |
| Product (Operations) | `PRDCT-###` | `operations/data/product-catalog.js`; new ones in `reviewRecipeSubmission` | Same products as Sales under different IDs. |
| Product (Inventory) | `FG-###` bread, `BEV-###` drinks, `FRZ-###` frozen | `inventory/ProductsDB/ProductsDB.html:375-410` | A third ID scheme. `ProductStock` uses `FG-###` too. |
| **Production batch (Operations)** | **`PRD-###`** | `operations/data/production-order-seed.js:5-8`, `mock-receiver.js:37` | **Collision: `PRD-001` is "Pandesal" in Sales but batch #1 in Operations.** |
| Batch (Inventory display) | `BAT-####` | static HTML | `BatchDeduction.html:227` shows `PRD-001 · 500 pcs`, so it's unclear whether that's a product or a batch. |
| Production order / plan / recipe | `PRO-###`, `PLN-###`, `RCP-###` | Operations | `RCP-###` is also stored in Sales products as `recipeReference`. |
| Goods receipt / FG transfer | `IGR-###`, `FGT-###` | Operations mock receiver (`mock-receiver.js:106`, `production-result-seed.js:17`) | Simulated Inventory receipts. They aren't ingredient IDs. |
| Ingredient | `ING-###` (Inventory, static HTML); `name\|unit` key (Operations, `planning-model.js:3`); free-text name (Purchasing catalog) | — | **No shared ingredient ID.** |
| Employee | `EMP-###` | HR seed (`hr/hr.js:28`), `data/Credentials.js`, Admin repository | **Collision:** `EMP-001` is "Maria Santos, Head Baker" in HR but "Mia Santos, Manager" in Credentials/Admin. `EMP-002` is "Carlo Reyes, Cashier" in HR but "Carlo Dizon, System Admin" in Credentials. |
| Role | `ROL-##` | Credentials, Admin | Consistent. |
| Branch | `BR-001` / "Branch 01" (Operations, `operations-context.js:5`); `branch-pan-de-gaianna-main` (Purchasing); names like "Pres. Magsaysay (Main Branch)" (HR) | — | **Three schemes.** Sales, Finance and Inventory have no branch at all. |
| Requisition | `REQ-YYYY-NNN` (Purchasing); `REQ-###` (Inventory stock requests) | — | Same prefix for **different entities**. |
| PO / Service PO | `PO-YYYY-NNN`, `SPO-YYYY-NNN` | Purchasing | Inventory `Reorder.html:290` shows `PO-1042` (static mock). |
| Audit log / integration | `AUD-###`, `INT-###` | Admin (in-memory) | |

## Product crosswalk (exact name match, generated from seeds)

`—` means not present in that module. Rows marked ⚠ need confirmation from the owning groups, because the names are only close, not identical.

| Name | Operations | Sales / Finance | Inventory |
|---|---|---|---|
| Choco lanay | PRDCT-001 | PRD-056 | — |
| Crinkles | PRDCT-002 | PRD-057 | — ⚠ (Sales also has "Chocolate Crinkles" PRD-010 = FG-013) |
| Donut | PRDCT-003 | PRD-058 | — |
| Polvoron | PRDCT-004 | PRD-059 | — |
| Shakoy | PRDCT-005 | PRD-060 | — |
| Pan burikat | PRDCT-006 | PRD-061 | — |
| Choco german | PRDCT-007 | PRD-016 | FG-019 |
| Ensaymada | PRDCT-008 | PRD-003 | FG-003 |
| Kingroll | PRDCT-009 | PRD-062 (PRD-004 "King Roll" is retired) | FG-007 |
| Papaya | PRDCT-010 | PRD-063 | — ⚠ (Sales also has "Papaya Bread" PRD-018 = FG-021) |
| Raisin bread | PRDCT-011 | PRD-064 | — |
| Star bread | PRDCT-012 | PRD-065 | — |
| Banana cake (slice) | PRDCT-013 | PRD-066 | — |
| Torta | PRDCT-014 | PRD-067 | — |
| Cinamon | PRDCT-015 | PRD-068 | — |
| Pan de leche | PRDCT-016 | PRD-069 | — |
| Sliced bread | PRDCT-017 | PRD-070 | — |
| Banana cake (whole) | PRDCT-018 | PRD-071 | — |
| Softdrinks | PRDCT-019 | PRD-072 | — |
| Water bottle | PRDCT-020 | PRD-073 | — |
| Pudding bread | PRDCT-021 | — | FG-006 |
| Pandesal | — | PRD-001 | FG-001 "Classic Pandesal" ⚠ |
| Spanish Bread | — | PRD-002 | FG-002 |
| Pan de Julia … Graciosa Loaf | — | PRD-005 … PRD-022 | FG-008 … FG-024 (exact names; full list in migration-plan.md appendix) |
| Pan de Coco | — | PRD-021 | FG-005 |
| Monay | — | — | FG-004 |
| Coke/Royal/Sprite Mismo | — | PRD-028/029/030 | BEV-006/007/008 |
| Pepsi, Coke, Royal, Sprite, Mountain Dew 1.5L | — | PRD-023 … PRD-027 | BEV-001 … BEV-005 ⚠ (Inventory drops "1.5L") |
| Frozen (Cornetto, Selecta, Supreme) | — | PRD-031 … PRD-052 | FRZ-001 … FRZ-020 ⚠ (punctuation and size differ; Sales has 22, Inventory has 20) |
| Coffee / Milo / Energen (cup) | — | PRD-053 … PRD-055 | — |

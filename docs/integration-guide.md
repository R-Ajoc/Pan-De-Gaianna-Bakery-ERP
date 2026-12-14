# Integration Guide

## Connected flows (added by the integration team)

The full bakery loop now runs through the backend. Shared logic lives in [`integration/services/`](../integration/services/). Each module got only a one-line hook where its event happens.

```mermaid
flowchart LR
  Ops[Operations<br/>start batch] -- "ingredients used" --> Ledger[(Inventory ingredient ledger<br/>pdg.inventory.ingredient-ledger.v1)]
  Ledger -- "low / critical stock" --> Alerts[Purchasing alerts<br/>gis_inventory_alerts]
  Alerts --> Req[Requisition → PO → Finance approves → order placed]
  Req -- "Attach invoice & receive" --> Ledger
  OpsRes[Operations results] -- "Inventory confirms finished goods" --> Shelf[(Sales stock<br/>pan-de-gaianna.sales.v1)]
  Shelf -- "POS sale" --> Shelf
  Shelf --> PStock[Inventory → Product Stock page]
  Ledger --> IStock[Inventory → Ingredient Stock page]
```

| Flow | Trigger (hook) | Effect |
|---|---|---|
| Operations → Inventory | **Start production** (`modules/operations/data/batch-inventory-adapter.js` → `recordProductionUsage`) | The batch's ingredients are deducted from the Inventory ledger. Units are converted (g→kg, mL→L). Ingredients Inventory does not track (water, salt…) are skipped and logged to the console. |
| Inventory → Purchasing → Finance | **Reorder Alert → Send to Purchasing** (per item or all; `sendToPurchasing`) | Low items wait as "Ready to send". Sending publishes alerts marked `origin: inventory_reorder`, `autoRequisition: true`; Purchasing → Requisitions creates them in the **Requisition Register** (AlwinJP's `createInventoryRequisitions`). The Manager clicks **Create PO** (PO name "Purchase Order", required estimated delivery date, vendor type, local store type, vendor/store name, unit prices) → **Purchase Orders** (Pending Finance) → Finance approves → placed → received → stock up, Finance expense, Reorder Alert shows **Received**. Restocking above the reorder level makes the item sendable again next time. |
| Purchasing → Inventory | **Attach invoice & receive** (`shared/components/purchasing/purchase-orders.js` → `recordPurchaseReceipt`) | PO items are matched to ingredients by name through the crosswalk and added to the ledger. **Assumption:** 1 sack = 25 kg (`integration/services/units.js`). |
| Operations → Sales | Inventory **confirms finished-goods receipt** (`modules/operations/data/mock-receiver.js` → `addFinishedGoodsToSales`) | Accepted quantity becomes a Sales stock movement (`movementType: 'production-receipt'`) on the matching Sales product, e.g. Star bread `PRD-065`. |
| Sales → Inventory | POS sale (Sales' own code, unchanged) | Inventory's **Product Stock** page now reads the same live stock Sales sells from (`modules/sales/pos/pos-stock.js`). |
| Inventory → Operations (availability) | Every Operations stock view and **Start production** (`branchInventorySnapshot` → `trackedStock`) | For ingredients Inventory tracks, Operations uses Inventory's real stock. A batch short of a tracked ingredient shows **On hold** until a purchase is received. Untracked ingredients (water, salt…) keep Operations' own planning figures. |
| Operations → Inventory (returns) | Inventory confirms an **unused-material return** or a **cancelled batch's** returned materials (`mock-receiver.js` → `recordMaterialReturn`) | The returned quantities go back into the ledger. |
| Operations → Inventory (new products) | Manager approves a brand-new recipe (`recipe-workflow.js` → `registerProductInDatabase`) | The product is added to the master list at once (`PRD-###`). Inventory's **Products Database** lists the request in "Recipe requests"; approving it assigns the SKU and price, links the SKU in the master list and answers Operations ("Product registered, FG-###"). Returning it sends the remarks back. |
| Admin → sign-in | Admin creates, edits, deactivates or deletes an account (`/api/admin/*`) | Sign-in (`core/auth/auth.js`) and every page's session check (`core/auth/session.js`) read the `users` table, so changes apply immediately. |
| Every module → Manager | Manager Dashboard (`modules/manager/dashboard/`) | Live sales, production, ingredient, Purchasing and Finance figures, plus decisions waiting for the Manager. |
| Operations → Inventory (receipts) | Results submitted to Inventory | **Inventory → Batch Deduction → "Waiting for Inventory"**: acknowledge the production report, confirm finished goods (→ Sales stock), confirm unused or cancelled-batch returns (→ ledger). |
| Operations → Purchasing (shortages) | Baker reports a shortage (`shortage-store.js`) | Becomes Purchasing alerts in **Requisitions** (one per ingredient). A requisition from it marks Operations "Purchase arranged"; receiving its PO marks "Replenishment received". |
| Operations → Manager (decisions) | Plans, recipes, demands, cancellation reviews | Approve/reject/release on the **Manager Dashboard**. The old receiving desk is now a System Admin testing tool. |
| HR → every module (employees) | HR saves its employee list | HR is the employee register; the database's `employees` table follows it. Admin accounts can only be created for HR employees. |
| Inventory → Sales (new products) | Inventory gives a recipe product a selling price (`integration/services/sales-catalog.js`) | Added to the Sales catalog (`pan-de-gaianna.sales.catalog-additions.v1`, read by `getSalesCatalog`) under *Specialty Breads & Packs*, starting at 0 stock; received batches make it sellable. |
| Sales → Operations (pre-orders) | Cashier confirms a pre-order (`sales-preorder.js`) | Each item Operations bakes becomes a demand due on the pickup date. Products are matched to recipes by ID through the crosswalk. |
| Sales → Inventory (restock) | POS → Stock alerts → **Request restock** | Adds a request to Inventory → Product Stock, which approves it into an Operations demand. |
| Every module → Admin (audit) | Sign-ins and Admin changes (server); sales, batches, receipts, approvals, salary releases, requests (`core/api/audit.js`) | **Admin → Audit Logs** and a live **Admin Dashboard**; "Run HR sync" copies HR's employee list to the database. |
| Inventory → Operations (restock) | Manager approves a restock request on **Product Stock** (`integration/services/restock-requests.js`) | The request becomes an Operations demand (`DEM-###`) under "Sales requests awaiting planning", ready for **Create plan**. Products Operations has no approved recipe for are refused with a message. |

All six Inventory pages render live data instead of hard-coded rows: **Ingredient Stock**, **Ingredients Database** (add/edit/remove saved to the ledger; known names get their shared `ING-###` ID), **Product Stock**, **Reorder** (each low item's stage: sent → requisition → PO → purchase saved), **Batch Deduction** (Operations batches with before → after per ingredient, and blocked batches) and the existing Products Database. Every movement is applied once (idempotent by reference), so reloading or re-clicking never double-counts.

**Coverage:** Inventory tracks every ingredient Operations' recipes use (new ones start at Operations' planning figures). Liquids weighed in grams convert at 1 g = 1 mL (assumption in `integration/services/units.js`).

---

## Flows as they existed before integration (audit of frozen main)

No module imports code from another module. The only shared code is `core/` and `shared/`. Modules connect **only by reading and writing each other's `localStorage` keys**. Every flow below was found by searching for those keys. The last column says whether the receiving side is real or a simulation.

```mermaid
flowchart LR
  Sales[Sales<br/>pan-de-gaianna.sales.v1]
  Fin[Finance<br/>pan-de-gaianna.finance.v3]
  HR[HR<br/>pdg_hr_*]
  Pur[Purchasing<br/>gis_purchasing_branch]
  Ops[Operations<br/>pan-de-gaianna.operations.*]
  Inv[Inventory<br/>pdg.inventory.*]
  Adm[Admin<br/>in-memory]
  Mock[[Ops mock receiving desk]]

  Sales -- "sales read for income/cash (REAL)" --> Fin
  HR -- "payroll read; release/return written back (REAL)" --> Fin
  Pur -- "Pending Finance POs; decision written back (REAL)" --> Fin
  Adm -- "writes approver name (REAL)" --> Fin
  Ops -- "new-product, finished-goods, production-report, unused-return (MOCK)" --> Mock
  Ops -- "cancellation-review (MOCK)" --> Mock
  Inv -. "pdg.operations.productionRequests.v1 (WRITTEN, NEVER READ)" .-> Ops
  Inv -. "gis_inventory_alerts (EXPECTED, NEVER WRITTEN)" .-> Pur
```

| # | Source → Destination | Trigger | Mechanism (file:line) | Payload | Status |
|---|---|---|---|---|---|
| 1 | Sales → Finance | Finance pages load | `finance/data/sales-link.js:4,10` reads `pan-de-gaianna.sales.v1` | Sales transactions (centavos, `PRD-###` lines) | **Real** |
| 2 | HR → Finance → HR | Finance approvals: release salary in cash, or return it | `finance/data/payroll-link.js:10-55` reads/writes `pdg_hr_payroll_v1` | Payroll records plus Finance decision fields | **Real** (two-way) |
| 3 | Purchasing → Finance → Purchasing | PO status `Pending Finance`; Finance approves or rejects | `finance/data/purchasing-link.js:7-44` scans `gis_purchasing_*` and writes `status`, `financeStatus`, `financeDecisionAt/By/Note` | Purchasing `orders[]` | **Real** (two-way) |
| 4 | Admin → Finance | Admin opens a module | `admin/module/module.js:21` sets `pan-de-gaianna.finance.user` | Approver full name | **Real** |
| 5 | Operations → Inventory | Recipe approved, batch results, returns | `operations/data/handoff-store.js:21-40` writes `pan-de-gaianna.operations.handoffs.v2` | `{kind, source, destination, payload, submittedBy}` | **Mock.** Only `operations/mock-receiver` reads it. Inventory never does. |
| 6 | Operations → Manager | Cancellation review | same outbox, `destination: 'Manager'` | | **Mock** |
| 7 | Inventory → Operations | Product stock request approved | `inventory/ProductStock/ProductStock.html:457` writes `pdg.operations.productionRequests.v1` | `{id: REQ-###, sku: FG-###, qty, …}` | **Broken.** Operations never reads it. |
| 8 | Inventory → Purchasing | Low-stock alert | Purchasing reads `gis_inventory_alerts` (`shared/components/purchasing/procurement-store.js:86`) | Alert objects | **Broken.** Inventory never writes it, so Purchasing always shows its seed alerts. |
| 9 | Sales ↔ Inventory stock | POS sale | `sales/pos/pos-stock.js:6` comment: "Local demo availability adapter. Replace with the agreed Inventory service." | | **Not connected.** Sales keeps its own stock. |
| 10 | Operations ↔ Inventory ingredients | Start production | `operations/data/batch-inventory-adapter.js:19-81` | Ingredient deductions keyed by `name\|unit` | **Simulated** inside Operations |

Finance also **writes sample data into other modules' keys** (`finance/data/sample-data.js:37,72,116` write HR payroll, Purchasing branch state and Sales). Running the Finance sample reset changes HR, Purchasing and Sales data.

## Duplicated Purchasing code

`modules/purchasing/{components,data,dashboard,…}/*.js` and `shared/components/purchasing/*.js` are near-copies. **The pages load only the `shared/components/purchasing/` copy** (`modules/purchasing/*/*.html` script tags at lines 10–15). The `modules/purchasing/**/*.js` copy is dead code at runtime. Don't edit it, and don't wire it to the backend.

## Rules for the backend migration

- The storage bridge (`docs/migration-plan.md` §3) keeps every key above working unchanged, so flows 1–4 keep working across tabs and restarts.
- Flows 5–10 are broken because of **missing code on the receiving side**, not missing storage. A backend doesn't fix them by itself. See the open questions in the plan.

# Integration Guide: cross-module flows as they exist in code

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

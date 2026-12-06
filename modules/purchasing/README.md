# Purchasing Module

Assigned team: **4Bytes**

This module follows the Phase 1 frontend pattern used by Operations, with explicit HTML, CSS, and JavaScript files for each feature page; reusable sidebar, header, layout, and icon modules; one shared purchasing stylesheet scoped under `.purchasing-app`; fixture/demo data isolated in `data/`; direct, folder-named routes served through an HTTP server; and no build step or JavaScript framework dependency.

## Structure

```text
modules/purchasing/
  dashboard/
    dashboard.html
    dashboard.css
    dashboard.js
  purchase-orders/
    purchase-orders.html
    purchase-orders.css
    purchase-orders.js
  suppliers/
    suppliers.html
    suppliers.css
    suppliers.js
  reports/
    reports.html
    reports.css
    reports.js
  settings/
    settings.html
    settings.css
    settings.js
  components/
    purchasing-icons.js
    purchasing-sidebar.js
    purchasing-header.js
    purchasing-layout.js
  data/
    sample-purchasing.js
    procurement-store.js
  styles/
    purchasing.css
  README.md
```

## Open locally

From the repository root:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Open:

- `http://127.0.0.1:8765/modules/purchasing/dashboard/dashboard.html`
- `http://127.0.0.1:8765/modules/purchasing/purchase-orders/purchase-orders.html`
- `http://127.0.0.1:8765/modules/purchasing/suppliers/suppliers.html`
- `http://127.0.0.1:8765/modules/purchasing/reports/reports.html`
- `http://127.0.0.1:8765/modules/purchasing/settings/settings.html`

Use HTTP rather than opening files directly because the module uses ES Modules.

## Stage A Process

Dashboard metrics—including KPIs, status counts, supplier and ingredient totals, and the monthly received-expense chart—are based on demo records; users can manage purchase orders by creating, searching, filtering, approving, cancelling, receiving, viewing, exporting, and grouping them by status, as well as add, edit, activate, or deactivate suppliers and generate daily, weekly, monthly, history, supplier, and expense reports. Changes are saved in browser `localStorage`, and Settings supports CSV/JSON export, JSON backup restoration, and resetting demo records. Authentication, logout, server-side persistence, and live accounting or inventory integrations are not included in this phase.

## Integration contracts for other modules

Other modules should integrate through documented data contracts rather than importing Purchasing UI components or duplicating purchase calculations.

### Inventory module

When Inventory receives goods, Purchasing can supply a received purchase contract:

```text
PurchaseOrderReceipt
  purchaseOrderId: string
  supplierId: number
  receivedDate: YYYY-MM-DD
  items:
    itemName: string
    quantity: number
    unit: string
    unitCost: number
  discrepancyNotes: string
```

Inventory should treat the receipt as the event that creates stock movements. It must not mark a purchase order received itself.

### Operations module

Operations should consume approved or delivered ingredient quantities for production planning.

```text
ProcurementAvailability
  itemName: string
  quantityReceived: number
  unit: string
  expectedAvailabilityDate: YYYY-MM-DD
  purchaseOrderId: string
```

Recipe and production requirements remain owned by Operations. Purchasing should expose supply information, not production rules.

### Finance module

Finance should use only confirmed received purchase orders as procurement expense inputs.

```text
PurchaseExpense
  purchaseOrderId: string
  supplierId: number
  expenseDate: YYYY-MM-DD
  category: string
  amount: number
  status: "Received"
```

Pending, approved, and cancelled orders must not create accounting expenses.

### Sales module

Sales may read product-demand forecasts that are provided by Operations, but it should not modify supplier or purchase records directly.

### Future authentication and integration

Since Administration owns authentication and authorization across the application. In the future, it should provide central user context in place of `sampleManager` in `components/purchasing-header.js`, along with role-based permissions for purchasing actions.

The disabled Logout control should also be connected to the central authentication flow. Authenticated purchasing users should be redirected to `modules/purchasing/dashboard/dashboard.html`, while unauthorized supplier edits and purchase-order approvals should be prevented.

The sample manager profile is presentation data only and grants no permissions.

## Shared integration rules

1. Keep module-specific UI, CSS, and routes inside `modules/purchasing/`.
2. Do not overwrite or rename files owned by other modules.
3. Common styles, after team approval, should migrate only to `shared/styles/` with no duplication or override conflicts.
4. A future service may replace `procurement-store.js`, but its consumers should depend on documented records rather than browser `localStorage`.
5. Purchase totals are calculated as `quantity × unit price`.
6. Approved and pending orders are operational states; only `Received` orders contribute to confirmed procurement spend.
7. Supplier IDs must remain stable when integrating suppliers with orders and accounting records.

## Review checklist

1. Open all five purchasing pages directly and confirm navigation and active items.
2. Create a purchase order and verify it appears in the register and dashboard.
3. Approve, receive, and cancel purchase orders; confirm status and spend updates.
4. Add and edit a supplier.
5. Generate each report category and test CSV/print actions.
6. Export, reset, and restore local data.
7. Check desktop, tablet, and mobile sizing.
8. Check keyboard focus and browser console errors.

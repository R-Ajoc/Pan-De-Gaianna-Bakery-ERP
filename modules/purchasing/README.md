# Pan De Gianna Purchasing Module

Assigned team: **4Bytes**

Purchasing supports branch-scoped, on-demand **Spot Purchasing** and utility-bill Service Purchase Orders. The bakery manager turns an inventory low-stock alert, baker feedback, or manual request into a requisition; creates a PO from that requisition; sends the PO to Finance; places the order only after Finance approves; then attaches the purchase invoice or Maxim Acknowledgement Receipt and confirms receipt.

## Workflow

1. Inventory or a baker reports a branch-specific low-stock / supply need.
2. The branch manager reviews the alert and creates a requisition, or creates one manually.
3. The manager creates a Purchase Order from an open requisition. Procurement type is always `Spot Purchasing`. The manager chooses `Maxim Order` or `Local Store`, types the vendor/store name, and selects a local-store type (`Nearby Store`, `Public Market`, or `Other Local Store`) when applicable.
4. The PO is submitted to Finance with `Pending Finance` status. The order must not be placed before Finance approves it.
5. After Finance approval, the order may be placed and marked `Ordered`.
6. When goods arrive, the manager searches for the PO, attaches the invoice / Maxim Acknowledgement Receipt, and confirms receipt. Only then does the PO become `Received` and become eligible for Inventory and Finance receipt handoffs.
7. For an electricity or water bill, the manager creates a Service Purchase Order with the provider, account, billing period, due date, amount, and bill attachment. It is submitted immediately with `Pending Finance`; it does not use goods placement or receipt steps.

The initial Purchase Order Register sample data includes records in Pending Finance, Approved, Rejected, Ordered, Received, and Cancelled states to demonstrate the status display. Finance decisions are not made from the Purchasing register.

## Electricity and water Service Purchase Orders

Use **Create Service PO** in the Purchase Orders page to submit a utility bill. The bill PDF or image is attached to the record and made available from its detail view. The service order is saved in the branch Purchasing state with `procurementType: "Service Purchase Order"`, `status: "Pending Finance"`, and `financeStatus: "Pending"` for Finance review. It remains out of the goods order-placement and Inventory receipt workflow. This repository does not contain a separate Finance module.

## Manual requisition ingredient catalog

When a manager creates a requisition manually, ingredient/material names are selected from this catalog and the unit is filled in automatically. Quantities use the listed purchasing unit; use `Other / alert item` for inventory alerts or materials not in this bakery ingredient list, and enter their name and unit manually.

| Category | Selectable ingredients and units |
|---|---|
| Flours & Starches | All-purpose flour (kg), Cake flour (kg), Whole wheat flour (kg), Cornstarch (kg) |
| Sugars & Sweeteners | Light brown sugar (kg), Dark brown sugar (kg), Confectioners’ / powdered sugar (kg), Honey (kg), Glucose syrup (kg) |
| Fats & Oils | Vegetable shortening (kg), Lard (kg), Canola oil (L), Vegetable oil (L), Corn oil (L), Margarine (kg) |
| Leavening Agents & Conditioners | Baking powder (kg), Baking soda (kg), Cream of tartar (kg), Bread improver / dough conditioner (kg) |
| Dairy & Eggs | Fresh eggs (dozen), Fresh whole milk (L), Powdered skim milk (kg), Heavy whipping cream (L), Cream cheese (kg), Cheddar cheese (kg) |
| Flavorings, Seasonings & Fillings | Fine iodized salt (kg), Kosher salt (kg), Vanilla extract (mL), Cocoa powder (kg), Baking chocolate (chips or blocks) (kg), Ground cinnamon (kg), Ground nutmeg (kg), Ube halaya (kg), Jam (kg), Fruit filling (kg) |

## Pages and files

```text
modules/purchasing/
  dashboard/
  purchase-orders/
  requisitions/
  reports/
  components/
  data/
  styles/
```

Open the static pages through a local HTTP server (ES Modules require HTTP):

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Routes:

- `http://127.0.0.1:8765/modules/purchasing/dashboard/dashboard.html`
- `http://127.0.0.1:8765/modules/purchasing/requisitions/requisitions.html`
- `http://127.0.0.1:8765/modules/purchasing/purchase-orders/purchase-orders.html`
- `http://127.0.0.1:8765/modules/purchasing/reports/reports.html`

## Table pagination

The dashboard's recent PO list, requisition alert and requisition registers, PO register, and generated report tables paginate independently. Each table defaults to 10 rows per page and offers 10, 25, or 50 rows per page with Previous / Next controls. Search and status filters return the table to its first page. Report CSV downloads and printing include all matching rows, not only the visible page.

## Data Purchasing may receive

All records must include `branchId`. Purchasing must only show and process records belonging to the authenticated manager’s assigned branch.

### Inventory low-stock alert

Inventory can provide an alert when an ingredient or supply reaches its reorder threshold. Baker feedback can use the same alert envelope with `sourceType: "baker_feedback"`.

```json
{
  "id": "INV-ALERT-123",
  "branchId": "branch-001",
  "branchName": "Bakery Branch",
  "sourceType": "low_stock",
  "itemId": "item-456",
  "itemName": "Bread flour",
  "currentStock": 2,
  "reorderLevel": 5,
  "suggestedQty": 4,
  "unit": "sacks",
  "message": "Stock is below the reorder level.",
  "createdAt": "2026-12-08T08:30:00+08:00"
}
```

Alert `sourceType` values are `low_stock` and `baker_feedback`; manually created requisitions use `manual`. `itemId`, stock values, and suggested quantity may be absent when the source is baker feedback; the manager fills in the requisition details. A requisition keeps the source `id` in `alertId` to prevent creating a second requisition from the same alert.

In this frontend prototype, Inventory may publish an array of these records to the same-origin `localStorage` key `gis_inventory_alerts`; Purchasing reads it on page load and filters it by `branchId`. If the key is absent, sample alerts are shown. This is a mock handoff, not a live Inventory integration.

### Authentication / branch context

In production, the shared authentication service should supply:

```text
managerId: string
managerName: string
branchId: string
branchName: string
```

The static prototype uses `demoManager` in `data/procurement-store.js`. Its branch-specific browser-storage keys are not an authorization boundary; the server must enforce branch access and scope all API reads/writes by the authenticated user’s branch.

### Finance decision

After PO submission, Finance should return a decision event:

```json
{
  "purchaseOrderId": "PO-2026-001",
  "branchId": "branch-001",
  "decision": "Approved",
  "decidedBy": "finance-user-123",
  "decidedAt": "2026-12-08T09:00:00+08:00",
  "note": ""
}
```

`decision` is `Approved` or `Rejected`. Purchasing must not expose the order-placement action until an `Approved` decision is recorded.

## Purchasing data schema

The following TypeScript-style schema describes the Purchasing module's internal records. `branchId` is required on all operational records and is the scope key for storage and authorization. The current demo branch is named **Pan De Gianna Bakery**.

```ts
type ISODate = string;      // YYYY-MM-DD
type ISODateTime = string;  // ISO 8601 timestamp

type AlertSource = "low_stock" | "baker_feedback";
type RequisitionSource = AlertSource | "manual";

interface PurchasingAlert {
  id: string;
  branchId: string;
  branchName: string;
  sourceType: AlertSource;
  itemId?: string;
  itemName: string;
  currentStock?: number | null;
  reorderLevel?: number | null;
  suggestedQty?: number | null;
  unit?: string;
  message?: string;
  createdAt?: ISODateTime;
}

interface RequisitionItem {
  itemId?: string;
  name: string;
  qty: number;
  unit: string;
}

interface Requisition {
  id: string;
  branchId: string;
  branchName: string;
  requestedBy: string;
  sourceType: RequisitionSource;
  sourceLabel: string;
  alertId: string;          // Empty for a manually entered request.
  reason: string;
  items: RequisitionItem[];
  status: "Open" | "PO Created";
  createdAt: ISODateTime;
  poId?: string;
}

type VendorType = "Maxim Order" | "Local Store" | "Utility Provider";
type LocalStoreCategory = "Nearby Store" | "Public Market" | "Other Local Store";
type PurchaseOrderStatus =
  | "Pending Finance"
  | "Approved"
  | "Rejected"
  | "Ordered"
  | "Received"
  | "Cancelled";

interface PurchaseOrderItem {
  itemId?: string;
  name: string;
  qty: number;
  unit: string;
  price: number;             // Unit price in PHP.
}

interface PurchaseInvoiceAttachment {
  fileName: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
  dataUrl: string;           // Prototype only; production should use a document ID.
  attachedAt: ISODateTime;
  attachedBy: string;        // Manager ID.
}

interface PurchaseOrder {
  id: string;
  branchId: string;
  branchName: string;
  requisitionId: string;
  requestedBy?: string;      // Absent on migrated historical records.
  sourceType?: RequisitionSource;
  sourceReference?: string;  // Alert / feedback ID, when present.
  procurementType: "Spot Purchasing" | "Service Purchase Order";
  vendorType: VendorType;
  vendorCategory: LocalStoreCategory | ""; // Empty for Maxim Order.
  vendorName: string;
  serviceType?: "Electricity" | "Water";
  accountNumber?: string;
  billingPeriod?: string;   // YYYY-MM
  dueDate?: ISODate;
  date: ISODate;
  expected?: ISODate | "";
  status: PurchaseOrderStatus;
  financeStatus?: "Pending" | "Approved" | "Rejected";
  financeSubmittedAt?: ISODateTime;
  financeDecisionAt?: ISODateTime;
  financeDecisionBy?: string;
  placedAt?: ISODateTime;
  items: PurchaseOrderItem[];
  notes?: string;
  received?: ISODate;
  invoice?: PurchaseInvoiceAttachment | null;
  discrepancyNotes?: string;
}

interface BranchPurchasingState {
  orders: PurchaseOrder[];
  requisitions: Requisition[];
}
```

In the prototype, `BranchPurchasingState` is stored under `gis_purchasing_<branchId>`. The external inventory alert source uses the separate `gis_inventory_alerts` array described above. Integration payloads below use descriptive API field names such as `itemName`, `quantity`, and `unitCost`; map the internal `name`, `qty`, and `price` fields when publishing them.

## Data Purchasing may pass to other modules

### To Finance: PO confirmation request

Send a PO when its requisition is converted and before the manager places the order:

```text
PurchaseOrderFinanceRequest
  purchaseOrderId: string
  requisitionId: string
  branchId: string
  branchName: string
  requestedBy: string
  procurementType: "Spot Purchasing"
  vendorType: "Maxim Order" | "Local Store"
  vendorCategory: "Nearby Store" | "Public Market" | "Other Local Store" | null
  vendorName: string
  orderDate: YYYY-MM-DD
  expectedDeliveryDate: YYYY-MM-DD | null
  items: [{ itemId?: string, itemName: string, quantity: number, unit: string, unitCost: number }]
  totalAmount: number
  currency: "PHP"
  notes: string
  status: "Pending Finance"
```

### To Finance: utility Service Purchase Order

Submit an electricity or water bill immediately for Finance review:

```text
ServicePurchaseOrderFinanceRequest
  purchaseOrderId: string
  branchId: string
  branchName: string
  requestedBy: string
  procurementType: "Service Purchase Order"
  serviceType: "Electricity" | "Water"
  provider: string
  accountNumber: string
  billingPeriod: YYYY-MM
  dueDate: YYYY-MM-DD
  totalAmount: number
  currency: "PHP"
  bill: { fileName: string, mimeType: string, dataUrl: string }
  notes: string
  status: "Pending Finance"
```

### To Inventory: confirmed receipt

Only emit after the manager confirms receipt with the required invoice attached:

```text
PurchaseOrderReceipt
  purchaseOrderId: string
  requisitionId: string
  branchId: string
  receivedDate: YYYY-MM-DD
  items: [{ itemId?: string, itemName: string, quantityReceived: number, unit: string }]
  discrepancyNotes: string
  invoice: { documentId?: string, fileName: string, mimeType: string }
```

Inventory owns stock movements and on-hand balances. A PO that is pending Finance, approved but not placed, ordered, rejected, or cancelled must not create stock.

### To Finance: confirmed purchase expense

After receipt confirmation, Finance may consume:

```text
PurchaseExpense
  purchaseOrderId: string
  requisitionId: string
  branchId: string
  vendorName: string
  expenseDate: YYYY-MM-DD
  currency: "PHP"
  items: [{ itemName: string, quantity: number, unit: string, unitCost: number, lineTotal: number }]
  totalAmount: number
  invoice: { documentId?: string, fileName: string, mimeType: string }
  status: "Received"
```

The purchase invoice should be stored in a document service in production. The prototype keeps the selected PDF/image data in browser storage (maximum 2 MB per file) and is not suitable for durable or shared document storage.

## Prototype persistence and limitations

- Purchase orders and requisitions are saved together in one branch-namespaced `localStorage` state key. Records include a `branchId`; the current static `demoManager` has one fixed demo branch.
- Inventory alert input uses `gis_inventory_alerts` as described above.
- Finance decisions are not integrated into the Purchasing register. There is no live Finance, Inventory, baker-feedback, or authentication integration.
- Supplier master/list management is removed. Vendor names are entered on each PO and are not maintained as a Purchasing supplier registry.
- PO procurement type is always `Spot Purchasing`; scheduled bulk ordering is not supported in this workflow.
- New receipt confirmation requires a PDF, JPEG, PNG, or WebP invoice / acknowledgement receipt.
- The bundled and migrated historical `Received` demo records predate the invoice gate and may not have an attachment; every new transition to `Received` requires one.
- Existing legacy demo PO data under `gis_orders` is migrated into the current branch format on first load. The old supplier list is used only to label those historical records during migration; it is not shown or maintained.
- Browser storage is for demonstration only. Production requires authenticated APIs, server-side branch authorization, durable persistence, and explicit Finance / Inventory integrations.

## Review checklist

1. Open the five routes above and verify Purchasing navigation.
2. Create a requisition from a low-stock or baker-feedback alert; confirm the alert is linked and not offered a second time.
3. Create a manual requisition with multiple catalog ingredients; verify the unit is set for each ingredient and custom alert items can still be entered.
4. Create a PO from an open requisition; verify the fixed procurement type, manual vendor field, and Local Store subtypes.
5. Verify the sample register displays the available statuses and that Finance decisions cannot be recorded from the Purchasing page.
6. Confirm receipt cannot be completed without an accepted invoice file, then verify the PO becomes `Received`.
7. Check dashboard, reports, report CSV downloads, and branch-scoped storage.
8. Verify table pagination, page-size changes, filtered results, and full report exports.
9. Create electricity and water Service Purchase Orders; verify the bill is attached, each order enters `Pending Finance`, and goods-only placement / receipt actions are not offered.

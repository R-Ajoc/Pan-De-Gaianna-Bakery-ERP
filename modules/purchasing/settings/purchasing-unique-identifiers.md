# Purchasing Module - Unique Identifiers

These identifiers follow the Purchasing prototype's existing record IDs. `YYYY`
is the four-digit creation year and `NNN` is a zero-padded, sequential number
within that record group.

## Identifier formats

| ID format | Group / meaning | Module feature | Used in |
|---|---|---|---|
| `REQ-YYYY-NNN` | Purchase requisition created from a low-stock alert, baker feedback, or a manual request | Requisitions | Requisition register and details; purchase-order creation; PO-to-requisition reference |
| `PO-YYYY-NNN` | Purchase order created from an open requisition | Purchase Orders | PO register and details; Finance approval handoff; order placement; receipt confirmation; Inventory and Finance receipt handoffs |
| `SPO-YYYY-NNN` | Service Purchase Order for an electricity or water bill | Purchase Orders | PO register and details; Finance approval handoff |

The requisition, purchase-order, and service-purchase-order groups have independent sequences. In the
prototype, the year and next sequence number are generated when a record is
created. IDs are scoped to a branch and record group in the current prototype;
production storage should enforce uniqueness across branches as well.

## Cross-module source references

Purchasing keeps the source record ID when a requisition is created from an
external alert. These IDs identify records owned by other modules; Purchasing
does not generate or rename them.

| Example source ID | Owning group / module | Purchasing use |
|---|---|---|
| `INV-ALERT-DEMO-001` | Inventory low-stock alert | Link the requisition to the alert and prevent creating another requisition from it |
| `BAKER-FEEDBACK-DEMO-001` | Baker feedback / Operations | Link the requisition to the feedback that prompted it |

## Mock data examples

### Requisitions (`REQ`)

| Requisition ID | Source | Item requested | Status | Linked PO |
|---|---|---|---|---|
| `REQ-2026-001` | Low-stock alert `INV-ALERT-DEMO-001` | Bread flour, 4 sacks | PO Created | `PO-2026-001` |
| `REQ-2026-002` | Manual request | Cooking oil, 10 liters | PO Created | `PO-2026-002` |
| `REQ-2026-003` | Baker feedback `BAKER-FEEDBACK-DEMO-001` | Margarine, 3 kg | Open | — |

### Purchase orders (`PO`)

| Purchase Order ID | Requisition | Vendor | Status |
|---|---|---|---|
| `PO-2026-001` | `REQ-2026-001` | Cebu Baking Supplies (Maxim Order) | Received |
| `PO-2026-002` | `REQ-2026-002` | Carbon Public Market Stall 14 (Local Store) | Pending Finance |

The `PO-2026-001` and `PO-2026-002` examples match the bundled Purchasing
sample records. A requisition can have a PO reference after conversion; the
source alert ID remains a separate cross-module reference.

### Service purchase orders (`SPO`)

Service Purchase Orders use a separate sequence because they are utility bills
submitted directly to Finance and are not created from requisitions.

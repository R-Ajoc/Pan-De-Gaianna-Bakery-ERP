# Purchasing Module IPO Workflow

**IPO** means **Input – Process – Output**. This document describes the Purchasing
module only. Inventory, baker feedback, Finance, and other modules are named
only where they provide input to Purchasing or receive a Purchasing handoff.

## 1. Requisition intake

| Input | Process in Purchasing | Output |
|---|---|---|
| Branch-scoped Inventory low-stock alert, baker feedback, or manager-entered request; item names, quantities, units, and reason | Manager reviews the need, selects or enters the requested items, and creates a requisition. Purchasing checks the source alert reference to avoid creating another requisition from the same alert. | Requisition with a `REQ-YYYY-NNN` ID, branch, requester, source, items, reason, and `Open` status. |

## 2. Spot Purchase Order

| Input | Process in Purchasing | Output |
|---|---|---|
| Open requisition; vendor type (`Maxim Order` or `Local Store`); vendor name; applicable local-store category; order items, quantities, units, unit prices, and expected delivery date | Manager creates a PO from the open requisition. Purchasing calculates the total, associates the PO with the requisition, changes the requisition to `PO Created`, and sets the PO to `Pending Finance`. | Purchase Order with a `PO-YYYY-NNN` ID, line items and total, requisition reference, branch, vendor details, and `Pending Finance` status for Finance review. |

## 3. Finance decision boundary

| Input | Process in Purchasing | Output |
|---|---|---|
| Finance decision for the submitted PO: `Approved` or `Rejected`, with the decision maker and timestamp | Purchasing must wait for Finance before the order is placed. An approved PO may proceed to placement; a rejected PO must not be placed. | Updated PO status and Finance decision details: `Approved` or `Rejected`. |

**Prototype limitation:** The Purchase Order Register does not record Finance
decisions. Finance approval/rejection is an external handoff; there is no live
Finance integration in this repository. The register includes sample records in
multiple statuses to demonstrate their display.

## 4. Order placement and receipt

| Input | Process in Purchasing | Output |
|---|---|---|
| Finance-approved PO and order placement confirmation | Manager marks the approved goods PO as placed. Purchasing records the placement time and changes the status to `Ordered`. | PO with `Ordered` status and placement timestamp. |
| Ordered PO; received date; purchase invoice or Maxim Acknowledgement Receipt (PDF, JPEG, PNG, or WebP; up to 2 MB in the browser prototype); optional discrepancy notes | Manager attaches the invoice/receipt and confirms receipt. Purchasing records the attachment and receipt details, then changes the status to `Received`. | Received PO and receipt data prepared for Inventory and Finance handoffs. |

The receipt handoff can include the PO and requisition IDs, branch, received
date, quantities received, discrepancy notes, and invoice metadata. It is an
integration contract only; this prototype does not provide a live Inventory or
Finance handoff.

## 5. Service Purchase Order

| Input | Process in Purchasing | Output |
|---|---|---|
| Electricity or water bill; provider; account number; billing period; due date; positive amount; bill attachment; optional notes | Manager submits a Service Purchase Order directly to Finance. Purchasing validates required values and the attachment type and size, saves the bill, and does not create a requisition or use goods placement/receipt steps. | Service PO with an `SPO-YYYY-NNN` ID, utility and billing details, bill attachment, and `Pending Finance` status. |

## 6. Status and register outputs

| PO status | Meaning in the workflow | Purchasing register behavior |
|---|---|---|
| `Pending Finance` | Submitted and waiting for Finance | Displays as pending; cannot be placed. |
| `Approved` | Finance approved the PO | Goods PO may be marked as placed. |
| `Rejected` | Finance rejected the PO | Not eligible for placement. |
| `Ordered` | Approved goods PO has been placed | May be confirmed received with the required receipt attachment. |
| `Received` | Goods receipt has been confirmed | Receipt information is ready for downstream handoff. |
| `Cancelled` | PO was cancelled | Retained as a cancelled record. |

The register, dashboard, and reports use branch-scoped Purchasing records.
Search, status filtering, pagination, and report exports present or summarize
those records; they do not make Finance decisions.

## Data handling and controls

- Every operational record is associated with a `branchId`; Purchasing displays
  and processes records for the manager's assigned branch.
- Requisition, PO, and Service PO IDs use separate `REQ`, `PO`, and `SPO`
  sequences.
- A goods PO must be approved before placement and must have an invoice or
  acknowledgement receipt before it can become `Received`.
- Service POs are submitted directly for Finance review and do not enter the
  goods ordering or inventory receipt path.
- The prototype stores Purchasing data in branch-namespaced browser
  `localStorage`. This is demo persistence, not a production authorization or
  durable storage boundary.

# Sales Module

**Group:** 4 Marias  
**Project:** Pan de Gianna Bakery ERP, academic functional frontend prototype

## Overview

Sales provides a cashier dashboard, walk-in POS workflow, and pre-order/deposit workflow. The cashier can validate a cart, accept cash, save a completed sale with associated payment and local demo stock movements, record a future bakery pre-order with a cash deposit, and view/print sale receipts or pre-order acknowledgments.

## Requirements and technology

The prototype is desktop-first and uses browser-native HTML, CSS, and JavaScript ES modules. It has no backend, framework, build step, or package dependency. Each Sales page loads scoped styles and relative module imports. Keep the local catalog and stock values identified as demo fixtures until agreed integration services are available.

## Current features

- Shared Pan de Gianna Bakery sidebar, header, breadcrumbs, demo cashier identity, and active navigation.
- Cashier dashboard with Asia/Manila business date, dynamically derived summary cards, recent transactions, and upcoming pickups.
- Quick links to Point of Sale and Pre-orders.
- Functional POS product search, category filtering, one-page category-sectioned catalog, unit-aware stock display, cart editing, centavo totals, and pre-payment validation.
- POS stock alerts that list low/out-of-stock products and identify the affected Sales → Point of Sale workflow; values remain local demo stock.
- Low-stock replenishment requests that require manager approval before Operations can release product to Sales.
- Sales notifications for manager decisions and Operations product releases; released quantities update local POS stock.
- Cash-only walk-in checkout with payment/change validation and a single-write Sales data update.
- Historical receipt generation, search, viewing, print, and reprint for walk-in sales and pre-order deposits.
- Pre-order customer and pickup validation, configurable provisional minimum deposit, cash change/balance calculation, one-write confirmation, history filters, and saved acknowledgment rendering.
- Pre-order Confirmed → Ready → Collected lifecycle, pickup balance payment, final receipt, and stock validation with a single saved Sales update.
- Dashboard reporting from completed transaction records.
- Validated, replaceable Sales storage boundary at `pan-de-gaianna.sales.v1`.
- Integer-centavo currency data and Philippine Peso display formatting.

## Folder structure

```text
modules/sales/
├── README.md
├── DEVELOPMENT-LOG.md
├── components/                 # Reusable sidebar, header, layout, and SVG icons
├── styles/sales.css            # Sales-scoped design tokens and shell styles
├── dashboard/                  # Cashier dashboard HTML, CSS, and rendering
├── pos/                        # POS page, cart/payment models, and payment tests
├── pre-orders/                 # Pre-order management page, model, and tests
├── receipts/                   # Receipt history, walk-in and pre-order renderers
└── data/                       # Demo catalog, models, LocalStorage adapter, and checkout services
```

## Run locally

From the repository root, start VS Code Live Server and open the Dashboard:

`modules/sales/dashboard/dashboard.html`

Or serve the repository root with any static HTTP server and visit:

`http://localhost:<port>/modules/sales/dashboard/dashboard.html`

Use HTTP rather than opening the HTML as a `file://` URL so browser ES modules load correctly.

The cashier POS, pre-order manager, and receipt history are available at `modules/sales/pos/pos.html`, `modules/sales/pre-orders/pre-orders.html`, and `modules/sales/receipts/receipts.html`.

## Demo identity, catalog, and persistence

The visible profile is **Mia Santos (Demo)**. The active catalog contains exactly 20 sellable entries transcribed from the authorized Updated Pricelist: Choco lanay, Crinkles, Donut, Polvoron, Shakoy, Pan burikat, Choco german, Ensaymada, Kingroll, Papaya, Raisin bread, Star bread, Banana cake per slice, Torta, Cinamon, Pan de leche, Sliced bread, Banana cake whole cake, Softdrinks, and Water bottle. Names, five categories, packaging and centavo prices are represented in `data/sales-seed.js`; demo quantities are in matching pieces, packs, slices, loaves, cakes, or bottles. The PDF does not set quantity values, so none of these fixtures represent verified bakery inventory. The prior 53 inactive product identities remain in a historical-only catalog so old stock movements and pending orders can be resolved without offering those products for new orders. Ensaymada keeps PRD-003 and its existing recipe reference; Choco german keeps PRD-016 as a case-only spelling correction. New entries have unique IDs and no invented recipe mappings. All operational collections start empty in a new browser profile; existing browser records are not reset.

`data/sales-store.js` reads and writes only `pan-de-gaianna.sales.v1`, with version 1 and `transactions`, `preOrders`, `payments`, and `stockMovements` arrays. The store validates loaded data and does not overwrite unreadable or invalid saved content. Browser storage is local to the browser profile and origin, is not shared across users/devices, and is not a database or backup. Storage failures are reported. The adapter is the replacement boundary for a later shared ERP service.

### POS catalog, stock, cart, and validation

POS and pre-orders both retrieve the same active catalog through `getSalesCatalog()`; both show all products on one page, grouped beneath **Sweet Treats & Snacks**, **Specialty Breads & Packs**, **Premium Pastries**, **Loaves & Whole Cakes**, and **Beverages**. Each category section shows its product count and boxed product cards with the official unit and price, product ID, local demo stock, availability indicator, illustration, and action. Search and category filters remain available. Product cards use local bakery and beverage illustrations, not product photos. `pos/pos-stock.js` is the replaceable local Inventory boundary. It starts with each active product's initial demo stock and applies recognized Sales stock movement records (`direction: in|out`, positive whole `quantity`) when present. Historical movement IDs are tracked against the inactive archive and cannot make retired products sellable. The demo low-stock threshold is 10 sellable units or fewer, with zero reported as Out of Stock. These quantities are only local fixtures and movement projections, not verified live Inventory stock. Malformed saved Sales data, unreadable storage, unknown movements, negative availability, or invalid catalog entries block the catalog and payment preparation instead of inventing availability.

`pos/pos-model.js` owns case-insensitive search/category matching, integer quantity validation, centavo subtotal calculation, and reusable pre-payment cart validation. Cart quantities must be positive safe whole numbers and cannot exceed freshly read availability. Increasing from 1 adds one; decreasing from 1 removes that line. Remove deletes a single line. Clear Cart asks for confirmation before discarding a nonempty cart. Filtering the catalog does not affect the cart. The cart exists only in page memory and is discarded on navigation/reload; it does not create a transaction/payment/receipt/stock movement and does not alter dashboard metrics.

Product availability is refreshed from the Sales store whenever a cart is changed, before opening payment, and immediately before checkout. A stock change that makes a line unavailable blocks checkout until the quantity is reduced or the line is removed. A changed price updates the cart, clears cash entry for review, and requires a renewed confirmation.

### Payment, checkout, transactions, and stock

Cash is the only implemented payment method. This is a temporary prototype assumption, not approved bakery policy. Cash amounts are parsed as integer centavos (at most two decimal places); insufficient, malformed, negative, nonfinite, or unsafe amounts are rejected. Change equals cash tendered minus sale total. The payment record's `amountAppliedCentavos` equals the sale total; cash tendered and change are separate fields, so change is not sales revenue.

`data/sales-checkout.js` re-reads the Sales catalog and stock, validates product sellability, current price, quantity, and cash, then prepares one completed walk-in transaction, one cash payment, and one outbound stock movement per cart line. It adds all records to a cloned Sales state and persists that envelope with one `localStorage.setItem` through `saveSalesData`. A write error does not update the in-memory store, clear the cart, or display success. A generated checkout ID plus a persisted request fingerprint makes retry of an already saved checkout idempotent; generated transaction/payment/movement IDs and transaction/payment/receipt references use secure random tokens and are checked against existing IDs/references.

Transaction records retain product name/ID/recipe/unit snapshots, unit price and line subtotal in centavos, quantity, item count, business date (`Asia/Manila`), ISO completion time, cashier ID/name, total, payment reference, and receipt reference. Payment records retain the cash method/status, transaction reference, amount applied, cash tendered, change, paid time, and cashier. Stock movement records retain product ID, outbound direction, quantity, walk-in sale movement type, transaction reference, time, and cashier. The stock adapter derives current demo availability from catalog initial quantities plus those movements; it does not also decrement initial quantities. Earlier transactions keep their original name and price snapshots. Historical pending orders can only be collected against the same archived product ID's demo quantity and their saved agreed price; no substitute or repricing occurs. This remains a prototype stock check, not confirmation of real stock or production capacity.

The version 1 completed walk-in record shape is summarized below (all monetary fields are integer centavos):

- `transactions[]`: `id`, `reference`, `checkoutId`, `requestFingerprint`, `type: "walk-in-sale"`, `status: "completed"`, `createdAt`, `businessDate`, `cashier: { id, displayName }`, `items[]`, `itemCount`, `subtotalCentavos`, `totalCentavos`, `paymentReference`, and `receiptReference`.
- Each transaction `items[]` line: `productId`, `productName`, `recipeReference` (or `null`), `unitPriceCentavos`, `quantity`, and `lineSubtotalCentavos`.
- `payments[]`: `id`, `reference`, `transactionReference`, `method: "cash"`, `status: "paid"`, `amountAppliedCentavos`, `cashTenderedCentavos`, `changeCentavos`, `paidAt`, and cashier snapshot.
- `stockMovements[]`: `id`, `productId`, `quantity`, `direction: "out"`, `movementType: "walk-in-sale"`, `transactionReference`, `occurredAt`, and cashier snapshot.

Older transaction entries without `checkoutId` remain accepted by the version 1 reader; new checkout entries receive the full schema above. Prompt #05 adds a backward-compatible pre-order and deposit-payment extension to the same version 1 collections.

There is no separate receipt collection: receipt history is a projection of saved completed transactions with a receipt reference, joined to the associated payment. This keeps the receipt's historical prices and names tied to the original sale. Viewing/printing does not write or duplicate records. The print view is formatted for a narrow receipt and labeled as a demo receipt, not a tax invoice; no address, TIN, or registration details are invented.

`localStorage.setItem` provides one single-key write for the related sale records, not database-grade transactions. Simultaneous checkout from multiple tabs can race and overwrite a newer state; the prototype does not claim multi-tab concurrency protection or remote backup. The cashier identity and cash-only payment policy are demo assumptions.

The cashier dashboard's Sales history is read-only and can be filtered by a selected Manila business date, Monday-to-Sunday week, calendar month, or calendar year. Monthly and yearly ranges use the selected date as an anchor. It shows completed transaction details and the total sales/count for that period; the dashboard overview cards continue to show today's metrics. Dashboard transaction history, receipt history, and pre-order history use ten records per page with previous/next controls; changing a history filter returns to page one.

Run all Sales model, checkout, payment, stock adapter, receipt, pagination, and period history tests from the repository root:

```powershell
node --test modules/sales/data/sales-catalog.test.mjs modules/sales/pos/pos-model.test.mjs modules/sales/pos/payment-model.test.mjs modules/sales/data/sales-checkout.test.mjs modules/sales/data/sales-fulfillment.test.mjs modules/sales/pre-orders/pre-order-model.test.mjs modules/sales/dashboard/pickup-calendar-model.test.mjs modules/sales/dashboard/sales-history-model.test.mjs modules/sales/receipts/receipt-model.test.mjs modules/sales/components/pagination.test.mjs modules/sales/components/product-icons.test.mjs
```

Transactions hold `reference`, ISO `createdAt`, integer `totalCentavos`, `status`, and optionally `itemCount`. Pre-orders may hold `reference`, `customerName`, ISO `pickupAt`, `remainingBalanceCentavos`, and `status`. The dashboard's overview counts only completed transactions on today's Asia/Manila business date, sums their integer-centavo totals, counts confirmed pre-orders awaiting readiness, and counts ready, uncollected pre-orders separately. Its read-only history view can inspect completed sales by day, week, month, or year. Completed and cancelled/collected orders do not appear in upcoming pickups.

## Pre-orders and cash deposits (Prompt #05)

The Pre-orders page records customer requests, future pickup schedules, product snapshots, and one cash deposit. It uses the existing `pan-de-gaianna.sales.v1` envelope and current catalog boundary. New `preOrders[]` records carry an ID/reference, request ID and fingerprint, structured `customer: { firstName, lastName, middleInitial, contactNumber }`, separate order notes, creation timestamp and Manila business date, pickup timestamp/date/time, demo cashier snapshot, item name/price/recipe snapshots, item count/total in centavos, deposit percentage and required minimum snapshots, amount paid, remaining balance, associated payment/acknowledgment references, and `confirmed`/`pending` lifecycle status. `payments[]` gains a `purpose: "pre-order-deposit"` cash record associated by `preOrderReference`; the deposit payment is separate from walk-in completed transactions and is not counted as sales revenue.

First and last names are converted to uppercase as typed/pasted and normalized again before confirmation; surrounding whitespace is trimmed, repeated internal whitespace is collapsed, and each is limited to 60 characters. Compound names, hyphens, apostrophes, and accented characters are retained. Middle Initial is optional, uppercased as entered and at validation, and stored without a period. Order Notes are uppercased at input and at validation while preserving spaces, punctuation, and line breaks; they are limited to 500 characters. New pre-order contact number input is capped at 11 characters and must contain exactly 11 digits beginning with `09`; formatting characters and `+63` are rejected. `data/customer-model.js` formats full names consistently for history, details, dashboard pickups, acknowledgments, receipt search, and customer search. Earlier flat `customerName` records, previously stored `+63` contacts, and Prompt #05.1 mixed-case customer snapshots remain readable and unchanged without guessing how a full name should be split. These customer details are browser-local prototype data and are not suitable for secure production storage.

Pickup date and time are selected through a calendar-style date picker and 12-hour hour/minute/AM-PM controls. The calendar shares the dashboard's month grid/date utilities, defaults to the current Asia/Manila month, disables past days, and requires an explicit date click. The picker converts the chosen time to 24-hour form and validates a future timestamp interpreted in `Asia/Manila` (UTC+08:00), including same-day time checks. No opening hours, lead time, holiday schedule, or order capacity is assumed. Scheduling a pickup does not verify production availability or guarantee fulfillment.

`PREORDER_DEPOSIT_PERCENT` centralizes the provisional 50% minimum deposit. It is not an approved bakery policy and is not adjustable per cashier/order. Fractional-centavo requirements round up. Applied deposit may be from that minimum through the order total. Cash tendered must cover the deposit; change is cash less deposit, and remaining balance is total less deposit. Fully prepaid orders remain confirmed and unfulfilled until pickup is completed.

`data/sales-preorder.js` refreshes the current valid Sales/catalog snapshot immediately before confirmation, revalidates customer, future pickup, sellable catalog membership, prices, quantities, totals, and cash, then prepares the pre-order and payment before one `saveSalesData` write. Secure random IDs and references are collision checked. A request ID plus canonical fingerprint makes identical retry idempotent and conflicting reuse fail. Write failure leaves the browser draft available and adds no partial record. LocalStorage single-key writes do not provide database-grade transactions or multi-tab concurrency guarantees.

The create-order catalog is retrieved from the existing Sales catalog/availability adapter and rendered as searchable local product cards with combined category filters. Current stock quantity and status are informational; zero-stock sellable items and quantities above today's stock can still be ordered as future demand. Editable positive whole-number line quantities, duplicate additions, removal, and confirmed clear-order action update safe centavo totals. No stock reservation/deduction occurs at confirmation. Pre-order acknowledgments are projections of saved pre-order/payment snapshots, without a separate receipt collection. They are available from the success view and unified Receipts history, searchable by acknowledgment/pre-order/payment reference, formatted customer name, or contact. Printing/viewing does not write records. They are demo deposit acknowledgments, not official tax invoices. The dashboard's monthly pickup calendar uses saved pre-orders and Asia/Manila business dates, distinguishes confirmed/ready counts, excludes collected/cancelled/completed records, and opens selected saved details. Dashboard sales metrics include completed transactions only; a pre-order contributes once when collected. Product and cashier data remain demo fixtures, and live ERP integrations are pending.

Additional tests:

```powershell
node --test modules/sales/pre-orders/pre-order-model.test.mjs
```

The test uses isolated in-memory LocalStorage and fictional customer data; it does not read or modify browser storage.

Prompt #05.2 adds actual uppercase normalization at both input and model/service boundaries, preserving note whitespace and line breaks and preserving all historical records as stored. The date picker retains its selected date while its displayed month/year changes; the hour/minute/AM-PM selector requires all components and correctly handles midnight/noon. The standard full test command above includes uppercase, date-selection, calendar, time conversion, historical snapshot, and legacy-data tests.

## Pickup fulfillment (Prompt #06)

The Pre-orders detail view offers **Mark Ready** for a confirmed order and **Collect & Complete** for a ready order. Mark Ready is currently a manual Sales action using the demo cashier identity; it does not claim that Operations approved production readiness. Business owners must confirm who may declare an order ready and the conditions for doing so.

Collection reloads the Sales snapshot and validates every ordered product against the current sellable catalog and the replaceable local Inventory adapter before processing any payment. If any product is unavailable or the remaining cash balance is insufficient, collection stops without saving a payment, completed sale, or stock movement. The order's original item names and unit prices are retained. The final update sets the order to Collected, completes exactly one sale for the full historical order total, adds one balance payment only when a balance is due, and records one outbound movement per product. These records and the order state are prepared together and persisted with one `localStorage.setItem` to the Sales data key. A fully prepaid pickup creates no zero-value payment. Repeated collection is rejected after the saved Collected state is observed.

Completed pickups appear once in dashboard sales metrics and in Receipts as **Pre-order fulfillment**. The final receipt shows the original deposit and any balance paid at pickup; the earlier deposit acknowledgment remains available. The Sales store is still a browser-local prototype, so a single-key write is not a database transaction and does not protect concurrent updates from multiple tabs.

No active Inventory, Finance, or cross-module API contract is present in this repository (`modules/inventory` and `modules/finance` contain no module implementation). Stock labels and availability are local demo values, not live Inventory notifications. Receipt printing/viewing remains in Sales and is not sent to Operations. The leaders' requested Finance handoff is automatic daily at 9:00 PM plus a manual submission option for daily, weekly, or monthly totals; it is not implemented yet because there is no Finance receiver/API or backend scheduler, and Sales must not claim that a transfer occurred. A live handoff needs module-owner agreement on product IDs, stock validation/issuance, readiness authority, payment records, permissions, and persistence before replacing the local adapters. In particular, policy decisions about deposits, refunds/cancellations, pickup hours, and readiness are not assumed by this implementation.

Focused fulfillment tests:

```powershell
node --test modules/sales/data/sales-fulfillment.test.mjs modules/sales/pre-orders/pre-order-model.test.mjs modules/sales/receipts/receipt-model.test.mjs
```

## Future integration boundaries

The Sales ↔ Operations replenishment flow is a local-browser prototype, not a live multi-user integration. It uses `pan-de-gaianna.integration.sales-replenishment.v1` for the request/response queue and records Operations releases as inbound movements in the Sales store. Proposed production responsibilities remain subject to shared contracts and authorization decisions:

| Module / group | Sales boundary |
| --- | --- |
| Admin — Code Blooded | Cashier identity, permissions, product catalog, approved prices, and restricted-action authorization. |
| Inventory — CyberSquad | Finished-product sellable availability, pre-sale stock validation, checkout stock issuance, and future pre-order reservation/fulfillment. |
| Operations — Code & Commerce | Confirmed pre-order demand, product-to-recipe mapping, required quantities/pickup dates, production readiness, and the demo replenishment handoff. |
| Finance — Squadra 4 | Completed sales and payments, pre-order deposits and balance payments, receipt references, and duplicate-record prevention. |
| Purchasing — 4 Bytes | Sales demand passed through Operations and Inventory; Sales does not write purchasing or supplier records. |
| HR — Majorians | Cashier identity and future shift/register-session references through appropriate shared services. |

The demo handoff does not modify Operations planning records. Manager decisions are not permission-protected, and browser storage is shared only within the same browser profile and origin; it does not notify users on other devices. Product, stock, and cashier values remain local demo data.

## Pending features and limitations

- Approved bakery policies, real Operations readiness confirmation, and live Inventory/Finance integration contracts.
- Real manager authentication/authorization, shared catalog, live inventory, backend persistence, and cross-device notifications.
- Dashboard has meaningful empty states until real local Sales records exist; the prototype foundation does not seed transactions or pre-orders.
- Cart drafts are intentionally not persisted. A completed local demo sale is persisted in the browser's Sales key.
- Cash-only behavior is an unapproved prototype assumption; no external payment gateway or alternative tender is supported.
- Local stock movements are simulated Sales records, not Inventory issuance. Multi-tab concurrent checkout is not protected.
- Receipts are demo documents only and are not representations of official tax invoices or regulated receipts.
- Google Fonts are requested by CSS; local sans-serif fallbacks are used when unavailable.

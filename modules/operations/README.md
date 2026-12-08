# Operations Module — Baker Prototype

## Current revision: Baker recipes and Manager decisions

This section supersedes the historical workflow notes below. Admin owns system administration; Managers own bakery planning, recipe approval and cancellation decisions. Baker Planning stays read-only. The Baker can create/edit recipe drafts, save them and submit them to the Manager. The separate mock receiving desk simulates Manager approval/rejection; it is not a real Manager application or an authorization service.

Recipe workflow: Draft → Awaiting Manager approval → Approved or Rejected. Pending revisions lock editing. An approved formula stays available to production while a new Baker revision is being reviewed. Confirmed plans and existing batches retain formula snapshots. Rejected recipes show the Manager reason and can be edited/resubmitted. Saved proposals are not automatically authorized for production.

Creating a recipe creates its product. The Create recipe form asks only for the **Recipe name** (plus yield, unit, ingredients and method); there is no product picker. The name must not match any existing recipe or catalog product (case and spacing ignored), new recipes are filed under "Additional recipes", and an existing recipe's name is locked because it is the product name. A draft has no product ID. When the Manager approves a new recipe, `reviewRecipeSubmission` assigns the next `PRDCT-###` ID, stores the product with the recipe workflow data, links it to the recipe and sends one `new-product` submission to Inventory through the mock outbox. Rejection creates nothing; approving a revision of an existing recipe keeps its current product.

Handoff points for other teams: Inventory receives `new-product` submissions sent by the approving Manager (`submittedBy: 'Manager'`; payload `{branchId, recipeReference, approvedBy, approvedAt, product}`, with `product.categoryId` set to `additional` and `sellingUnit`/`price` left `null` for Sales/Finance) and should register the product in its own records; the mock receiving desk's **Register new product** action only simulates that. Manager approval is likewise simulated by the receiving desk until the real approval screen is connected.

The supplied pricelist maps to 18 manufactured product variants plus two purchased drinks. `data/product-catalog.js` preserves product names, categories, prices and selling units. Drinks do not have production recipes. Pudding is an additional manufactured product, making 19 seeded recipes. For the demo, 17 seed recipes start Approved and two (Crinkles and Pudding bread) stay Draft to demonstrate submission and Manager approval (`demoDraftRecipeNames` in `data/recipe-seeds.js`). Approved mock formulas are still reference-based demonstration data. Sample sales history covers only the three core recipes (Star bread, Choco lanay, Ensaymada). See [recipe reference and yield notes](RECIPE-REFERENCES.md). These are not bakery-certified standard formulas.

Pudding and Pan burikat use a reusable day-old bread input. Inventory owns age, inspection, eligibility, quantity and any conversion to reusable stock. The seed reusable quantity is zero. Operations consumes only an approved input against a demand/Manager target; it does not identify day-old stock, automatically turn stale bread into pudding, or treat recoverable bread as discarded waste.

Finance handoffs are removed. Finalize production now completes the batch after required Inventory report, accepted-goods and unused-return confirmations. Export record is a local CSV download. Shortage reporting still goes to Purchasing and replenishment is received by Inventory. Operational cancellation review goes to Manager, not Admin.

Catalog revision uses Operations storage keys ending in v2 for planning, orders, results, receiver, outbox and batch processing. Prior v1 browser data is left intact; it is not mixed with the new product references. Recipe revisions use `pan-de-gaianna.operations.recipe-workflow.v1`. This is local mock persistence, not a concurrent backend. Recipe approvals refresh other open Baker pages on the same origin.

New recipe UI reuses the current tables, buttons, modal pattern, fonts and colors. Existing page layouts remain in place. Output totals are grouped by unit so packs, loaves, slices and cakes are not added as if all were pieces. New ingredient names require Inventory item setup; the prototype does not create Inventory master records.

Validation: 50 model/workflow tests passed, including recipe draft/review locking, rejection, repeated approval, submission failure, catalog coverage, frozen batch formulas and no Finance event on finalization. Browser checks covered recipe creation/edit/save, Pudding submission and mock Manager approval, Manager planning labels, revised Dashboard names and Results after Finance removal. The previously generated defense package is a historical 5209651 snapshot and needs regeneration after this revision is accepted.

## Historical workflow notes (superseded where they differ)


## Final simplified workflow — start, shortage and batch progress revisions implemented

Business decision: each branch bakes locally and ingredient deduction happens when a batch is processed. This prototype defines **Start production** as that event. Sales demand, plan creation and viewing availability do not deduct stock. No separate Baker material-request or receipt-acknowledgement action is required.

Revision sequence:

1. **Implemented:** automatic ingredient check/deduction when starting a batch. The Baker Materials tab shows requirements, current available quantities, deducted quantities and a reference. Historical already-issued allocations are preserved without a second deduction.
2. **Implemented:** Report shortage goes directly to Purchasing from the batch or plan. Purchasing processes or rejects it; Inventory separately receives replenishment. Finance is not the Baker's shortage destination. The old Admin-review route remains readable only for historical mock records, not new Baker submissions.
3. **Implemented:** automatic batch timeline and a single next action. No manual recipe-stage updates are required. Results are submitted to Inventory together.
4. **Implemented:** Finalize & submit to Finance completes the batch and submits the finalized production record. Next: agree shared branch-scoped contracts with the connecting module owners.

The assigned header branch is the demonstration `BR-001` / Branch 01 from `data/operations-context.js`; replace it with authenticated branch context. Existing single-branch fixtures belong to that branch. Full multi-branch datasets and real role enforcement are not implemented by this revision.

### Shortage reporting and receiving

Orders and Planning use the same `components/shortage-dialog.js` and `data/shortage-store.js`. A report is plan-scoped: it covers only the remaining shortage after already deducted/allocated ingredients are accounted for. It records branch, plan, linked active orders, needed date, required/available/missing ingredient quantities, units and submission time. Both entry points reuse one open request, including after reload. Rejected or received requests remain in history; another report is allowed only when a shortage remains.

New handoffs use kind `purchasing-shortage`, destination `Purchasing`, source plan reference and `payload.branchId`, `plan`, `date`, `orderReferences`, `reportNumber`, `shortages`. Each shortage line contains `name`, `unit`, remaining `required`, `available`, and `shortage` (quantity requested). The local submission reference is the shared request identifier. Inventory/Purchasing should replace this local adapter with their agreed request/response contract; neither reporting nor purchasing processing increases stock.

In the mock receiving desk, select Purchasing and choose **Process purchase** or **Reject request**. Processing changes the sender status to Awaiting Inventory delivery receipt. Inventory can then choose **Receive replenishment**, which records one delivery for the full reported shortage. Repeating receipt cannot add stock twice. Rejected/unprocessed purchases cannot receive a delivery. Real Inventory integration must supply actual delivery quantities, including partial deliveries; the current mock receipt assumes the full requested quantities were delivered.

Baker pages reload on response changes. Opening a report or clicking Recheck availability refreshes stock comparison; Start remains guarded by the batch's current ingredients. The progress strip shows Reported, Purchase arranged, Inventory delivery received, and Availability sufficient. No separate Baker acknowledgement or Finance request is required. Historical Admin-routed records are retained without fabricating a new submission.

### Batch progress and fewer Baker actions

Orders and Results share the event-based timeline: **Ready → Started → Results saved → Submitted → Inventory confirmed → Completed**. It advances from saved events, not timers or manual Mixing/Proofing/Baking updates. Actual baking instructions remain in Method. On-hold batches show the blocking reason. Historical records without event timestamps remain readable without invented times.

The Baker starts an eligible batch, records output/quality and consumption/waste, then saves. Saving opens Transfers & completion for review. **Submit results to Inventory** prepares the accepted-goods transfer and submits the production report, goods and any unused-material return with one action. `submitBatchResults` uses one outbox write through `submitHandoffs`; retrying the same payload reuses the existing submissions. These remain separate receiving records so Inventory can acknowledge each required item.

The timeline waits for the report acknowledgement, full accepted-goods receipt and any unused-material return confirmation. Only then does **Finalize production** become available, including as the next action on the order. Finalization also submits the production record to Finance; Finance acknowledgement is separate. Local mock handoffs do not transmit data to another computer or a live departmental service.

### Finalization and Finance handoff

**Finalize & submit to Finance** is available only after required Inventory confirmations. The completion event is saved first; the finalized report is then queued for Finance. A Finance storage failure leaves the batch completed, clearly reports the pending handoff and offers **Send to Finance** in Results → Transfers & completion. Retrying does not repeat production completion, ingredient deduction or an existing Finance submission. Historical completed records are not sent merely by opening the page; they can be submitted explicitly with that same button.

`submitProductionRecordToFinance` sends kind `production-record`, source result reference, destination Finance. Its immutable payload contains branch ID, order/batch/plan/recipe references, revision, production date, planned and actual quantities, variance, accepted/defective quantities and reason, per-unit ingredient allocation/consumption/waste/unused amounts and reasons, finalization timestamp when known, and transfer/return confirmation evidence. It sends quantities for Finance costing; Operations does not create prices, expenses or payments. Finance acknowledgement does not change stock or determine batch completion. CSV export is a download and does not change submission status.

The mock receiving desk's Finance role acknowledges this record. Sender status distinguishes pending submission, submitted/awaiting acknowledgement, and acknowledged. All remain browser-local mock events until the real module replaces the adapter.

### Automatic start and Inventory boundary

`data/batch-inventory-adapter.js` provides the mock Inventory boundary. One write under `pan-de-gaianna.operations.batch-processing.v1` saves both the processed batch event and its deduction evidence. The key is branch + order; repeat starts and reloads reuse it. A failed write starts nothing and deducts nothing. Availability is rechecked when Start is clicked, including other batches already processed. Historical issued quantities and confirmed unused-material returns are reconciled in the same stock projection. Planning reservations are not physical deductions, and already allocated ingredients are not reserved/deducted again.

The adapter derives physical mock balances from the shared ingredient fixtures, explicit replenishments, historical allocations, processed batches and confirmed returns. It does not write to another team's Inventory keys. `issued` remains a compatibility field in result payloads meaning allocated/deducted for the batch; it does not imply a separate handover. Saving consumption or waste never performs another deduction.

Inventory should replace `processBatch` / the snapshot provider with an authenticated branch-scoped atomic check-and-deduct operation, keyed by branch/order and returning a movement reference and timestamp. The browser-local implementation is a single-user demonstration, not a concurrent multi-user stock service. Preserve this boundary when connecting the modules.

For a clean starting fixture, PRO-003 can start because its Pandesal ingredients are available; PRO-004 is blocked by the Spanish Bread shortage. Starting PRO-003 deducts its 15 kg flour once, leaving zero flour in the branch. This means part of a multi-product plan can be executable while another batch remains short. Current individual batch readiness is the authority for Start.

## Final interface review — December 8, 2026

Reviewed the five Baker screens: Dashboard, Recipes, Production Planning, Production Orders and Production Results. Action groups use a shared 12px gap and wrap; plan-linked order navigation and batch shortage actions have 20px separation from tables. Finance actions share an explicit action group. Segmented views and tabs retain their connected appearance. Long action labels can wrap. Stylesheet/entry-script versions allow normal reloads to show the revision.

Verified recipe search/empty-state recovery and method navigation, plan filters and Sales demand navigation, linked order navigation, Ready order actions, cancellation dialog without submission, completed result controls, Finance status and shared layout widths at the available 1280px browser viewport. The dashboard alert SVG has a separate exclamation dot inside its circle; the no-shortage state now uses a check and No shortages. Fixed singular batch wording and clarified missing historical submission evidence. Phone viewport emulation was unavailable; responsive wrapping rules were inspected but no phone-size browser run is claimed.

Validation: 48 workflow tests passed, all Operations JavaScript syntax checked, HTML IDs and local script/stylesheet paths checked, and git diff whitespace checks passed. No browser console errors were observed on the reviewed pages. Authentication/logout and live module transport remain integration work. This review does not reset saved demo data.

## Previous workflow revision (historical)

This section supersedes the historical feature notes below. Baker Planning is read-only for targets, schedules, allocations and approvals. Bakers can review material readiness and prepare/submit shortages. Recipe creation/editing remains outside the Baker view.

The separate demo receiver is `/modules/operations/mock-receiver/mock-receiver.html`. It is not linked in the Baker navigation and is not the real Admin, Inventory, Purchasing or Finance implementation. Its role selector simulates departmental responses locally; it does not enforce authentication or authorization.

Results use Output & quality, Consumption & waste, and Transfers & completion tabs. Preparing a finished-goods transfer leaves results editable. Saving revised results discards the draft transfer. Submitting the Inventory production report locks its revision. Its payload includes batch/plan/recipe references, output, accepted/defective pieces, issued/consumed/wasted/unused ingredients, units and reasons. Accepted goods and unused returns are separate submissions, linked to that revision. Finance receives the finalized production report and transfer/return evidence.

Finalization of newly recorded results requires Inventory acknowledgement of the production report, full receipt of accepted goods (unless accepted quantity is zero), and confirmed returns when unused quantities remain. Preparing or submitting never impersonates Inventory receipt. The completed historical seed remains readable without fabricating new submission events.

### Demonstration journey

1. Open the receiver as Admin. Create a plan from DEM-004, check materials, approve the plan, and release its batches. Confirmation is approval, not material readiness. Release generates unique orders, one per standard recipe batch; repeating release does not duplicate them.
2. In Baker Planning, view All plans and open the new plan. Prepare its shortage request and submit for review.
3. At the receiver, Admin approves/forwards that request to Purchasing. Purchasing acknowledges it. Inventory then records the mock replenishment separately. Only this explicit delivery updates the local planning stock projection.
4. In Baker Orders, prepare and submit material requests for the released batches. At the receiver, Inventory issues ingredients only when the plan's requirements are covered. Baker acknowledges receipt and starts the authorized batch.
5. Record output, defects, consumption and waste. Save results, optionally prepare a transfer, then submit the production report to Inventory. Submit accepted goods and any unused-material return request.
6. At the receiver, Inventory acknowledges the report and confirms goods and returns. Baker can now finalize and submit the finalized record to Finance. Finance can acknowledge it at the receiver.

Receiver responses are saved under `pan-de-gaianna.operations.receiver.v1`; submissions are immutable snapshots under `pan-de-gaianna.operations.handoffs.v1`. Related tabs reload on receiver/submission changes. Use the same server origin and port for both desks. After code updates, hard-refresh older open pages. No real Inventory ledger, Sales fulfillment, purchase order, accounting posting, or backend access control is implemented. Issuance/report/return events are reconciliation evidence, not repeated deductions from raw stock.

Cancellation review is demonstrated for unstarted orders. If materials were issued, Admin approval waits for a separate Inventory unused-material return confirmation before the order becomes Cancelled. Started batches remain pending manual review or can be rejected; this prototype does not guess unused quantities for an unfinished batch. Admin planning target editing and recipe administration still require their full Admin pages.

Run `node --test modules/operations/data/tests/*.test.mjs` from the repository root. The workflow test covers Sales demand, plan approval/release, shortage forwarding, Purchasing acknowledgement, Inventory delivery/issuance, Baker start, report locking, receipt-gated finalization, returns, Finance acknowledgement and cancellation returns. All submissions and receiver effects remain browser-local mock data.

The interface is branded **Pan De Gianna**. The shared sidebar is defined in `components/operations-sidebar.js`; its styling is in `styles/operations.css`. The sidebar Logout button is intentionally disabled until Administration supplies authentication and sign-out behavior. Prototype labels and decorative development text are omitted from the interface; the current profile and production records remain fixtures.

Code & Commerce's frontend prototype uses HTML, scoped CSS, and vanilla JavaScript ES Modules. It opens directly with a sample Baker profile and illustrative production records.

## Open locally

From the repository root, run:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8765/modules/operations/dashboard/dashboard.html>. If a server already runs on this port, use its existing URL or select another free port. Use HTTP rather than opening files directly so ES Modules load correctly.

## Structure and routes

All five pages use explicit filenames. Folder-only URLs are not page routes.

```text
modules/operations/
  dashboard/
    dashboard.html
    dashboard.css
    dashboard.js
  recipes/
    recipes.html
    recipes.css
    recipes.js
    recipe-list.js
  production-plans/
    production-plans.html
    production-plans.css
    production-plans.js
    plan-list.js
  production-orders/
    production-orders.html
    production-orders.css
    production-orders.js
  production-results/
    production-results.html
    production-results.css
    production-results.js
  components/
    icons.js
    operations-sidebar.js
    operations-header.js
    operations-layout.js
  data/
    sample-production.js
    sample-scenario.js
    tests/sample-consistency.test.mjs
    tests/planning-workflow.test.mjs
    tests/production-orders.test.mjs
    sample-recipes.js
    sample-production-plans.js
    planning-seed.js
    planning-model.js
    planning-store.js
    production-order-seed.js
    production-orders-model.js
    production-orders-store.js
  styles/
    operations.css
  README.md
```

The dashboard includes status counts calculated from sample records, a production queue, a shortage alert, links to Production Orders, and the current date in Asia/Manila. Recipes now provides the list and details described below. Production Planning provides schedules, targets, demand references, materials and shortage previews. Production Orders now has the Baker-facing execution layout described below; Production Results retains its placeholder. Navigation and the header are rendered by reusable ES Modules. Status text, keyboard focus indicators, a skip link, and scrollable tables support accessibility.

## Recipe Management layout

Open <http://127.0.0.1:8765/modules/operations/recipes/recipes.html> using the same local server. The page reuses the Operations sidebar and header, with Recipes active. Its specific layout styles remain in `recipes/recipes.css`.

The list displays reference, product, recipe name, expected batch yield with unit, ingredient count, and a working View recipe button. Search matches reference, product, or recipe name, ignoring case and surrounding whitespace. The result count updates as you type. Clear filters resets the search and bread category, restores all records, and returns focus to the search input. No-result and empty-collection states are distinct.

View recipe opens a native modal dialog showing the selected recipe, product, reference, batch yield, and ingredient quantities and units. Close recipe and native Escape dismissal preserve both search and category selections; focus returns to the opening button. Native `showModal()` supplies background inertness and keyboard focus containment. The ingredient section also supports an empty ingredient collection. Modern browsers with native HTML dialog support are required.

`data/sample-recipes.js` holds three illustrative formulas for Pandesal, Spanish Bread, and Ensaymada. These formulas are not validated production instructions. `recipes/recipe-list.js` contains pure filtering and quantity-formatting helpers. Recipe and ingredient values are rendered through `textContent`, never interpolated into HTML.

This phase includes presentation interactions only. It has no recipe creation, editing, deletion, forms, persistence, scaling, conversions, costing, stock checks, authentication, or live inter-module integration. No transaction controls are displayed.

Verification: JavaScript syntax and diff checks pass. Local HTTP returns 200 for the recipe page. Dependency-free checks exercise all search fields, whitespace/case handling, counts, clear-search recovery, matching detail records, search preservation, explicit focus restoration, empty collections, missing ingredients, and text-only rendering. Browser checks additionally confirmed trimmed/case-insensitive reference search, no-result recovery, Spanish Bread and Ensaymada details, native modal state, Tab navigation into ingredients, Close and Escape dismissal, return focus, preserved search, and all five sidebar destinations. Computed font families are Poppins for the page heading and Inter for the body. Desktop and narrower layouts were visually reviewed, including the horizontally scrollable table. No warnings or errors were captured in the browser console. Data-empty states were exercised with a DOM substitute rather than changing the shipped fixture data.

For browser review, search `  rCp-002  ` and open the resulting recipe; confirm 240 pcs and eight ingredients. Close by button and Escape, check focus returns to View recipe, and confirm the search remains. Search a missing name and use Clear filters. Review keyboard Tab/Shift+Tab containment while the dialog is open, desktop/tablet widths, and the browser console. To inspect the two data-empty states in a development copy, supply an empty collection or a recipe with `ingredients: []` to the mounting function; do not change the shipped fixtures solely to expose test states.

## Recipe categories and preparation notes

Category definitions live alongside the recipes in `data/sample-recipes.js`. Recipes reference stable category IDs, and the dropdown and detail summary resolve their labels from that single definition.

| Category ID | Sample category | Recipe |
| --- | --- | --- |
| `plain-rolls` | Plain breads and rolls | Pandesal |
| `filled` | Filled breads | Spanish Bread |
| `sweet` | Sweet breads | Ensaymada |

These are provisional UI groupings, not an official or exhaustive classification of Cebuano bakery products. All categories is the default filter option and is not assigned to recipes. Category selection and text search combine using AND; search still ignores case and surrounding whitespace. The count reflects both filters. Clear filters appears when either control is active and resets both. A category appears in recipe details without adding another list column.

Each recipe may include an optional `instructions` object with `mixing`, `proofing`, `bakingTemperature`, `bakingDuration`, and `finishing` text fields. Temperature and duration examples include explicit units. Only meaningful strings render; missing, empty, null, and whitespace-only fields are omitted. If none remain, the entire Preparation & baking notes section is hidden. Notes remain independent of ingredient availability. Safe text rendering preserves line breaks and wraps long content. A sticky dialog heading keeps Close recipe reachable while scrolling.

Both formulas and preparation instructions are illustrative UI fixtures, not validated production procedures. No persistence, timers, conversions, recipe transactions, or live integrations were added.

Revision verification: filtering/component checks passed for every category, combined search and category selection, case/whitespace handling, mismatches, result counts, Clear filters and focus recovery, preserved selections, missing/partial/blank instructions, long multiline text, text-only rendering, notes with no ingredients, and empty recipe collections. The data-edge checks used temporary in-memory records with a DOM substitute; those records were not added to the interface. Browser checks confirmed category assignments, matching details and notes, mismatch recovery, both dismiss actions with restored focus and retained filters, Tab navigation within the modal, scrolling with a visible sticky Close button, and all five sidebar links. Desktop (1440px) and tablet (768px) layouts were reviewed; tables scroll horizontally on narrow workspaces. Search and category controls both measure 44px high; computed heading and body families remain Poppins and Inter. No console warnings or errors were captured. Synthetic long-note and absent-note states were checked at component level rather than in the browser.

## Production Planning prototype workflow

Open <http://127.0.0.1:8765/modules/operations/production-plans/production-plans.html> from the local server. Work remains on `feat/production-planning-layout`. Planning-specific styles are isolated; Recipes, other business modules, the sample Baker profile and disabled Logout are preserved.

### PP-01–PP-10 coverage and ownership

| ID | Local prototype behavior | Deferred integration or Admin action |
| --- | --- | --- |
| PP-01 Demand retrieval | Incoming demand/customer references and recent sales history from shared fixtures | Live Sales/customer-order retrieval |
| PP-02 Finished goods | Sellable stock snapshot and per-demand allocation | Inventory sellable-stock service |
| PP-03 Production requirement | Net demand after allocated finished goods; remaining need after production explicitly linked to that demand | Final replenishment policy and cross-plan reassignment rules |
| PP-04 Targets | Create a demand-linked draft; edit full-batch quantities; validate and submit for review | Final Admin confirmation and permission enforcement |
| PP-05 Scheduling | Edit date and time; reject invalid dates/times or dates after a linked demand deadline | Capacity checks and approval overrides |
| PP-06 Material requirements | Compute and aggregate recipe ingredients from the saved target quantities | Approved ingredient IDs and unit conversion policy |
| PP-07 Raw material check | Check the shared mock stock pool after commitments to earlier confirmed plans | Live Inventory stock and reservation service |
| PP-08 Shortages | Compute max(required minus available, zero); show missing checks distinctly | Live stock updates |
| PP-09 Request initiation | Save an idempotent shortage request locally as Awaiting Admin review | Admin authorization/approval and actual Purchasing submission |
| PP-10 Readiness | Separate planning status, material status and readiness; a draft with available stock still needs confirmation | Complete operational readiness rules and Admin confirmation |

The final approval policy is a prototype assumption, not an established enterprise permission matrix. No Baker control grants Admin approval or submits to Purchasing. Do not create duplicate Admin pages or move these Operations files into the Administration folder; future central permissions can expose actions in the same feature page.

### Shared scenario and calculations

`planning-seed.js` supplies Sales demand/history, finished goods, raw stock and base plans. `planning-model.js` contains pure allocation, requirement, validation and readiness logic. `planning-store.js` owns local changes. `sample-production-plans.js` is a facade over that same store for other Operations pages. Recipe identities, ingredient labels/units and batch yields come from `sample-recipes.js`.

The base scenario contains four plans and five demands. PLN-001/002 are confirmed, execution-linked snapshots for the scenario day; PLN-003/004 are editable internal-production drafts for the following day. DEM-004 (200 Ensaymada) and DEM-005 (180 Spanish Bread) initially await planning. Recent sales figures use the preceding date. The initial bakery-local date anchor comes from `sample-scenario.js`.

Finished goods start at 100 Pandesal, 30 Spanish Bread and 20 Ensaymada. Allocation proceeds by demand date and reference and never spends the same finished goods twice. Net need is max(demand minus its finished-goods allocation, zero); still-to-plan also subtracts quantities in plans explicitly linked to that demand. Internal replenishment plans and full-batch surplus are not silently reassigned to unrelated customer demand. A new demand-linked target rounds the remaining net need up to full recipe batches. These are documented sample planning policies, not a live enterprise rule set.

For example, DEM-004 requests 200 pcs, receives 20 finished pieces, and needs 180 produced; Plan demand recommends 240 pcs (two 120-piece batches). Demand, net need and target are intentionally different quantities. Manual targets may exceed the minimum, but cannot fall below the linked net need or use fractional batches. Seed PLN-001 deliberately retains its existing 1,000 pcs target even though 900 requested minus 100 allocated leaves an 800 pcs net need.

The raw-material pool is shared. Confirmed, fully checked plans with sufficient materials commit their requirements in schedule/reference order. Drafts, unchecked plans and plans with shortages do not reserve stock. Example: 45 kg flour starts the pool; PLN-001 commits 30 kg, leaving 15 kg for later checks. PLN-002 requires 23 kg, so its shortage is 8 kg; its butter shortage remains 0.5 kg. Draft PLN-004 now has a 1 kg flour shortage (16 required minus 15 available), replacing the old independent 4 kg snapshot. Unknown availability/shortage uses null and displays Not checked, never zero. Ingredients are grouped by name plus unit; kg and g records are not converted or combined across units. Future Inventory contracts must supply stable ingredient IDs.

These commitments are planning simulation, not stock issuance or consumption. Production completion does not automatically become sellable finished goods: the later Output/Inventory receipt workflow is still deferred. This avoids treating a Completed Dashboard batch as accepted, transferred stock without those records.

### Sales demand window and Production plans container

The main page now uses a compact Sales demand card above a separate, titled Production plans container. View sales demand opens the detailed request table and recent history in a native modal window instead of making users scroll past that table on every visit. The card keeps its dynamic awaiting-planning count.

Sales demand represents the product, quantity and required date requested by Sales. Production plans represent the Operations decision about quantities, recipe batches, schedule and readiness. Search/date/status controls on the main page filter existing plans; editing the actual schedule happens inside View plan, not through the date filter.

Prepare plan in the demand window creates the same demand-linked local draft as before (the model/API operation remains planDemand). View plan opens an existing linked record. Before either plan detail opens, the demand window closes; only one modal is active. Closing plan details returns to the demand window and the originating row action. Closing or pressing Escape on the demand window returns focus to View sales demand. Plan filters, calculations and saved data are preserved throughout.

Browser checks confirmed the one-modal handoff, Escape/close navigation in both directions, source-action focus restoration, preserved draft filtering, keyboard focus within the demand window, and desktop/tablet sizing. At 768px the demand dialog fits the viewport while its table scrolls horizontally. No console warnings or errors were captured. This revision changes presentation only and creates no new sample records.

### Actions, validation and statuses

Sales demand displays requested quantity, sellable stock, allocated stock, already-planned quantity, remaining need and deadline. Plan demand creates one linked local draft; repeat attempts return the existing plan rather than duplicate it. A covered demand needs no new plan. Recent sales history expands inline.

Draft detail controls edit target quantities, production date and start time. Save draft validates positive integer, whole-batch targets (at most 1,000 batches), linked net demand, dates, times and demand deadlines. Check materials first saves valid pending edits and then recalculates against the shared pool. Editing targets or schedule invalidates the prior check and any stale request. Invalid changes are not committed. Closing without saving discards those edits and reports that outcome.

Submit for approval requires a saved, checked draft, changes its planning status to Awaiting approval and locks editing; it does not confirm the plan. Plans with execution batches are also locked so their Dashboard quantities cannot drift. Seed Confirmed plans represent prior illustrative approval only. Material availability can be Available, Shortage or Not checked independently of Draft/Awaiting approval/Confirmed. Readiness can be Incomplete, Needs material check, On hold, Needs confirmation, Awaiting approval or Ready for production. A checked shortage remains On hold even if its planning status is Confirmed.

Prepare shortage request stores a local reference and Awaiting Admin review status. It never sends a request. Repeated preparation is idempotent, and preview lines reflect the plan's actual short ingredients and needed-by date. The native expandable preview avoids nested dialogs. Unsaved target edits must be saved and checked before preparing a request.

The default queue sorts by production date, then Not checked, Shortage and Available within that date, then start time/reference. A future unchecked plan does not jump ahead of earlier-date work. Users can choose chronological or reference sorting. Query, date, planning status and availability filters combine using AND. Clear filters resets those filters, and opening/closing details preserves them. Native modal behavior provides initial/return focus, Escape dismissal, Tab containment and a sticky Close action.

### Local saving and data consistency

Changes save under `pan-de-gaianna.operations.planning.v1` in localStorage on the same browser origin. This is a prototype data store, not a database, backup, collaborative service, login session or access-control mechanism. Reload and navigation read the same local snapshot. Other open Planning/Dashboard tabs reload on changes to that storage key. Changing port/hostname/browser uses a different storage area. If storage fails, writes are rejected and an error is shown rather than claiming success. Invalid saved data falls back to fixtures with a notice. Saved schedules do not silently advance when the real date changes.

For a clean demonstration, remove that one key using browser development tools after preserving any desired local edits. This discards prototype changes; it must be a deliberate user action. No enterprise files or remote records are deleted.

The Dashboard's four explicit execution snapshots still reference PLN-001/002: two 500 pcs Pandesal batches for PLN-001 (Completed/In progress), and one 500 pcs Pandesal plus one 240 pcs Spanish Bread batch for PLN-002 (On hold). The total is 1,740 pcs. Its flour/butter alerts come from the exact plan material rows, with no double-counting per batch. New drafts and pending approval do not automatically create execution batches. Production Orders uses these same execution references; Production Results must reuse them when developed.

### Verification and review

Run dependency-free checks from the repository root:

```powershell
node --test modules/operations/data/tests/*.test.mjs
```

Eleven checks cover fixture references and dates, full recipe requirements/units, batch totals, Dashboard alerts, finished-goods allocation without double use, shared raw-stock commitments, readiness versus material status, target/date/deadline validation, attention sorting/filters, idempotent demand/request creation, request invalidation, browser-storage errors and reloading the same saved snapshot. Tests use isolated in-memory storage and do not alter user browser records.

Browser verification created PLN-005 for DEM-004, saved a 240 pcs Ensaymada target at 06:30, rejected a 120 pcs under-target draft and a 121 pcs partial batch, calculated its 1.4 kg butter shortage, prepared local MSR-002, submitted the plan for Admin review and verified it after reload. That illustrative plan remains in this browser's local data. Checks also covered sales history, draft filtering, preserved filters/focus, Escape cancellation, desktop/tablet table scrolling and navigation back to the unchanged Dashboard totals/alerts. No console warnings or errors were captured. Storage quota failure and invalid data states were checked in automated tests rather than by changing browser settings.

Admin approval, real Sales retrieval, Inventory services, actual Purchasing transmission, capacity checks and production transactions remain deferred. Review the prototype before moving to Production Order Management. Do not automatically commit or push.

## Production Order Management — Baker layout

Production Planning was committed and pushed as `39287b1` on `feat/production-planning-layout` before creating the local `feat/production-orders-layout` branch. The new Orders changes are not automatically committed or pushed.

Open <http://127.0.0.1:8765/modules/operations/production-orders/production-orders.html>. The page uses the shared sidebar/header, Recipes/Planning typography, isolated Orders CSS, a searchable/filterable table, and a native details dialog. Date and status filters combine with case/whitespace-insensitive order, batch, plan and product search. No-result and empty-list presentations are distinct. All statuses and dates remain available for viewing prior orders rather than deleting closed records.

### Role boundary and functionality map

The enterprise permissions matrix is still empty. The following is a provisional Baker-facing boundary for lead-developer review, not a claim of established authorization policy. It supplies no authentication or security enforcement.

| ID | Baker-facing prototype | Deferred responsibility |
| --- | --- | --- |
| PO-01 Production order creation | View orders released from confirmed plans; no creation control | Authorized planner/Admin order creation, subject to the team's final policy |
| PO-02 Batch identification | Read-only unique order and batch references | System/upstream generation; Baker never enters or edits IDs |
| PO-03 Material issuance request | Prepare a local ingredient request using the batch formula and optional note | Actual Inventory submission/processing |
| PO-04 Issuance confirmation | Read Inventory-issued quantities and acknowledge receipt when issuance is complete | Inventory alone supplies official issuance records and balances |
| PO-05 Production initiation | Start checks and a guarded local start action for authorized Ready orders with full issuance and acknowledged receipt | Real execution service and permission checks |
| PO-06 Status tracking | Status, current stage and six readable milestones; no invented percentage or automatic completion | Live progress reporting and final Output workflow |
| PO-07 Cancellation | Reasoned local cancellation request plus unused-material return guidance | Final Admin cancellation and Inventory return posting |
| PO-08 Viewing | Search, date/status filters, counts, details and retained closed-record display | Real historical order retrieval |

The Baker interface contains no Create order, Approve, Cancel order, Edit issued quantity or Return stock action. A cancellation request is not a cancelled order. Material availability is not proof of issuance. Physical/recorded issuance and acknowledgement must pass before start; available Planning stock alone never enables it. Completed orders are read-only and expose neither start nor cancellation actions.

### Shared records and interactions

`production-order-seed.js` assigns PRO-001–004 to the existing PRD-001–004 batches. In this prototype, one order is one standard recipe batch. All orders require a valid recipe and Confirmed plan. Product quantities and materials come from the same recipes; order schedules come from the same saved Planning snapshot. Batch totals reconcile to each represented plan target. All four orders are explicitly authorized seed snapshots; this is not authorization granted by a Baker action.

PRO-001 is Completed and PRO-002 is In progress/Baking, both under PLN-001 with full issued materials, acknowledgement and issuance references ISS-001/002. PRO-003/004 remain On hold under PLN-002 with zero issued quantities. Earlier issued requests use MIR-001/002. The four records intentionally contain no Ready order; the Start button therefore remains blocked or hidden with its actual prerequisite reason. A temporary eligible Ready candidate tests the positive start guard without inventing an extra batch or changing confirmed plan totals. Real Ready records will eventually arrive from the authorized order/Inventory workflow.

`production-orders-model.js` supplies pure projection, search and start checks. `production-orders-store.js` saves only local Baker request/receipt/start overlays under `pan-de-gaianna.operations.orders.v1`. Requests are idempotent. Optional material notes are limited to 500 characters; cancellation reasons require 5–500 characters. Missing/incomplete issuance blocks acknowledgement and start. Missing authorization, a non-Ready status, closed order or pending cancellation also blocks start. No code modifies the raw-material or finished-goods pools.

A prepared material request is Pending Inventory handoff, with no network transmission. Cancellation remains Awaiting Admin review and records whether issued materials need Inventory return review; no return quantities are fabricated from incomplete consumption data. Final cancellation and actual stock returns are not implemented. Receipt acknowledgement confirms only the Baker's local acknowledgement, never official issuance. A local start updates the order status/stage only; production output and completion entry are deferred.

`sample-production.js` now projects these Orders records for the Dashboard rather than maintaining separate batch statuses. Dashboard/Orders reload on relevant local storage changes. The base Dashboard still totals four batches and 1,740 pcs, with the same 8 kg flour and 0.5 kg butter shortage in PLN-002. Local material/cancellation requests do not alter that total or the order's production status. Browser origin, persistence and single-user limitations are the same as Planning. For a clean demonstration, deliberately remove only the Orders storage key after preserving any desired mock requests; there is no remote data to reset.

View order opens a modal with initial/return focus, Escape dismissal, Tab containment and a sticky Close button. Ingredient issuance is read-only. Recipe instructions expand from the shared recipe notes without duplicating them. Material/cancellation forms live inside expandable sections rather than nested dialogs. Filters remain after dismissal, and focus returns to the replacement row button after an action refreshes the table.

### Verification and handoff

The full suite now contains 15 checks. Four new Order checks cover unique/resolvable references, confirmed-plan prerequisites, batch/material reconciliation, positive and negative start prerequisites, combined filters, request idempotency, invalid cancellation reasons, closed-order restrictions, unchanged Inventory/planning data, local reload persistence and failed-write rollback. Prior Planning/Dashboard checks continue passing.

Browser checks prepared MIR-003 for PRO-003 with an optional note, verified start remained blocked, and requested cancellation of PRO-004 while its status stayed On hold and issued quantities stayed zero. Those two local mock requests remain in this browser for review. Reload retained MIR-003. Completed PRO-001 hid start/cancellation actions; PRO-002 displayed recorded progress and issuance. Search/status combination, Escape/filter/focus preservation, no-result recovery, keyboard containment, scrolling with visible Close, desktop/tablet sizing, all five sidebar destinations and unchanged Dashboard totals were verified. No console warnings or errors were captured. No positive start was clicked in the browser because the shared seed contains no eligible Ready order; that eligibility path was checked in the pure model.

Next review the Baker layout with the lead developer. Establish official order creation/cancellation capabilities and Inventory handoff contracts before implementing external writes. Production Results remains the next layout feature, using these same order/batch references. No HR integration is included.

## Styling and dependencies

The repository has no established enterprise styles. `styles/operations.css` therefore contains temporary design tokens and layout/component styles scoped under `.operations-app`. Each page loads its own stylesheet; the dashboard and recipes have feature-specific styles. Other business modules and enterprise scaffold files are untouched.

After the teams agree on shared styles, migrate the common tokens and basic styles to `shared/styles/variables.css`, `global.css`, `layout.css`, and `components.css`; update Operations imports and retain feature-specific rules here. Do not duplicate or overwrite another team's shared styles.

Poppins and Inter load through Google Fonts, with local sans-serif fallbacks when offline. SVG icons are local and no JavaScript packages or build step are required.

## Standards for subsequent phases

The reviewed Phase 1 interface is the visual baseline. Keep Pan De Gianna branding, the approved palette, shared sidebar/header, active navigation, spacing, borders, and responsive layout consistent. Follow `../../docs/UI_UX design.md`: Poppins for headings and Inter for body text, navigation, tables, forms, buttons, and dashboard statistics. Reuse the CSS font variables rather than introducing new font families.

Keep interface text tied to a task: labels, units, status, instructions needed to proceed, validation, empty states, and action feedback. Omit decorative slogans, redundant descriptions, prototype badges, and development credits. Explain implementation details in documentation rather than the product interface.

Before implementing each feature, map every agreed responsibility to working behavior and an acceptance check. Complete and verify the selected feature's workflow, including validation, cancellation, empty states, and persistence where required. Identify dependencies explicitly; fixtures must not be presented as a live inter-module integration.

Recipes and Production Planning now have their reviewed prototype workflows. The next layout feature after the Orders review is Production Results. Admin-specific actions and live integration contracts remain deferred.

## Future authentication and integrations

Administration should redirect the authenticated Baker to `/modules/operations/dashboard/dashboard.html` (relative to the ERP hosting root). This supersedes the original Phase 1 `dashboard/index.html` route. If the ERP is hosted under a URL prefix, include that prefix when generating the redirect.

Replace `sampleBaker` in `components/operations-header.js` with centrally supplied user context at the layout boundary. The sample profile is presentation data and does not grant permissions. Integrate future access checks with Administration's central authorization layer while reusing these same feature pages for Admin and Baker.

`data/sample-production.js` is isolated fixture data. Future services can replace it with agreed contracts for Inventory, Purchasing, Sales, Finance, and optional HR information. There are no backend calls, authentication, working logout, server persistence or real production transactions. Planning drafts and review requests use browser-local prototype storage as described above.

## Review checklist

1. Open the explicit dashboard URL without signing in.
2. Visit all five sidebar links and check that exactly one active item matches the current page.
3. Check the brand link, both dashboard order links, and each placeholder's dashboard link.
4. Reload each page directly and check that its CSS and ES Module load without 404s.
5. Inspect the browser console for errors, and check keyboard navigation and desktop/tablet sizing.
6. Confirm dashboard counts match the four linked sample batches: 0 ready, 1 in progress, 1 completed, and 2 on hold; total planned quantity is 1,740 pieces. PLN-001 contributes two 500 pcs Pandesal batches; PLN-002 contributes one 500 pcs Pandesal batch and one 240 pcs Spanish Bread batch.

Review the Production Planning prototype before proceeding to Production Order Management. Recipe editing and real production transactions remain future work, alongside approved unit/ingredient contracts and Admin permissions.

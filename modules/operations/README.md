# Operations Module — Frontend Foundation and Recipe Layout

The interface is branded **Pan De Gaianna**. The shared sidebar is defined in `components/operations-sidebar.js`; its styling is in `styles/operations.css`. The sidebar Logout button is intentionally disabled until Administration supplies authentication and sign-out behavior. Prototype labels and decorative development text are omitted from the interface; the current profile and production records remain fixtures.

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
    sample-recipes.js
  styles/
    operations.css
  README.md
```

The dashboard includes status counts calculated from sample records, a production queue, a shortage alert, links to Production Orders, and the current date in Asia/Manila. Recipes now provides the list and details described below. Production Plans, Production Orders, and Production Results retain their placeholders. Navigation and the header are rendered by reusable ES Modules. Status text, keyboard focus indicators, a skip link, and scrollable tables support accessibility.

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

## Styling and dependencies

The repository has no established enterprise styles. `styles/operations.css` therefore contains temporary design tokens and layout/component styles scoped under `.operations-app`. Each page loads its own stylesheet; the dashboard and recipes have feature-specific styles. Other business modules and enterprise scaffold files are untouched.

After the teams agree on shared styles, migrate the common tokens and basic styles to `shared/styles/variables.css`, `global.css`, `layout.css`, and `components.css`; update Operations imports and retain feature-specific rules here. Do not duplicate or overwrite another team's shared styles.

Poppins and Inter load through Google Fonts, with local sans-serif fallbacks when offline. SVG icons are local and no JavaScript packages or build step are required.

## Standards for subsequent phases

The reviewed Phase 1 interface is the visual baseline. Keep Pan De Gaianna branding, the approved palette, shared sidebar/header, active navigation, spacing, borders, and responsive layout consistent. Follow `../../docs/UI_UX design.md`: Poppins for headings and Inter for body text, navigation, tables, forms, buttons, and dashboard statistics. Reuse the CSS font variables rather than introducing new font families.

Keep interface text tied to a task: labels, units, status, instructions needed to proceed, validation, empty states, and action feedback. Omit decorative slogans, redundant descriptions, prototype badges, and development credits. Explain implementation details in documentation rather than the product interface.

Before implementing each feature, map every agreed responsibility to working behavior and an acceptance check. Complete and verify the selected feature's workflow, including validation, cancellation, empty states, and persistence where required. Identify dependencies explicitly; fixtures must not be presented as a live inter-module integration.

The next recommended feature is Recipe Management: standardized recipes, ingredient lines, quantities, units of measurement, and expected batch yield. Agree on its detailed interactions and data contracts before development. Later feature scopes remain Production Planning (targets, schedules, demand, requirements, availability, shortages), Production Orders (batches, issuance, initiation, status), and Production Results (actual output, accepted/defective quantities, consumption, wastage, finished goods transfer). Do not implement these later scopes as part of a typography review.

## Future authentication and integrations

Administration should redirect the authenticated Baker to `/modules/operations/dashboard/dashboard.html` (relative to the ERP hosting root). This supersedes the original Phase 1 `dashboard/index.html` route. If the ERP is hosted under a URL prefix, include that prefix when generating the redirect.

Replace `sampleBaker` in `components/operations-header.js` with centrally supplied user context at the layout boundary. The sample profile is presentation data and does not grant permissions. Integrate future access checks with Administration's central authorization layer while reusing these same feature pages for Admin and Baker.

`data/sample-production.js` is isolated fixture data. Future services can replace it with agreed contracts for Inventory, Purchasing, Sales, Finance, and optional HR information. No backend calls, authentication, logout, persistence, transactions, or production status changes are implemented.

## Review checklist

1. Open the explicit dashboard URL without signing in.
2. Visit all five sidebar links and check that exactly one active item matches the current page.
3. Check the brand link, both dashboard order links, and each placeholder's dashboard link.
4. Reload each page directly and check that its CSS and ES Module load without 404s.
5. Inspect the browser console for errors, and check keyboard navigation and desktop/tablet sizing.
6. Confirm dashboard counts match the five sample rows: 2 ready, 1 in progress, 1 completed, and 1 on hold; total planned quantity is 1,440 pieces.

Review the Recipe Management layout before proceeding. The suggested next phase adds recipe creation and editing, required-field and quantity validation, ingredient/unit contracts, and an agreed persistence approach. Decide duplicate-ingredient and recipe-reference rules before implementing transactions. Other Operations features and live integrations remain outside this recipe layout phase.

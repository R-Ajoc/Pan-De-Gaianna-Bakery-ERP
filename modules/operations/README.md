# Operations Module — Phase 1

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
  styles/
    operations.css
  README.md
```

The dashboard includes status counts calculated from sample records, a production queue, a shortage alert, links to Production Orders, and the current date in Asia/Manila. The four feature pages contain empty states for later development. Navigation and the header are rendered by reusable ES Modules. Status text, keyboard focus indicators, a skip link, and a scrollable table support accessibility.

## Styling and dependencies

The repository has no established enterprise styles. `styles/operations.css` therefore contains temporary design tokens and layout/component styles scoped under `.operations-app`. Each page loads its own stylesheet; only the dashboard currently needs unique styles. Other business modules and enterprise scaffold files are untouched.

After the teams agree on shared styles, migrate the common tokens and basic styles to `shared/styles/variables.css`, `global.css`, `layout.css`, and `components.css`; update Operations imports and retain feature-specific rules here. Do not duplicate or overwrite another team's shared styles.

Poppins and Inter load through Google Fonts, with local sans-serif fallbacks when offline. SVG icons are local and no JavaScript packages or build step are required.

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

Review the interface before proceeding. The suggested next phase is Recipe Management, starting with agreed product, ingredient, unit, and batch-yield contracts. Other features and inter-module integrations remain out of scope for Phase 1.

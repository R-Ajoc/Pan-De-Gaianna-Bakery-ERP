# Administration Module

The Administration module follows the same browser-native ES Module structure as Operations: each page has an explicit filename, shared navigation and header are rendered from `components/`, and temporary fixture data is isolated in `data/admin-repository.js`.

User Accounts, Roles & Permissions, Products, Suppliers, Configuration, Audit Logs, and Integrations are interactive static prototypes. Their search, filtering, dialogs, validation, CRUD controls, permission matrix, printing, and settings actions run entirely in the browser. Changes are session-only and reset when a page reloads. Dashboard and Approvals retain their existing behavior.

## Open locally

From the project root, run:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8765/modules/admin/dashboard/dashboard.html>.

## Integration boundaries

- Replace `sampleAdministrator` at the Admin layout boundary once core authentication supplies a session context.
- Replace `admin-repository.js` fixture functions with agreed service contracts.
- Administration governs users, roles, approvals, audit activity, configuration, and integration health. Product and supplier workflows must retain their owning module's data contracts.

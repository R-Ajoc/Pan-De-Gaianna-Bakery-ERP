# Administration Module

The Administration module follows the same browser-native ES Module structure as Operations: each page has an explicit filename, shared navigation and header are rendered from `components/`, and Admin records are isolated in `data/admin-repository.js`.

User Accounts, Roles & Permissions, Audit Logs, and Integrations provide browser-based search, filtering, dialogs, validation, account controls, a permission matrix, and printing. User Accounts also supports custom roles using the `ROL-##` identifier sequence. The Dashboard retains its existing behavior.

## Open locally

From the project root, run:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8765/modules/admin/dashboard/dashboard.html>.

## Integration boundaries

- Replace `currentAdministrator` at the Admin layout boundary once core authentication supplies a user context.
- Replace `admin-repository.js` data functions with agreed service contracts.
- Administration governs users, roles, audit activity, and integration health.

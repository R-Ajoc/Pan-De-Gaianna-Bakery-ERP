# Pan de Gaianna Bakery ERP

Bakery ERP with Sales, Inventory, Purchasing, Operations, Finance, HR and Admin modules. The frontend is plain HTML, CSS and JavaScript modules. The backend is Node + Express with a SQLite database.

## Run

Requires Node 22.13 or newer (SQLite is built into Node, so nothing else to install).

```powershell
npm install
npm start
```

Open <http://localhost:8123/> and sign in. Accounts live in the database (seeded from `data/Credentials.js`, passwords stored hashed) and are managed in **Admin → User Accounts**.

| Role | Username | Lands on |
|---|---|---|
| System Admin | carlo.d@gmail.com | Admin (can open every module) |
| Manager | mia.santos@gmail.com | Manager Dashboard, Inventory, Purchasing, Approvals Desk |
| Baker | ana.m@gmail.com | Operations |
| Cashier | paolo.r@gmail.com | Sales |
| Finance Staff | ben.r@gmail.com | Finance |
| HR Staff | joy.v@gmail.com | HR |

Demo passwords are in `data/Credentials.js`.

| Command | What it does |
|---|---|
| `npm start` | Starts the server on port 8123 and creates/seeds the database on first run |
| `npm run reset-db` | Deletes all saved data, rebuilds master data, and makes every open browser drop its old copy on next load |
| `npm test` | Runs the module tests |

Database viewer (tables, ERD relations, ID lookup): <http://localhost:8123/integration/database.html>

**Fallback:** if the server can't start, `python -m http.server 8123` still runs the app on browser-only storage.

## Docs

- [docs/database.md](docs/database.md): schema, ERD and how IDs are linked
- [docs/migration-plan.md](docs/migration-plan.md): the full-stack migration plan
- [docs/data-dictionary.md](docs/data-dictionary.md): every module's saved data and identifiers
- [docs/integration-guide.md](docs/integration-guide.md): how modules pass data to each other

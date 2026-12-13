# Full-Stack Migration — Audit Prompt

Paste everything below the line into Claude Code (or another coding agent) opened at the repo root, on a fresh branch cut from the frozen `main`.

---

You are auditing the **Pan de Gaianna Bakery ERP** repository to produce an **implementation plan** (not code yet) for moving it from a browser-only prototype to a full-stack app. The plan will be executed tonight; the ERP is presented **tomorrow**. Optimize for "works reliably in the demo," not for ideal architecture.

## Hard facts about the project (verified, do not re-question)

- Frontend: plain HTML + CSS + JavaScript ES modules, ~40 HTML pages, no framework, no build step, no `package.json`. Currently served with `python -m http.server`.
- Modules and owning groups: Admin (CodeBlooded), Inventory (CyberSquad), Purchasing (4Bytes), Sales (4 Marias), Operations, Finance, HR, Manager dashboard. Our group (with Jansean) owns **integration of all modules**.
- **All persistence is `localStorage`**, written independently by each module, with at least three naming styles:
  - `pan-de-gaianna.<module>.<thing>.vN` (Sales, Operations, Finance, auth session)
  - `pdg_hr_<thing>_v1` (HR)
  - `gis_<thing>` / `gis_purchasing_<branchId>` (Purchasing, Inventory alerts)
  - Inventory pages keep their storage logic **inline in the HTML files** (`modules/inventory/*/*.html`), not in `.js` files.
- **Identifiers are inconsistent across modules.** Examples already found: Sales and Finance use `PRD-###` for products; Operations uses `PRDCT-###` for its catalog *and* `PRD-###` elsewhere; Inventory uses `FG-`/`BEV-`/`FRZ-` for products and `ING-###` for ingredients; Purchasing uses `REQ-YYYY-NNN`, `PO-YYYY-NNN`, `SPO-YYYY-NNN`; Admin/auth use `ROL-##`, `EMP-###`. Branch identity exists only in Operations (`BR-001`) and Purchasing (`branchId` in storage key); other modules have no branch concept.
- Several groups never documented their identifiers or flows. `docs/data-dictionary.md`, `docs/integration-guide.md`, `docs/permissions-matrix.md`, `docs/development-guide.md`, and `integration/` are **empty**. The only identifier docs are `modules/purchasing/settings/purchasing-unique-identifiers.md` and the module READMEs.
- Login uses hard-coded plaintext credentials in `data/Credentials.js`; roles are `ROL-01` System Admin, `ROL-02` Manager, etc. **Do not design a new "super admin."** Reuse the existing System Admin role.
- `main` is frozen. No other group will merge anything else.
- Runtime: Windows laptop, Node **v24**, npm 11. The demo runs on **one laptop on localhost**. The team knows JavaScript. No stack is mandated.

## Target stack (already decided)

- **Node 24 + Express** serving both the API and the existing static frontend from **one origin**, so there's no CORS and no change to relative paths.
- **SQLite through the built-in `node:sqlite`** module, as one file in `server/data/erp.db`. No native compile, no DB server to install. Commit seed files and a reset script, not the `.db`.
- Strategy, in priority order:
  1. **Storage bridge (must finish tonight).** Load one classic (non-module) script first in every page's `<head>`. Before any module script runs, it does a synchronous GET `/api/kv` and hydrates `localStorage`. It then wraps `Storage.prototype.setItem`/`removeItem` so every write is also sent to `PUT/DELETE /api/kv/:key`. The server stores the values in a `kv_store(key TEXT PRIMARY KEY, value TEXT, module TEXT, updated_at TEXT)` table. With this one layer every module is on the backend and **no module code has to change.**
  2. **Master data, normalized (do if time allows).** Real tables for `branches`, `employees`/`users`, `roles`, `products`, `ingredients`, `suppliers`. Add an `id_crosswalk(entity, canonical_id, module, local_id)` table that maps each module's existing ID (e.g. Operations `PRDCT-001` ↔ Sales `PRD-001`) to one canonical ID. **Do not rename IDs inside module code**; resolve them through the crosswalk.
  3. **Auth on the server.** `POST /api/login` checks a `users` table (hashed with `node:crypto` scrypt) and stays compatible with the session object `core/auth/session.js` expects.
  4. **Typed cross-module endpoints** (e.g. Purchasing PO → Finance approval, Operations new-product → Inventory) only for flows the audit proves exist.

## What to audit (derive everything from the code, because other groups gave us nothing)

1. **Storage key inventory.** Find every `localStorage`/`sessionStorage` read/write in `.js` **and inline `<script>` in `.html`**. For each key give: exact key or key pattern, owning module, file:line of every read and write, the JSON shape (top-level fields and the type of each record), its seed/default source, and the version suffix. Flag keys that several modules read or write.
2. **Identifier inventory.** For each entity (product, ingredient, branch, employee, user, role, supplier, requisition, PO, sale, pre-order, receipt, recipe, production plan/order/batch/result, payroll, leave, budget, transaction, audit log), list every ID format, the module that generates it, how it's generated (sequence, year, random), and every place it is referenced by another module. Produce a **conflict table**: same real-world thing with different IDs, and the same ID string meaning different things.
3. **Actual cross-module flows.** Infer each flow from code: imports across `modules/*` folders, shared keys, `storage` event listeners, "handoff"/"outbox"/"link"/"adapter" files (e.g. `modules/finance/data/*-link.js`, `modules/operations/data/handoff-store.js`, `batch-inventory-adapter.js`, `shared/components/purchasing/*`). For each flow give: source → destination, trigger, payload shape, and whether it's real (reads the other module's data) or mocked (a demo receiver or simulated approval). Draw them as one Mermaid diagram.
4. **Duplicated code.** `modules/purchasing/*` vs `shared/components/purchasing/*` look duplicated. Say which copy the pages actually load.
5. **Storage-bridge blockers.** Check whether any page reads storage before a head script could run, writes in `beforeunload`, uses `sessionStorage` (one file does), stores very large values such as base64 bill attachments in Purchasing, or depends on `storage` events across tabs. Explain how the bridge has to handle each one.
6. **Master-data normalization proposal.** Give a minimal SQLite schema (DDL) for the master tables and the crosswalk, plus a filled crosswalk for products, ingredients, branches, and employees, built from seed files that exist in the repo. Where a mapping can't be determined from code, **leave it as an open question naming the owning group**. Don't guess.

## Output format

Write the plan to `docs/migration-plan.md`, and create (but don't fill with invented data) `docs/data-dictionary.md` and `docs/integration-guide.md` from findings 1–3. The plan must include:

1. A summary of at most 10 lines.
2. The findings tables from audit items 1–5, with file:line references.
3. A proposed folder layout (`server/index.js`, `server/db.js`, `server/routes/*`, `server/seed/*`, `core/api/storage-bridge.js`, `package.json` scripts `start`, `reset-db`).
4. **Ordered tasks with hour estimates**, tagged **MUST (tonight)**, **SHOULD**, or **SKIP for demo**. The bridge and the seed/reset come first.
5. The exact list of HTML files that need the bridge `<script>` tag, plus a one-line way to verify each page still loads.
6. A test checklist: the existing `*.test.mjs` files still pass via `node --test`, and each module's main flow is clicked through once with data surviving a browser-storage clear and a server restart.
7. **Demo-day runbook:** start command, reset-to-clean-seed command, a fallback (the static server still works if the backend fails), and the logins to use.
8. **Open questions**, grouped by owning group. Phrase each one so it can be pasted straight into the group chat.
9. Risks, and what to explicitly not attempt before the presentation.

## Rules

- Don't invent requirements, IDs, flows, or business rules. If the code doesn't show it, put it under Open questions.
- Don't propose UI changes or rewriting any module. Module code changes are limited to adding the bridge script tag, except where an item is tagged SHOULD.
- Don't propose a framework migration (React, Next, Prisma, Docker, Postgres). They're out of scope for tomorrow.
- Keep plaintext demo credentials out of the new `users` seed; hash them.
- Cite file paths and line numbers for every finding.

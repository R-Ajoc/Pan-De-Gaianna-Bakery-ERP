# Supabase database

This directory contains the canonical Pan De Gianna Bakery ERP database. It has
exactly 40 public business tables and uses Supabase Auth, branch-scoped RLS and
a private `erp-documents` Storage bucket.

## Layout

- `migrations/202612140001_erp_schema.sql` — tables, constraints, views, posting functions and indexes.
- `migrations/202612140002_rls_storage.sql` — RLS, Storage, consistency triggers and workflow RPCs.
- `seeds/001_master_data.sql` — branches, roles, permissions, canonical employees, catalog and accounts.
- `seeds/002_local_auth.sql` — local-only demo Auth accounts using the existing demo password.
- `seeds/003_demo_transactions.sql` — normalized HR, Purchasing, Sales, Operations and Finance fixtures.
- `tests/` — pgTAP schema, RLS and workflow checks.

## Local use

Install the Supabase CLI and Docker Desktop, then run:

```sh
supabase start
supabase db reset
supabase test db
```

`db reset` applies migrations and then the seed files in the order configured in
`config.toml`. The local demo sign-ins remain the emails in `data/Credentials.js`
with password `Admin12345`.

Do not deploy `seeds/002_local_auth.sql` to production. Production Auth users
must be created through Supabase Auth administration or invitations.

## Important database rules

- UUIDs are internal keys; readable codes such as `EMP-001` and `PRD-001` remain unique.
- Money is stored as integer centavos and physical quantities as `numeric(18,3)`.
- Posted stock and journal records are immutable; corrections use reversal records.
- Inventory balance is derived from posted inventory lines.
- Sales, PO, budget and account totals are derived through security-invoker views.
- Multi-table workflows must use the supplied RPCs so validation and posting occur atomically.
- Non-admin users are restricted to their assigned branch by RLS; System Admin is global.

The current frontend still uses browser storage. Connecting its module repositories
to the Supabase client is intentionally a separate implementation phase.

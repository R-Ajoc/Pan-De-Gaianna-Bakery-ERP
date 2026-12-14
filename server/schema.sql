-- Pan de Gaianna ERP database schema (SQLite).
-- ERD and notes: docs/database.md

-- 1. Module data store: every module's saved data, kept in sync by core/api/storage-bridge.js.
CREATE TABLE IF NOT EXISTS kv_store (
  key        TEXT PRIMARY KEY,          -- browser storage key, e.g. pan-de-gaianna.sales.v1
  value      TEXT NOT NULL,             -- the module's JSON exactly as it saves it
  module     TEXT NOT NULL,             -- owning module, derived from the key prefix
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS meta (
  name  TEXT PRIMARY KEY,               -- 'epoch' changes on every reset
  value TEXT NOT NULL
);

-- 2. Master data shared by all modules (seeded from the modules' own seed files: server/seed/master.js).
CREATE TABLE IF NOT EXISTS branches (
  id   TEXT PRIMARY KEY,                -- BR-001
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS roles (
  id             TEXT PRIMARY KEY,      -- ROL-01
  name           TEXT NOT NULL UNIQUE,
  responsibility TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  module  TEXT NOT NULL,                -- Dashboard | Sales | Inventory | … (Admin → Roles & Permissions)
  actions TEXT NOT NULL,                -- JSON array: ["View","Add","Edit","Delete","Print"]
  PRIMARY KEY (role_id, module)
);

CREATE TABLE IF NOT EXISTS employees (
  id        TEXT PRIMARY KEY,           -- EMP-001
  full_name TEXT NOT NULL,
  position  TEXT,
  role_id   TEXT REFERENCES roles(id),
  branch_id TEXT REFERENCES branches(id),
  status    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  username      TEXT PRIMARY KEY,
  employee_id   TEXT NOT NULL UNIQUE REFERENCES employees(id),
  role_id       TEXT NOT NULL REFERENCES roles(id),
  password_hash TEXT NOT NULL,          -- scrypt$salt$hash, never plaintext
  status        TEXT NOT NULL,
  last_login    TEXT
);

CREATE TABLE IF NOT EXISTS products (
  id             TEXT PRIMARY KEY,      -- canonical PRD-###
  name           TEXT NOT NULL,
  category       TEXT,
  selling_unit   TEXT,
  price_centavos INTEGER,
  source         TEXT NOT NULL,         -- 'baked', 'resold' or 'unknown' (no module says)
  active         INTEGER NOT NULL       -- 0 = retired in Sales (even if Inventory still lists it); 1 = otherwise
);

CREATE TABLE IF NOT EXISTS ingredients (
  id   TEXT PRIMARY KEY,                -- canonical ING-###
  name TEXT NOT NULL UNIQUE,
  unit TEXT NOT NULL                    -- stock-keeping unit
);

-- 3. ID crosswalk: maps each module's own identifier to the canonical one. Modules keep their IDs.
CREATE TABLE IF NOT EXISTS id_crosswalk (
  entity       TEXT NOT NULL,           -- product | ingredient | branch | employee
  module       TEXT NOT NULL,           -- sales | operations | inventory | finance | purchasing | hr | auth
  local_id     TEXT NOT NULL,           -- as the module stores it: PRDCT-008, FG-003, 'Sugar|kg', 'Zapatera Branch'
  canonical_id TEXT NOT NULL,
  match_type   TEXT NOT NULL,           -- exact | normalized (same name ignoring punctuation/size) | alias (server/seed/aliases.js) | assigned (only this module has it)
  confirmed    INTEGER NOT NULL DEFAULT 0, -- 1 = exact match; 0 = owning group should confirm
  PRIMARY KEY (entity, module, local_id)
);
CREATE INDEX IF NOT EXISTS id_crosswalk_canonical ON id_crosswalk (entity, canonical_id);

-- 4. Audit log: sign-ins and Admin changes (recorded by the server) and key business events
--    reported by the modules (sales, batches, receipts, approvals …). Shown in Admin → Audit Logs.
CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT NOT NULL,             -- ISO timestamp in Philippine time (+08:00)
  user        TEXT NOT NULL,
  role        TEXT,
  action      TEXT NOT NULL,
  module      TEXT NOT NULL,
  record_id   TEXT,
  result      TEXT NOT NULL,             -- Success | Failed
  description TEXT
);
CREATE INDEX IF NOT EXISTS audit_log_at ON audit_log (at);

-- 5. Daily wage rates (System Admin → Human Resources → Daily Wage Rates). Pesos are stored as integer centavos.
--    HR's employee form fills Daily Rate from these defaults; each employee keeps the rate saved on their record.
CREATE TABLE IF NOT EXISTS wage_rates (
  position      TEXT PRIMARY KEY COLLATE NOCASE, -- HR position / role, e.g. Baker (unique, case-insensitive)
  rate_centavos INTEGER NOT NULL CHECK (rate_centavos > 0),
  updated_at    TEXT NOT NULL,              -- ISO timestamp in Philippine time (+08:00)
  updated_by    TEXT NOT NULL               -- System Admin username
);

-- Every added or changed default rate, written in the same transaction as the change itself.
CREATE TABLE IF NOT EXISTS wage_rate_changes (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  at                  TEXT NOT NULL,        -- ISO timestamp in Philippine time (+08:00)
  position            TEXT NOT NULL,
  old_rate_centavos   INTEGER,              -- NULL when the rate was added
  new_rate_centavos   INTEGER NOT NULL CHECK (new_rate_centavos > 0),
  scope               TEXT NOT NULL CHECK (scope IN ('new-only', 'existing')), -- new employees only | also existing employees
  employees_updated   INTEGER NOT NULL DEFAULT 0,
  changed_by_username TEXT NOT NULL,
  changed_by_name     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS wage_rate_changes_position ON wage_rate_changes (position);

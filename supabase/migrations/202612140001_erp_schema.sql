begin;

create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Administration and shared core (7)
create table public.branches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (btrim(code) <> ''),
  name text not null unique check (btrim(name) <> ''),
  address text not null default '',
  timezone text not null default 'Asia/Manila',
  is_main boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index branches_one_main_idx on public.branches ((is_main)) where is_main;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  responsibility text not null default '',
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  module_code text not null check (module_code in ('dashboard','sales','inventory','purchasing','operations','finance','hr','administration')),
  action_code text not null check (action_code in ('view','add','edit','delete','print')),
  primary key (role_id, module_code, action_code)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  first_name text not null,
  middle_name text,
  last_name text not null,
  position text not null,
  employment_type text not null default 'full_time' check (employment_type in ('full_time','part_time','seasonal')),
  daily_rate_centavos bigint not null default 0 check (daily_rate_centavos >= 0),
  hire_date date,
  work_email text unique,
  phone text,
  emergency_name text,
  emergency_relationship text,
  emergency_phone text,
  pagibig_number text,
  tin_number text,
  sss_number text,
  philhealth_number text,
  status text not null default 'active' check (status in ('active','on_leave','inactive','terminated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (btrim(first_name) <> '' and btrim(last_name) <> '')
);

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  employee_id uuid not null unique references public.employees(id) on delete restrict,
  role_id uuid not null references public.roles(id) on delete restrict,
  status text not null default 'active' check (status in ('active','suspended','deactivated')),
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.branches(id) on delete restrict,
  owner_type text not null check (owner_type in ('leave_request','purchase_order','budget','audit')),
  owner_id uuid not null,
  bucket_id text not null default 'erp-documents',
  object_path text not null unique,
  original_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size between 1 and 2097152),
  uploaded_by uuid not null references public.user_profiles(id) on delete restrict,
  uploaded_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid references public.branches(id) on delete restrict,
  actor_user_id uuid references public.user_profiles(id) on delete set null,
  module_code text not null,
  action_code text not null,
  entity_type text not null,
  entity_key text not null,
  result text not null default 'success' check (result in ('success','failure')),
  description text not null default '',
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

-- Inventory (5)
create table public.items (
  id uuid primary key default gen_random_uuid(),
  item_code text not null unique,
  item_type text not null check (item_type in ('ingredient','finished_product','supply')),
  name text not null,
  category text not null default 'Uncategorized',
  stock_unit text not null,
  selling_unit text,
  current_price_centavos bigint check (current_price_centavos is null or current_price_centavos >= 0),
  is_perishable boolean not null default false,
  is_sellable boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (item_type, name, stock_unit),
  check (item_type = 'finished_product' or not is_sellable)
);

create table public.branch_item_settings (
  branch_id uuid not null references public.branches(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete cascade,
  reorder_level numeric(18,3) not null default 0 check (reorder_level >= 0),
  target_level numeric(18,3) check (target_level is null or target_level >= reorder_level),
  storage_location text,
  is_stocked boolean not null default true,
  primary key (branch_id, item_id)
);

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  transaction_type text not null check (transaction_type in ('opening','purchase_receipt','production_issue','production_output','production_return','sale','sale_refund','spoilage','manual_adjustment')),
  source_module text not null,
  source_type text not null,
  source_id uuid,
  idempotency_key text not null unique,
  reversal_of_id uuid unique references public.inventory_transactions(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','posted')),
  occurred_at timestamptz not null default now(),
  posted_at timestamptz,
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  notes text,
  created_at timestamptz not null default now(),
  check ((status = 'posted') = (posted_at is not null))
);

create table public.inventory_transaction_lines (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.inventory_transactions(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  quantity numeric(18,3) not null check (quantity <> 0),
  unit_cost_centavos bigint check (unit_cost_centavos is null or unit_cost_centavos >= 0),
  notes text,
  unique (transaction_id, item_id)
);

create table public.inventory_alerts (
  id uuid primary key default gen_random_uuid(),
  alert_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  item_id uuid references public.items(id) on delete restrict,
  source_type text not null check (source_type in ('low_stock','baker_feedback')),
  current_quantity numeric(18,3),
  reorder_level numeric(18,3),
  suggested_quantity numeric(18,3) check (suggested_quantity is null or suggested_quantity > 0),
  message text,
  status text not null default 'open' check (status in ('open','converted','dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- HR and payroll (5)
create table public.shift_definitions (
  id uuid primary key default gen_random_uuid(),
  shift_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null,
  employment_type text check (employment_type in ('full_time','part_time','seasonal')),
  starts_at time not null,
  ends_at time not null,
  is_active boolean not null default true,
  unique (branch_id, name),
  check (ends_at > starts_at)
);

create table public.employee_daily_records (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  work_date date not null,
  shift_id uuid references public.shift_definitions(id) on delete restrict,
  day_type text not null default 'shift' check (day_type in ('shift','rest_day','leave')),
  time_in timestamptz,
  time_out timestamptz,
  attendance_status text not null default 'scheduled' check (attendance_status in ('scheduled','present','late','half_day','absent','on_leave','no_clock_log')),
  remarks text,
  approved_by uuid references public.user_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, work_date),
  check ((day_type = 'shift') = (shift_id is not null)),
  check (time_out is null or time_in is null or time_out >= time_in)
);

create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  leave_code text not null unique,
  employee_id uuid not null references public.employees(id) on delete restrict,
  branch_id uuid not null references public.branches(id) on delete restrict,
  leave_type text not null check (leave_type in ('sick','vacation','emergency','unpaid')),
  calendar_year smallint not null check (calendar_year between 2000 and 2200),
  opening_balance_days numeric(6,2) not null default 0 check (opening_balance_days >= 0),
  start_date date not null,
  end_date date not null,
  requested_days numeric(6,2) not null check (requested_days > 0),
  charged_days numeric(6,2) check (charged_days is null or charged_days >= 0),
  reason text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  payroll_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','distributed','processing','completed','cancelled')),
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  distributed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (branch_id, period_start, period_end),
  check (period_end >= period_start)
);

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  paid_days numeric(6,2) not null default 0 check (paid_days >= 0),
  daily_rate_centavos bigint not null check (daily_rate_centavos >= 0),
  basic_pay_centavos bigint not null default 0 check (basic_pay_centavos >= 0),
  paid_leave_centavos bigint not null default 0 check (paid_leave_centavos >= 0),
  other_earnings_centavos bigint not null default 0 check (other_earnings_centavos >= 0),
  sss_centavos bigint not null default 0 check (sss_centavos >= 0),
  philhealth_centavos bigint not null default 0 check (philhealth_centavos >= 0),
  pagibig_centavos bigint not null default 0 check (pagibig_centavos >= 0),
  other_deductions_centavos bigint not null default 0 check (other_deductions_centavos >= 0),
  gross_pay_centavos bigint generated always as (basic_pay_centavos + paid_leave_centavos + other_earnings_centavos) stored,
  deductions_centavos bigint generated always as (sss_centavos + philhealth_centavos + pagibig_centavos + other_deductions_centavos) stored,
  net_pay_centavos bigint generated always as (basic_pay_centavos + paid_leave_centavos + other_earnings_centavos - sss_centavos - philhealth_centavos - pagibig_centavos - other_deductions_centavos) stored,
  status text not null default 'ready' check (status in ('ready','released','returned','cancelled')),
  released_at timestamptz,
  return_reason text,
  unique (payroll_run_id, employee_id),
  check (basic_pay_centavos + paid_leave_centavos + other_earnings_centavos >= sss_centavos + philhealth_centavos + pagibig_centavos + other_deductions_centavos)
);

-- Purchasing (4)
create table public.purchase_requisitions (
  id uuid primary key default gen_random_uuid(),
  requisition_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  requested_by uuid not null references public.user_profiles(id) on delete restrict,
  source_type text not null check (source_type in ('low_stock','baker_feedback','production_shortage','manual')),
  source_reference text,
  reason text not null,
  status text not null default 'open' check (status in ('open','po_created','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchase_requisition_items (
  id uuid primary key default gen_random_uuid(),
  requisition_id uuid not null references public.purchase_requisitions(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  requested_quantity numeric(18,3) not null check (requested_quantity > 0),
  purchasing_unit text not null,
  unique (requisition_id, item_id)
);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  requisition_id uuid unique references public.purchase_requisitions(id) on delete restrict,
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  procurement_type text not null check (procurement_type in ('spot_purchase','service_purchase')),
  vendor_type text not null check (vendor_type in ('maxim_order','local_store','utility_provider')),
  vendor_category text check (vendor_category in ('nearby_store','public_market','other_local_store')),
  vendor_name text not null,
  order_date date not null,
  expected_delivery_date date,
  service_type text check (service_type in ('electricity','water')),
  service_account_number text,
  billing_month date,
  service_amount_centavos bigint check (service_amount_centavos is null or service_amount_centavos > 0),
  status text not null default 'pending_finance' check (status in ('pending_finance','approved','rejected','ordered','received','cancelled')),
  finance_decided_by uuid references public.user_profiles(id) on delete set null,
  finance_decided_at timestamptz,
  finance_note text,
  placed_at timestamptz,
  received_at timestamptz,
  invoice_document_id uuid references public.documents(id) on delete restrict,
  discrepancy_notes text,
  notes text,
  inventory_transaction_id uuid unique references public.inventory_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((procurement_type = 'spot_purchase' and requisition_id is not null and service_type is null and service_amount_centavos is null and vendor_type in ('maxim_order','local_store'))
      or (procurement_type = 'service_purchase' and requisition_id is null and service_type is not null and service_amount_centavos is not null and vendor_type = 'utility_provider')),
  check ((vendor_type = 'local_store') = (vendor_category is not null)),
  check (expected_delivery_date is null or expected_delivery_date >= order_date),
  check (billing_month is null or extract(day from billing_month) = 1)
);

create table public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  ordered_quantity numeric(18,3) not null check (ordered_quantity > 0),
  received_quantity numeric(18,3) not null default 0 check (received_quantity >= 0),
  rejected_quantity numeric(18,3) not null default 0 check (rejected_quantity >= 0),
  purchasing_unit text not null,
  unit_price_centavos bigint not null check (unit_price_centavos >= 0),
  unique (purchase_order_id, item_id),
  check (received_quantity + rejected_quantity <= ordered_quantity)
);

-- Sales (5)
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  first_name text not null,
  middle_initial char(1),
  last_name text not null,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pos_sessions (
  id uuid primary key default gen_random_uuid(),
  session_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  cashier_id uuid not null references public.user_profiles(id) on delete restrict,
  opened_at timestamptz not null default now(),
  opening_cash_centavos bigint not null default 0 check (opening_cash_centavos >= 0),
  closed_at timestamptz,
  closing_cash_centavos bigint check (closing_cash_centavos is null or closing_cash_centavos >= 0),
  status text not null default 'open' check (status in ('open','closed')),
  check ((status = 'closed') = (closed_at is not null and closing_cash_centavos is not null))
);
create unique index one_open_cashier_session_idx on public.pos_sessions(branch_id, cashier_id) where status = 'open';

create table public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  receipt_code text unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  pos_session_id uuid references public.pos_sessions(id) on delete restrict,
  cashier_id uuid not null references public.user_profiles(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete set null,
  order_type text not null check (order_type in ('walk_in','pre_order','refund')),
  original_order_id uuid references public.sales_orders(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','completed','cancelled','voided','refunded')),
  business_date date not null,
  pickup_at timestamptz,
  down_payment_percent smallint check (down_payment_percent between 1 and 100),
  fulfillment_status text check (fulfillment_status in ('confirmed','scheduled','in_production','ready','collected','cancelled')),
  completed_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  notes text,
  inventory_transaction_id uuid unique references public.inventory_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((order_type = 'pre_order') = (pickup_at is not null and down_payment_percent is not null and fulfillment_status is not null)),
  check ((order_type = 'refund') = (original_order_id is not null)),
  check (status <> 'voided' or (voided_at is not null and nullif(btrim(void_reason),'') is not null))
);

create table public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  sales_order_id uuid not null references public.sales_orders(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  quantity numeric(18,3) not null check (quantity > 0),
  unit_price_centavos bigint not null check (unit_price_centavos >= 0),
  unique (sales_order_id, item_id)
);

create table public.sales_payments (
  id uuid primary key default gen_random_uuid(),
  payment_code text not null unique,
  sales_order_id uuid not null references public.sales_orders(id) on delete restrict,
  payment_type text not null check (payment_type in ('charge','refund')),
  purpose text not null check (purpose in ('full_payment','pre_order_deposit','pre_order_balance','refund')),
  method text not null check (method in ('cash','gcash','bank_transfer','card')),
  amount_centavos bigint not null check (amount_centavos > 0),
  cash_tendered_centavos bigint,
  change_centavos bigint,
  external_reference text,
  status text not null default 'paid' check (status in ('paid','voided')),
  received_by uuid not null references public.user_profiles(id) on delete restrict,
  paid_at timestamptz not null default now(),
  journal_entry_id uuid,
  check ((method = 'cash' and cash_tendered_centavos is not null and change_centavos is not null)
      or (method <> 'cash' and cash_tendered_centavos is null and change_centavos is null and external_reference is not null)),
  check (method <> 'cash' or cash_tendered_centavos = amount_centavos + change_centavos)
);

-- Operations (7)
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  recipe_code text not null unique,
  product_item_id uuid not null unique references public.items(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.recipe_versions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete restrict,
  version_number integer not null check (version_number > 0),
  yield_quantity numeric(18,3) not null check (yield_quantity > 0),
  yield_unit text not null,
  instructions text,
  status text not null default 'draft' check (status in ('draft','awaiting_approval','approved','rejected','retired')),
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  submitted_at timestamptz,
  review_decision text check (review_decision in ('approved','rejected')),
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_reason text,
  created_at timestamptz not null default now(),
  unique (recipe_id, version_number)
);
create unique index one_approved_recipe_version_idx on public.recipe_versions(recipe_id) where status = 'approved';

create table public.recipe_ingredients (
  recipe_version_id uuid not null references public.recipe_versions(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  quantity numeric(18,3) not null check (quantity > 0),
  unit text not null,
  primary key (recipe_version_id, item_id)
);

create table public.production_plans (
  id uuid primary key default gen_random_uuid(),
  plan_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  product_item_id uuid not null references public.items(id) on delete restrict,
  sales_demand_reference text,
  requested_quantity numeric(18,3) check (requested_quantity is null or requested_quantity > 0),
  required_by date,
  target_quantity numeric(18,3) not null check (target_quantity > 0),
  scheduled_start timestamptz not null,
  status text not null default 'draft' check (status in ('draft','awaiting_approval','confirmed','in_progress','completed','cancelled')),
  material_status text not null default 'not_checked' check (material_status in ('not_checked','available','shortage')),
  shortage_requisition_id uuid references public.purchase_requisitions(id) on delete restrict,
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  approved_by uuid references public.user_profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.production_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  batch_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  production_plan_id uuid not null references public.production_plans(id) on delete restrict,
  recipe_version_id uuid not null references public.recipe_versions(id) on delete restrict,
  baker_id uuid references public.user_profiles(id) on delete restrict,
  planned_quantity numeric(18,3) not null check (planned_quantity > 0),
  status text not null default 'ready' check (status in ('ready','on_hold','started','results_saved','submitted','completed','cancellation_pending','cancelled')),
  material_issue_transaction_id uuid unique references public.inventory_transactions(id) on delete restrict,
  issued_by uuid references public.user_profiles(id) on delete set null,
  issued_at timestamptz,
  started_at timestamptz,
  cancellation_reason text,
  cancellation_requested_by uuid references public.user_profiles(id) on delete set null,
  cancellation_requested_at timestamptz,
  cancellation_decision text check (cancellation_decision in ('approved','rejected')),
  cancellation_decided_by uuid references public.user_profiles(id) on delete set null,
  cancellation_decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.production_results (
  id uuid primary key default gen_random_uuid(),
  result_code text not null unique,
  production_order_id uuid not null references public.production_orders(id) on delete restrict,
  revision integer not null default 1 check (revision > 0),
  accepted_quantity numeric(18,3) not null check (accepted_quantity >= 0),
  defective_quantity numeric(18,3) not null default 0 check (defective_quantity >= 0),
  defect_reason text,
  recorded_by uuid not null references public.user_profiles(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  submitted_at timestamptz,
  inventory_acknowledged_by uuid references public.user_profiles(id) on delete set null,
  inventory_acknowledged_at timestamptz,
  output_inventory_transaction_id uuid unique references public.inventory_transactions(id) on delete restrict,
  finalized_at timestamptz,
  notes text,
  unique (production_order_id, revision),
  check (defective_quantity = 0 or nullif(btrim(defect_reason),'') is not null)
);
create unique index one_open_production_result_idx on public.production_results(production_order_id) where submitted_at is null;

create table public.production_result_materials (
  production_result_id uuid not null references public.production_results(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  issued_quantity numeric(18,3) not null check (issued_quantity >= 0),
  consumed_quantity numeric(18,3) not null check (consumed_quantity >= 0),
  waste_quantity numeric(18,3) not null default 0 check (waste_quantity >= 0),
  returned_quantity numeric(18,3) not null default 0 check (returned_quantity >= 0),
  unit text not null,
  waste_reason text,
  return_reason text,
  primary key (production_result_id, item_id),
  check (issued_quantity = consumed_quantity + waste_quantity + returned_quantity),
  check (waste_quantity = 0 or nullif(btrim(waste_reason),'') is not null)
);

-- Finance (5)
create table public.accounting_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  name text not null unique,
  account_type text not null check (account_type in ('asset','liability','equity','income','expense')),
  is_cash boolean not null default false,
  is_active boolean not null default true,
  check (not is_cash or account_type = 'asset')
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  entry_date date not null,
  description text not null,
  source_module text not null,
  source_type text not null,
  source_id uuid,
  idempotency_key text not null unique,
  reversal_of_id uuid unique references public.journal_entries(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft','posted')),
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  posted_at timestamptz,
  check ((status = 'posted') = (posted_at is not null))
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  budget_code text not null unique,
  branch_id uuid not null references public.branches(id) on delete restrict,
  title text not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','rejected','increase_pending','report_submitted','report_returned','verified','cancelled')),
  created_by uuid not null references public.user_profiles(id) on delete restrict,
  reviewed_by uuid references public.user_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  increase_amount_centavos bigint check (increase_amount_centavos is null or increase_amount_centavos > 0),
  increase_reason text,
  increase_requested_by uuid references public.user_profiles(id) on delete set null,
  increase_reviewed_by uuid references public.user_profiles(id) on delete set null,
  increase_reviewed_at timestamptz,
  report_submitted_by uuid references public.user_profiles(id) on delete set null,
  report_submitted_at timestamptz,
  report_verified_by uuid references public.user_profiles(id) on delete set null,
  report_verified_at timestamptz,
  report_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budgets(id) on delete cascade,
  expense_account_id uuid not null references public.accounting_accounts(id) on delete restrict,
  description text not null,
  approved_amount_centavos bigint not null check (approved_amount_centavos >= 0)
);

create table public.journal_entry_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid not null references public.journal_entries(id) on delete cascade,
  account_id uuid not null references public.accounting_accounts(id) on delete restrict,
  budget_line_id uuid references public.budget_lines(id) on delete restrict,
  debit_centavos bigint not null default 0 check (debit_centavos >= 0),
  credit_centavos bigint not null default 0 check (credit_centavos >= 0),
  memo text,
  unique nulls not distinct (journal_entry_id, account_id, budget_line_id),
  check ((debit_centavos > 0 and credit_centavos = 0) or (credit_centavos > 0 and debit_centavos = 0))
);

alter table public.sales_payments
  add constraint sales_payments_journal_fk foreign key (journal_entry_id) references public.journal_entries(id) on delete restrict;

-- Integration (2)
create table public.integration_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  branch_id uuid references public.branches(id) on delete restrict,
  source_module text not null,
  destination_module text not null,
  event_type text not null,
  aggregate_type text not null,
  aggregate_id uuid,
  payload jsonb not null,
  publish_status text not null default 'pending' check (publish_status in ('pending','published','failed')),
  process_status text not null default 'pending' check (process_status in ('pending','processed','ignored','failed')),
  occurred_at timestamptz not null default now(),
  published_at timestamptz,
  processed_at timestamptz,
  error_message text
);

create table public.integration_attempts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.integration_events(id) on delete cascade,
  attempt_number integer not null check (attempt_number > 0),
  attempted_at timestamptz not null default now(),
  status text not null check (status in ('delivered','failed')),
  response_code integer,
  error_message text,
  unique (event_id, attempt_number)
);

-- Derived read models; none is an independent balance authority.
create view public.inventory_balances with (security_invoker = true) as
select t.branch_id, l.item_id, sum(l.quantity)::numeric(18,3) as quantity_on_hand
from public.inventory_transactions t
join public.inventory_transaction_lines l on l.transaction_id = t.id
where t.status = 'posted'
group by t.branch_id, l.item_id;

create view public.purchase_order_totals with (security_invoker = true) as
select p.id as purchase_order_id,
       coalesce(sum(i.ordered_quantity * i.unit_price_centavos), max(p.service_amount_centavos), 0)::bigint as total_centavos
from public.purchase_orders p
left join public.purchase_order_items i on i.purchase_order_id = p.id
group by p.id;

create view public.sales_order_totals with (security_invoker = true) as
select o.id as sales_order_id,
       coalesce(sum(i.quantity * i.unit_price_centavos),0)::bigint as total_centavos
from public.sales_orders o
left join public.sales_order_items i on i.sales_order_id = o.id
group by o.id;

create view public.sales_order_balances with (security_invoker = true) as
select o.id as sales_order_id, t.total_centavos,
       coalesce(sum(case when p.status = 'paid' and p.payment_type = 'charge' then p.amount_centavos
                         when p.status = 'paid' and p.payment_type = 'refund' then -p.amount_centavos else 0 end),0)::bigint as paid_centavos,
       (t.total_centavos - coalesce(sum(case when p.status = 'paid' and p.payment_type = 'charge' then p.amount_centavos
                                            when p.status = 'paid' and p.payment_type = 'refund' then -p.amount_centavos else 0 end),0))::bigint as balance_centavos
from public.sales_orders o
join public.sales_order_totals t on t.sales_order_id = o.id
left join public.sales_payments p on p.sales_order_id = o.id
group by o.id, t.total_centavos;

create view public.account_balances with (security_invoker = true) as
select e.branch_id, l.account_id, sum(l.debit_centavos - l.credit_centavos)::bigint as debit_balance_centavos
from public.journal_entries e
join public.journal_entry_lines l on l.journal_entry_id = e.id
where e.status = 'posted'
group by e.branch_id, l.account_id;

create view public.budget_actuals with (security_invoker = true) as
select b.id as budget_line_id, b.approved_amount_centavos,
       coalesce(sum(l.debit_centavos) filter (where e.status = 'posted'),0)::bigint as spent_centavos
from public.budget_lines b
left join public.journal_entry_lines l on l.budget_line_id = b.id
left join public.journal_entries e on e.id = l.journal_entry_id
group by b.id, b.approved_amount_centavos;

-- Immutable posting functions.
create or replace function public.post_inventory_transaction(p_transaction_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_branch uuid; v_status text; v_negative boolean;
begin
  select branch_id, status into v_branch, v_status from public.inventory_transactions where id = p_transaction_id for update;
  if not found then raise exception 'Inventory transaction not found'; end if;
  if v_status <> 'draft' then raise exception 'Inventory transaction is already posted'; end if;
  if not exists (select 1 from public.inventory_transaction_lines where transaction_id = p_transaction_id) then raise exception 'Inventory transaction has no lines'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_branch::text, 0));
  select exists (
    select 1 from (
      select item_id, sum(quantity) delta from public.inventory_transaction_lines where transaction_id = p_transaction_id group by item_id
    ) d left join public.inventory_balances b on b.branch_id = v_branch and b.item_id = d.item_id
    where coalesce(b.quantity_on_hand,0) + d.delta < 0
  ) into v_negative;
  if v_negative then raise exception 'Posting would create negative inventory'; end if;
  update public.inventory_transactions set status = 'posted', posted_at = now() where id = p_transaction_id;
end;
$$;

create or replace function public.post_journal_entry(p_entry_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_branch uuid; v_status text; v_debit bigint; v_credit bigint; v_negative boolean;
begin
  select branch_id, status into v_branch, v_status from public.journal_entries where id = p_entry_id for update;
  if not found then raise exception 'Journal entry not found'; end if;
  if v_status <> 'draft' then raise exception 'Journal entry is already posted'; end if;
  perform pg_advisory_xact_lock(hashtextextended('journal:' || v_branch::text, 0));
  select coalesce(sum(debit_centavos),0), coalesce(sum(credit_centavos),0) into v_debit, v_credit
  from public.journal_entry_lines where journal_entry_id = p_entry_id;
  if v_debit = 0 or v_debit <> v_credit then raise exception 'Journal entry is not balanced'; end if;
  select exists (
    select 1 from (
      select l.account_id, sum(l.debit_centavos-l.credit_centavos) delta
      from public.journal_entry_lines l join public.accounting_accounts a on a.id=l.account_id and a.is_cash
      where l.journal_entry_id=p_entry_id group by l.account_id
    ) d left join public.account_balances b on b.branch_id=v_branch and b.account_id=d.account_id
    where coalesce(b.debit_balance_centavos,0)+d.delta < 0
  ) into v_negative;
  if v_negative then raise exception 'Posting would create negative cash'; end if;
  if exists (
    select 1 from public.journal_entry_lines l join public.budget_actuals a on a.budget_line_id=l.budget_line_id
    where l.journal_entry_id=p_entry_id and l.debit_centavos>0 and a.spent_centavos+l.debit_centavos>a.approved_amount_centavos
  ) then raise exception 'Posting would exceed an approved budget line'; end if;
  update public.journal_entries set status='posted', posted_at=now() where id=p_entry_id;
end;
$$;

create or replace function public.protect_posted_rows()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'posted' then raise exception 'Posted records are immutable; create a reversal'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger inventory_transactions_immutable before update or delete on public.inventory_transactions for each row execute function public.protect_posted_rows();
create trigger journal_entries_immutable before update or delete on public.journal_entries for each row execute function public.protect_posted_rows();

create or replace function public.protect_posted_lines()
returns trigger language plpgsql set search_path = '' as $$
declare v_status text; v_parent uuid;
begin
  v_parent := case when tg_op='DELETE' then old.transaction_id else new.transaction_id end;
  select status into v_status from public.inventory_transactions where id=v_parent;
  if v_status='posted' then raise exception 'Posted inventory lines are immutable'; end if;
  if tg_op='DELETE' then return old; end if; return new;
end;
$$;
create trigger inventory_lines_immutable before insert or update or delete on public.inventory_transaction_lines for each row execute function public.protect_posted_lines();

create or replace function public.protect_journal_lines()
returns trigger language plpgsql set search_path = '' as $$
declare v_status text; v_parent uuid;
begin
  v_parent := case when tg_op='DELETE' then old.journal_entry_id else new.journal_entry_id end;
  select status into v_status from public.journal_entries where id=v_parent;
  if v_status='posted' then raise exception 'Posted journal lines are immutable'; end if;
  if tg_op='DELETE' then return old; end if; return new;
end;
$$;
create trigger journal_lines_immutable before insert or update or delete on public.journal_entry_lines for each row execute function public.protect_journal_lines();

create or replace function public.protect_recipe_formula()
returns trigger language plpgsql set search_path = '' as $$
declare v_id uuid; v_status text;
begin
  v_id := case when tg_op='DELETE' then old.recipe_version_id else new.recipe_version_id end;
  select status into v_status from public.recipe_versions where id=v_id;
  if v_status not in ('draft','rejected') then raise exception 'Submitted recipe formulas are immutable'; end if;
  if tg_op='DELETE' then return old; end if; return new;
end;
$$;
create trigger recipe_ingredients_immutable before insert or update or delete on public.recipe_ingredients for each row execute function public.protect_recipe_formula();

-- Updated-at triggers.
do $$ declare t text; begin
  foreach t in array array['branches','roles','employees','user_profiles','items','employee_daily_records','leave_requests','purchase_requisitions','purchase_orders','customers','sales_orders','production_plans','production_orders','budgets'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', 'trg_'||t||'_updated_at', t);
  end loop;
end $$;

-- Foreign-key and policy access paths.
create index employees_branch_idx on public.employees(branch_id);
create index user_profiles_role_idx on public.user_profiles(role_id);
create index audit_logs_branch_time_idx on public.audit_logs(branch_id, occurred_at desc);
create index inventory_transactions_branch_time_idx on public.inventory_transactions(branch_id, occurred_at desc);
create index inventory_lines_item_idx on public.inventory_transaction_lines(item_id);
create index employee_daily_branch_date_idx on public.employee_daily_records(branch_id, work_date desc);
create index leave_requests_branch_status_idx on public.leave_requests(branch_id, status);
create index payroll_runs_branch_period_idx on public.payroll_runs(branch_id, period_end desc);
create index purchase_requisitions_branch_status_idx on public.purchase_requisitions(branch_id, status);
create index purchase_orders_branch_status_idx on public.purchase_orders(branch_id, status);
create index sales_orders_branch_date_idx on public.sales_orders(branch_id, business_date desc);
create index production_plans_branch_schedule_idx on public.production_plans(branch_id, scheduled_start);
create index production_orders_branch_status_idx on public.production_orders(branch_id, status);
create index journal_entries_branch_date_idx on public.journal_entries(branch_id, entry_date desc);
create index journal_lines_account_idx on public.journal_entry_lines(account_id);
create index budgets_branch_period_idx on public.budgets(branch_id, period_start, period_end);
create index integration_events_pending_idx on public.integration_events(occurred_at) where publish_status='pending' or process_status='pending';

commit;

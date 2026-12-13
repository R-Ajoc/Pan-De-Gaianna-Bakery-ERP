begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

select is(
  (select count(*)::integer from information_schema.tables where table_schema='public' and table_type='BASE TABLE'
   and table_name in ('branches','roles','role_permissions','employees','user_profiles','documents','audit_logs','items','branch_item_settings',
   'inventory_transactions','inventory_transaction_lines','inventory_alerts','shift_definitions','employee_daily_records','leave_requests',
   'payroll_runs','payroll_items','purchase_requisitions','purchase_requisition_items','purchase_orders','purchase_order_items','customers',
   'pos_sessions','sales_orders','sales_order_items','sales_payments','recipes','recipe_versions','recipe_ingredients','production_plans',
   'production_orders','production_results','production_result_materials','accounting_accounts','journal_entries','budgets','budget_lines',
   'journal_entry_lines','integration_events','integration_attempts')),
  40,'The ERP exposes exactly 40 planned base tables');
select has_view('public','inventory_balances','Inventory balance view exists');
select has_view('public','sales_order_balances','Sales balance view exists');
select has_function('public','post_inventory_transaction',array['uuid'],'Inventory posting RPC exists');
select has_function('public','post_journal_entry',array['uuid'],'Journal posting RPC exists');
select has_function('public','checkout_sale',array['jsonb','jsonb'],'Checkout RPC exists');
select is((select count(*)::integer from branches),3,'Three branches are seeded');
select is((select count(*)::integer from roles),6,'Six roles are seeded');
select is((select count(*)::integer from user_profiles),7,'Seven Auth profiles are seeded');
select is((select count(*)::integer from employees where employee_code in ('EMP-001','EMP-002','EMP-009','EMP-011','EMP-014','EMP-018','EMP-022')),7,'Login employees keep canonical codes');
select is((select count(*)::integer from items where item_code in ('PRD-066','PRD-071')),2,'Different Banana Cake forms remain distinct');
select is((select count(*)::integer from pg_tables where schemaname='public' and rowsecurity),40,'RLS is enabled on all ERP tables');

select * from finish();
rollback;


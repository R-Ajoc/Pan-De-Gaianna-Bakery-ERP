begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_employee_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select employee_id from public.user_profiles where id = (select auth.uid()) and status = 'active'
$$;

create or replace function private.current_branch_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select e.branch_id from public.user_profiles p join public.employees e on e.id=p.employee_id
  where p.id=(select auth.uid()) and p.status='active'
$$;

create or replace function private.current_role_code()
returns text language sql stable security definer set search_path = '' as $$
  select r.code from public.user_profiles p join public.roles r on r.id=p.role_id
  where p.id=(select auth.uid()) and p.status='active' and r.is_active
$$;

create or replace function private.is_system_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.current_role_code() = 'ROL-01'), false)
$$;

create or replace function private.can_access_branch(p_branch_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_system_admin() or p_branch_id = private.current_branch_id(), false)
$$;

create or replace function private.has_permission(p_module text, p_action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_system_admin() or exists (
    select 1 from public.user_profiles p
    join public.role_permissions rp on rp.role_id=p.role_id
    where p.id=(select auth.uid()) and p.status='active'
      and rp.module_code=p_module and rp.action_code=p_action
  ), false)
$$;

create or replace function private.can_write(p_module text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_permission(p_module,'add') or private.has_permission(p_module,'edit') or private.has_permission(p_module,'delete')
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Enable RLS on every ERP table.
do $$ declare t text; begin
  foreach t in array array[
    'branches','roles','role_permissions','employees','user_profiles','documents','audit_logs',
    'items','branch_item_settings','inventory_transactions','inventory_transaction_lines','inventory_alerts',
    'shift_definitions','employee_daily_records','leave_requests','payroll_runs','payroll_items',
    'purchase_requisitions','purchase_requisition_items','purchase_orders','purchase_order_items',
    'customers','pos_sessions','sales_orders','sales_order_items','sales_payments',
    'recipes','recipe_versions','recipe_ingredients','production_plans','production_orders','production_results','production_result_materials',
    'accounting_accounts','journal_entries','journal_entry_lines','budgets','budget_lines',
    'integration_events','integration_attempts'
  ] loop execute format('alter table public.%I enable row level security',t); end loop;
end $$;

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;

-- Shared/master policies.
create policy branches_select on public.branches for select to authenticated
using (private.can_access_branch(id));
create policy branches_admin on public.branches for all to authenticated
using (private.is_system_admin()) with check (private.is_system_admin());

create policy roles_select on public.roles for select to authenticated using (true);
create policy roles_admin on public.roles for all to authenticated
using (private.is_system_admin()) with check (private.is_system_admin());
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);
create policy role_permissions_admin on public.role_permissions for all to authenticated
using (private.is_system_admin()) with check (private.is_system_admin());

create policy employees_select on public.employees for select to authenticated
using (id=private.current_employee_id() or (private.can_access_branch(branch_id) and (private.has_permission('hr','view') or private.has_permission('administration','view'))));
create policy employees_write on public.employees for all to authenticated
using (private.can_access_branch(branch_id) and private.can_write('hr'))
with check (private.can_access_branch(branch_id) and private.can_write('hr'));

create policy profiles_select on public.user_profiles for select to authenticated
using (id=(select auth.uid()) or private.is_system_admin() or (private.has_permission('administration','view') and exists (
  select 1 from public.employees e where e.id=user_profiles.employee_id and private.can_access_branch(e.branch_id))));
create policy profiles_admin on public.user_profiles for all to authenticated
using (private.is_system_admin()) with check (private.is_system_admin());

create policy documents_select on public.documents for select to authenticated
using (private.can_access_branch(branch_id));
create policy documents_insert on public.documents for insert to authenticated
with check (private.can_access_branch(branch_id) and uploaded_by=(select auth.uid()));
create policy documents_update on public.documents for update to authenticated
using (private.can_access_branch(branch_id) and (uploaded_by=(select auth.uid()) or private.is_system_admin()))
with check (private.can_access_branch(branch_id));
create policy documents_delete on public.documents for delete to authenticated
using (uploaded_by=(select auth.uid()) or private.is_system_admin());

create policy audit_select on public.audit_logs for select to authenticated
using ((branch_id is null or private.can_access_branch(branch_id)) and private.has_permission('administration','view'));
create policy audit_insert on public.audit_logs for insert to authenticated
with check (branch_id is null or private.can_access_branch(branch_id));

create policy items_select on public.items for select to authenticated
using (private.has_permission('inventory','view') or private.has_permission('sales','view') or private.has_permission('operations','view') or private.has_permission('purchasing','view'));
create policy items_write on public.items for all to authenticated
using (private.can_write('inventory')) with check (private.can_write('inventory'));

create policy accounts_select on public.accounting_accounts for select to authenticated
using (private.has_permission('finance','view'));
create policy accounts_write on public.accounting_accounts for all to authenticated
using (private.can_write('finance')) with check (private.can_write('finance'));

create policy recipes_select on public.recipes for select to authenticated
using (private.has_permission('operations','view') or private.has_permission('sales','view') or private.has_permission('inventory','view'));
create policy recipes_write on public.recipes for all to authenticated
using (private.can_write('operations')) with check (private.can_write('operations'));
create policy recipe_versions_select on public.recipe_versions for select to authenticated
using (private.has_permission('operations','view') or private.has_permission('sales','view') or private.has_permission('inventory','view'));
create policy recipe_versions_write on public.recipe_versions for all to authenticated
using (private.can_write('operations')) with check (private.can_write('operations'));
create policy recipe_ingredients_select on public.recipe_ingredients for select to authenticated
using (private.has_permission('operations','view') or private.has_permission('inventory','view'));
create policy recipe_ingredients_write on public.recipe_ingredients for all to authenticated
using (private.can_write('operations')) with check (private.can_write('operations'));

-- Direct branch-owned policies generated consistently.
do $$
declare r record;
begin
  for r in select * from (values
    ('branch_item_settings','inventory'),('inventory_transactions','inventory'),('inventory_alerts','inventory'),
    ('shift_definitions','hr'),('employee_daily_records','hr'),('leave_requests','hr'),('payroll_runs','hr'),
    ('purchase_requisitions','purchasing'),('purchase_orders','purchasing'),
    ('customers','sales'),('pos_sessions','sales'),('sales_orders','sales'),
    ('production_plans','operations'),('production_orders','operations'),
    ('journal_entries','finance'),('budgets','finance'),('integration_events','administration')
  ) as x(table_name,module_code)
  loop
    execute format('create policy %I on public.%I for select to authenticated using (private.can_access_branch(branch_id) and private.has_permission(%L,''view''))',r.table_name||'_select',r.table_name,r.module_code);
    execute format('create policy %I on public.%I for all to authenticated using (private.can_access_branch(branch_id) and private.can_write(%L)) with check (private.can_access_branch(branch_id) and private.can_write(%L))',r.table_name||'_write',r.table_name,r.module_code,r.module_code);
  end loop;
end $$;

-- Employee self-service additions.
create policy daily_self_select on public.employee_daily_records for select to authenticated
using (employee_id=private.current_employee_id());
create policy leave_self_select on public.leave_requests for select to authenticated
using (employee_id=private.current_employee_id());
create policy leave_self_insert on public.leave_requests for insert to authenticated
with check (employee_id=private.current_employee_id() and branch_id=private.current_branch_id() and status='pending');

-- Child-table policies follow their secured parent.
create policy inventory_lines_select on public.inventory_transaction_lines for select to authenticated using (exists (
  select 1 from public.inventory_transactions p where p.id=transaction_id and private.can_access_branch(p.branch_id) and private.has_permission('inventory','view')));
create policy inventory_lines_write on public.inventory_transaction_lines for all to authenticated using (exists (
  select 1 from public.inventory_transactions p where p.id=transaction_id and private.can_access_branch(p.branch_id) and private.can_write('inventory')))
with check (exists (select 1 from public.inventory_transactions p where p.id=transaction_id and private.can_access_branch(p.branch_id) and private.can_write('inventory')));

create policy payroll_items_select on public.payroll_items for select to authenticated using (
  employee_id=private.current_employee_id() or exists (select 1 from public.payroll_runs p where p.id=payroll_run_id and private.can_access_branch(p.branch_id) and private.has_permission('hr','view')));
create policy payroll_items_write on public.payroll_items for all to authenticated using (exists (
  select 1 from public.payroll_runs p where p.id=payroll_run_id and private.can_access_branch(p.branch_id) and private.can_write('hr')))
with check (exists (select 1 from public.payroll_runs p where p.id=payroll_run_id and private.can_access_branch(p.branch_id) and private.can_write('hr')));

do $$
declare r record;
begin
  for r in select * from (values
    ('purchase_requisition_items','requisition_id','purchase_requisitions','purchasing'),
    ('purchase_order_items','purchase_order_id','purchase_orders','purchasing'),
    ('sales_order_items','sales_order_id','sales_orders','sales'),
    ('sales_payments','sales_order_id','sales_orders','sales'),
    ('production_results','production_order_id','production_orders','operations'),
    ('journal_entry_lines','journal_entry_id','journal_entries','finance'),
    ('budget_lines','budget_id','budgets','finance'),
    ('integration_attempts','event_id','integration_events','administration')
  ) as x(child_table,fk_column,parent_table,module_code)
  loop
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.%I p where p.id=%I and private.can_access_branch(p.branch_id) and private.has_permission(%L,''view'')))',r.child_table||'_select',r.child_table,r.parent_table,r.fk_column,r.module_code);
    execute format('create policy %I on public.%I for all to authenticated using (exists (select 1 from public.%I p where p.id=%I and private.can_access_branch(p.branch_id) and private.can_write(%L))) with check (exists (select 1 from public.%I p where p.id=%I and private.can_access_branch(p.branch_id) and private.can_write(%L)))',r.child_table||'_write',r.child_table,r.parent_table,r.fk_column,r.module_code,r.parent_table,r.fk_column,r.module_code);
  end loop;
end $$;

create policy production_materials_select on public.production_result_materials for select to authenticated using (exists (
  select 1 from public.production_results r join public.production_orders o on o.id=r.production_order_id
  where r.id=production_result_id and private.can_access_branch(o.branch_id) and private.has_permission('operations','view')));
create policy production_materials_write on public.production_result_materials for all to authenticated using (exists (
  select 1 from public.production_results r join public.production_orders o on o.id=r.production_order_id
  where r.id=production_result_id and private.can_access_branch(o.branch_id) and private.can_write('operations')))
with check (exists (select 1 from public.production_results r join public.production_orders o on o.id=r.production_order_id
  where r.id=production_result_id and private.can_access_branch(o.branch_id) and private.can_write('operations')));

-- Storage bucket and policies.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('erp-documents','erp-documents',false,2097152,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy erp_documents_select on storage.objects for select to authenticated
using (bucket_id='erp-documents' and private.can_access_branch(((storage.foldername(name))[1])::uuid));
create policy erp_documents_insert on storage.objects for insert to authenticated
with check (bucket_id='erp-documents'
  and private.can_access_branch(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2])::uuid=(select auth.uid()));
create policy erp_documents_update on storage.objects for update to authenticated
using (bucket_id='erp-documents' and (owner_id=(select auth.uid())::text or private.is_system_admin()))
with check (bucket_id='erp-documents' and private.can_access_branch(((storage.foldername(name))[1])::uuid));
create policy erp_documents_delete on storage.objects for delete to authenticated
using (bucket_id='erp-documents' and (owner_id=(select auth.uid())::text or private.is_system_admin()));

-- Cross-table consistency.
create or replace function public.validate_branch_links()
returns trigger language plpgsql set search_path='' as $$
declare v_branch uuid;
begin
  if tg_table_name='employee_daily_records' then
    select branch_id into v_branch from public.employees where id=new.employee_id;
    if new.shift_id is not null and not exists(select 1 from public.shift_definitions s where s.id=new.shift_id and s.branch_id=new.branch_id) then
      raise exception 'Shift belongs to another branch';
    end if;
  elsif tg_table_name='leave_requests' then
    select branch_id into v_branch from public.employees where id=new.employee_id;
  elsif tg_table_name='purchase_orders' and new.requisition_id is not null then
    select branch_id into v_branch from public.purchase_requisitions where id=new.requisition_id;
  elsif tg_table_name='sales_orders' then
    select e.branch_id into v_branch from public.user_profiles p join public.employees e on e.id=p.employee_id where p.id=new.cashier_id;
    if new.pos_session_id is not null and not exists(select 1 from public.pos_sessions s where s.id=new.pos_session_id and s.branch_id=new.branch_id and s.cashier_id=new.cashier_id) then
      raise exception 'POS session belongs to another branch or cashier';
    end if;
    if new.customer_id is not null and not exists(select 1 from public.customers c where c.id=new.customer_id and c.branch_id=new.branch_id) then
      raise exception 'Customer belongs to another branch';
    end if;
  elsif tg_table_name='production_orders' then
    select branch_id into v_branch from public.production_plans where id=new.production_plan_id;
    if not exists(
      select 1 from public.production_plans p join public.recipe_versions rv on rv.id=new.recipe_version_id
      join public.recipes r on r.id=rv.recipe_id
      where p.id=new.production_plan_id and p.product_item_id=r.product_item_id and rv.status='approved'
    ) then raise exception 'Production order requires an approved recipe for the planned product'; end if;
  else return new;
  end if;
  if v_branch<>new.branch_id then raise exception 'Related records belong to different branches'; end if;
  return new;
end;
$$;
create trigger daily_branch_validate before insert or update on public.employee_daily_records for each row execute function public.validate_branch_links();
create trigger leave_branch_validate before insert or update on public.leave_requests for each row execute function public.validate_branch_links();
create trigger po_branch_validate before insert or update on public.purchase_orders for each row execute function public.validate_branch_links();
create trigger sales_order_branch_validate before insert or update on public.sales_orders for each row execute function public.validate_branch_links();
create trigger production_order_branch_validate before insert or update on public.production_orders for each row execute function public.validate_branch_links();

create or replace function public.validate_payroll_item()
returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.payroll_runs r join public.employees e on e.id=new.employee_id
                where r.id=new.payroll_run_id and r.branch_id=e.branch_id) then
    raise exception 'Payroll employee belongs to another branch';
  end if;
  return new;
end;
$$;
create trigger payroll_item_branch_validate before insert or update on public.payroll_items for each row execute function public.validate_payroll_item();

create or replace function public.validate_purchase_order_item()
returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select 1 from public.purchase_orders p where p.id=new.purchase_order_id and p.procurement_type='spot_purchase') then
    raise exception 'Only spot purchase orders may contain goods lines';
  end if;
  return new;
end;
$$;
create trigger purchase_order_item_type_validate before insert or update on public.purchase_order_items for each row execute function public.validate_purchase_order_item();

create or replace function public.validate_budget_journal_line()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.budget_line_id is not null and not exists(
    select 1 from public.budget_lines b where b.id=new.budget_line_id and b.expense_account_id=new.account_id
  ) then raise exception 'Budget journal line must use its budget expense account'; end if;
  return new;
end;
$$;
create trigger budget_journal_line_validate before insert or update on public.journal_entry_lines for each row execute function public.validate_budget_journal_line();

create or replace function public.protect_recipe_version()
returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then
    if old.status in ('approved','retired') then raise exception 'Approved recipe versions are immutable'; end if;
    return old;
  end if;
  if old.status='approved' and new.status='retired'
     and row(new.recipe_id,new.version_number,new.yield_quantity,new.yield_unit,new.instructions,new.created_by,new.created_at)
         is not distinct from row(old.recipe_id,old.version_number,old.yield_quantity,old.yield_unit,old.instructions,old.created_by,old.created_at) then return new; end if;
  if old.status in ('approved','retired') then raise exception 'Approved recipe versions are immutable'; end if;
  return new;
end;
$$;
create trigger recipe_versions_immutable before update or delete on public.recipe_versions for each row execute function public.protect_recipe_version();

-- Secure workflow RPCs. All validate auth, permission, branch and current state.
create or replace function public.review_purchase_order(p_order_id uuid, p_decision text, p_note text default '')
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.purchase_orders; v_actor uuid := (select auth.uid());
begin
  if p_decision not in ('approved','rejected') then raise exception 'Decision must be approved or rejected'; end if;
  select * into v from public.purchase_orders where id=p_order_id for update;
  if not found then raise exception 'Purchase order not found'; end if;
  if not private.can_access_branch(v.branch_id) or not private.has_permission('finance','edit') then raise exception 'Access denied'; end if;
  if v.status<>'pending_finance' then raise exception 'Purchase order is not pending Finance'; end if;
  if v.created_by=v_actor then raise exception 'Creator cannot review their own purchase order'; end if;
  if p_decision='rejected' and nullif(btrim(p_note),'') is null then raise exception 'Rejection requires a note'; end if;
  update public.purchase_orders set status=p_decision,finance_decided_by=v_actor,finance_decided_at=now(),finance_note=nullif(btrim(p_note),'') where id=p_order_id;
  return p_order_id;
end;
$$;

create or replace function public.review_recipe_version(p_version_id uuid, p_decision text, p_reason text default '')
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.recipe_versions; v_actor uuid := (select auth.uid());
begin
  if p_decision not in ('approved','rejected') then raise exception 'Decision must be approved or rejected'; end if;
  select * into v from public.recipe_versions where id=p_version_id for update;
  if not found then raise exception 'Recipe version not found'; end if;
  if not private.has_permission('operations','edit') then raise exception 'Access denied'; end if;
  if v.status<>'awaiting_approval' then raise exception 'Recipe is not awaiting approval'; end if;
  if v.created_by=v_actor then raise exception 'Recipe author cannot review their own version'; end if;
  if p_decision='rejected' and nullif(btrim(p_reason),'') is null then raise exception 'Rejection requires a reason'; end if;
  if p_decision='approved' then
    update public.recipe_versions set status='retired' where recipe_id=v.recipe_id and status='approved';
  end if;
  update public.recipe_versions set status=p_decision,review_decision=p_decision,reviewed_by=v_actor,reviewed_at=now(),review_reason=nullif(btrim(p_reason),'') where id=p_version_id;
  return p_version_id;
end;
$$;

create or replace function public.receive_purchase_order(
  p_order_id uuid, p_received_at timestamptz, p_invoice_document_id uuid,
  p_lines jsonb, p_discrepancy_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.purchase_orders; v_actor uuid := (select auth.uid()); v_tx uuid; v_doc_branch uuid; v_received numeric;
begin
  select * into v from public.purchase_orders where id=p_order_id for update;
  if not found then raise exception 'Purchase order not found'; end if;
  if not private.can_access_branch(v.branch_id) or not private.has_permission('purchasing','edit') then raise exception 'Access denied'; end if;
  if v.procurement_type<>'spot_purchase' or v.status<>'ordered' then raise exception 'Only ordered goods POs can be received'; end if;
  select branch_id into v_doc_branch from public.documents where id=p_invoice_document_id;
  if v_doc_branch is distinct from v.branch_id then raise exception 'Invoice document belongs to another branch'; end if;
  if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines)=0 then raise exception 'Receipt lines are required'; end if;

  update public.purchase_order_items i set
    received_quantity=(x.value->>'received_quantity')::numeric,
    rejected_quantity=coalesce((x.value->>'rejected_quantity')::numeric,0)
  from jsonb_array_elements(p_lines) x(value)
  where i.id=(x.value->>'purchase_order_item_id')::uuid and i.purchase_order_id=p_order_id;

  if exists (select 1 from public.purchase_order_items where purchase_order_id=p_order_id and received_quantity+rejected_quantity<>ordered_quantity) then
    raise exception 'Every PO line must account for its full ordered quantity';
  end if;

  select sum(received_quantity) into v_received from public.purchase_order_items where purchase_order_id=p_order_id;
  if v_received>0 then
    insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,occurred_at,created_by,notes)
    values ('RCV-'||v.po_code,v.branch_id,'purchase_receipt','purchasing','purchase_order',v.id,'purchase-receipt:'||v.id,'draft',p_received_at,v_actor,p_discrepancy_notes)
    returning id into v_tx;
    insert into public.inventory_transaction_lines(transaction_id,item_id,quantity,unit_cost_centavos)
    select v_tx,item_id,received_quantity,unit_price_centavos from public.purchase_order_items where purchase_order_id=p_order_id and received_quantity>0;
    perform public.post_inventory_transaction(v_tx);
  end if;
  update public.purchase_orders set status='received',received_at=p_received_at,invoice_document_id=p_invoice_document_id,
    discrepancy_notes=p_discrepancy_notes,inventory_transaction_id=v_tx where id=p_order_id;
  return v_tx;
end;
$$;

create or replace function public.checkout_sale(p_order jsonb, p_payment jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := (select auth.uid()); v_branch uuid := (p_order->>'branch_id')::uuid;
  v_order uuid; v_tx uuid; v_journal uuid; v_total bigint; v_amount bigint;
  v_type text := coalesce(p_order->>'order_type','walk_in'); v_cash_account uuid; v_credit_account uuid;
begin
  if not private.can_access_branch(v_branch) or not private.has_permission('sales','add') then raise exception 'Access denied'; end if;
  if jsonb_typeof(p_order->'items')<>'array' or jsonb_array_length(p_order->'items')=0 then raise exception 'Sale items are required'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_order->'items') x
    join public.items i on i.id=(x->>'item_id')::uuid
    where not i.is_sellable or not i.is_active or i.current_price_centavos<>(x->>'unit_price_centavos')::bigint
  ) then raise exception 'A product is inactive, not sellable, or has a changed price'; end if;
  select sum((x->>'quantity')::numeric*(x->>'unit_price_centavos')::bigint)::bigint into v_total from jsonb_array_elements(p_order->'items') x;
  v_amount := (p_payment->>'amount_centavos')::bigint;
  if v_amount<=0 or v_amount>v_total then raise exception 'Payment amount is outside the order total'; end if;
  if v_type='walk_in' and v_amount<>v_total then raise exception 'Walk-in payment must equal the order total'; end if;
  if v_type='pre_order' and v_amount*100 < v_total*(p_order->>'down_payment_percent')::integer then raise exception 'Deposit is below the required percentage'; end if;

  insert into public.sales_orders(order_code,receipt_code,branch_id,pos_session_id,cashier_id,customer_id,order_type,status,business_date,
    pickup_at,down_payment_percent,fulfillment_status,completed_at,notes)
  values (p_order->>'order_code',p_order->>'receipt_code',v_branch,nullif(p_order->>'pos_session_id','')::uuid,v_actor,
    nullif(p_order->>'customer_id','')::uuid,v_type,case when v_type='walk_in' then 'completed' else 'pending' end,
    coalesce((p_order->>'business_date')::date,current_date),nullif(p_order->>'pickup_at','')::timestamptz,
    nullif(p_order->>'down_payment_percent','')::smallint,case when v_type='pre_order' then 'confirmed' else null end,
    case when v_type='walk_in' then now() else null end,p_order->>'notes') returning id into v_order;
  insert into public.sales_order_items(sales_order_id,item_id,quantity,unit_price_centavos)
  select v_order,(x->>'item_id')::uuid,(x->>'quantity')::numeric,(x->>'unit_price_centavos')::bigint from jsonb_array_elements(p_order->'items') x;

  if v_type='walk_in' then
    insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,occurred_at,created_by)
    values ('STK-'||(p_order->>'order_code'),v_branch,'sale','sales','sales_order',v_order,'sale-stock:'||v_order,'draft',now(),v_actor) returning id into v_tx;
    insert into public.inventory_transaction_lines(transaction_id,item_id,quantity)
    select v_tx,(x->>'item_id')::uuid,-(x->>'quantity')::numeric from jsonb_array_elements(p_order->'items') x;
    perform public.post_inventory_transaction(v_tx);
    update public.sales_orders set inventory_transaction_id=v_tx where id=v_order;
  end if;

  select id into v_cash_account from public.accounting_accounts where account_code=case when p_payment->>'method'='cash' then 'CASH' else 'DIGITAL_CLEARING' end;
  select id into v_credit_account from public.accounting_accounts where account_code=case when v_type='pre_order' then 'CUSTOMER_DEPOSITS' else 'SALES' end;
  insert into public.journal_entries(entry_code,branch_id,entry_date,description,source_module,source_type,source_id,idempotency_key,status,created_by)
  values ('JE-'||(p_payment->>'payment_code'),v_branch,current_date,'Sales payment','sales','sales_payment',v_order,'sales-payment:'||v_order||':'||(p_payment->>'payment_code'),'draft',v_actor)
  returning id into v_journal;
  insert into public.journal_entry_lines(journal_entry_id,account_id,debit_centavos) values(v_journal,v_cash_account,v_amount);
  insert into public.journal_entry_lines(journal_entry_id,account_id,credit_centavos) values(v_journal,v_credit_account,v_amount);
  perform public.post_journal_entry(v_journal);
  insert into public.sales_payments(payment_code,sales_order_id,payment_type,purpose,method,amount_centavos,cash_tendered_centavos,change_centavos,
    external_reference,status,received_by,paid_at,journal_entry_id)
  values (p_payment->>'payment_code',v_order,'charge',case when v_type='pre_order' then 'pre_order_deposit' else 'full_payment' end,
    p_payment->>'method',v_amount,nullif(p_payment->>'cash_tendered_centavos','')::bigint,nullif(p_payment->>'change_centavos','')::bigint,
    nullif(p_payment->>'external_reference',''),'paid',v_actor,now(),v_journal);
  return v_order;
end;
$$;

create or replace function public.refund_sale(p_original_order_id uuid, p_refund jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_original public.sales_orders; v_actor uuid := (select auth.uid()); v_order uuid; v_tx uuid; v_journal uuid;
  v_total bigint; v_cash uuid; v_returns uuid;
begin
  select * into v_original from public.sales_orders where id=p_original_order_id for update;
  if not found then raise exception 'Original sale not found'; end if;
  if not private.can_access_branch(v_original.branch_id) or not private.has_permission('sales','edit') then raise exception 'Access denied'; end if;
  if v_original.status not in ('completed','refunded') then raise exception 'Only completed sales can be refunded'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_refund->'items') x
    left join public.sales_order_items oi on oi.sales_order_id=p_original_order_id and oi.item_id=(x->>'item_id')::uuid
    where oi.id is null or (x->>'quantity')::numeric > oi.quantity-coalesce((select sum(ri.quantity) from public.sales_orders ro join public.sales_order_items ri on ri.sales_order_id=ro.id where ro.original_order_id=p_original_order_id and ro.order_type='refund' and ri.item_id=oi.item_id),0)
  ) then raise exception 'Refund quantity exceeds the remaining sold quantity'; end if;
  select sum((x->>'quantity')::numeric*oi.unit_price_centavos)::bigint into v_total
  from jsonb_array_elements(p_refund->'items') x join public.sales_order_items oi on oi.sales_order_id=p_original_order_id and oi.item_id=(x->>'item_id')::uuid;
  insert into public.sales_orders(order_code,receipt_code,branch_id,cashier_id,order_type,original_order_id,status,business_date,completed_at,notes)
  values(p_refund->>'order_code',p_refund->>'receipt_code',v_original.branch_id,v_actor,'refund',p_original_order_id,'completed',current_date,now(),p_refund->>'reason') returning id into v_order;
  insert into public.sales_order_items(sales_order_id,item_id,quantity,unit_price_centavos)
  select v_order,oi.item_id,(x->>'quantity')::numeric,oi.unit_price_centavos from jsonb_array_elements(p_refund->'items') x
  join public.sales_order_items oi on oi.sales_order_id=p_original_order_id and oi.item_id=(x->>'item_id')::uuid;
  insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('STK-'||(p_refund->>'order_code'),v_original.branch_id,'sale_refund','sales','sales_refund',v_order,'sale-refund:'||v_order,'draft',v_actor) returning id into v_tx;
  insert into public.inventory_transaction_lines(transaction_id,item_id,quantity)
  select v_tx,(x->>'item_id')::uuid,(x->>'quantity')::numeric from jsonb_array_elements(p_refund->'items') x;
  perform public.post_inventory_transaction(v_tx);
  select id into v_cash from public.accounting_accounts where account_code='CASH';
  select id into v_returns from public.accounting_accounts where account_code='SALES_RETURNS';
  insert into public.journal_entries(entry_code,branch_id,entry_date,description,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('JE-'||(p_refund->>'payment_code'),v_original.branch_id,current_date,'Sales refund','sales','sales_refund',v_order,'sales-refund-journal:'||v_order,'draft',v_actor) returning id into v_journal;
  insert into public.journal_entry_lines(journal_entry_id,account_id,debit_centavos) values(v_journal,v_returns,v_total);
  insert into public.journal_entry_lines(journal_entry_id,account_id,credit_centavos) values(v_journal,v_cash,v_total);
  perform public.post_journal_entry(v_journal);
  insert into public.sales_payments(payment_code,sales_order_id,payment_type,purpose,method,amount_centavos,cash_tendered_centavos,change_centavos,status,received_by,journal_entry_id)
  values(p_refund->>'payment_code',v_order,'refund','refund','cash',v_total,v_total,0,'paid',v_actor,v_journal);
  update public.sales_orders set status='refunded' where id=p_original_order_id and not exists (
    select 1 from public.sales_order_items oi where oi.sales_order_id=p_original_order_id and oi.quantity > coalesce((select sum(ri.quantity) from public.sales_orders ro join public.sales_order_items ri on ri.sales_order_id=ro.id where ro.original_order_id=p_original_order_id and ro.order_type='refund' and ri.item_id=oi.item_id),0));
  update public.sales_orders set inventory_transaction_id=v_tx where id=v_order;
  return v_order;
end;
$$;

create or replace function public.collect_pre_order(p_order_id uuid, p_payment jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v public.sales_orders; v_actor uuid := (select auth.uid()); v_total bigint; v_paid bigint; v_balance bigint;
  v_tx uuid; v_journal uuid; v_cash uuid; v_deposits uuid; v_sales uuid;
begin
  select * into v from public.sales_orders where id=p_order_id for update;
  if not found then raise exception 'Pre-order not found'; end if;
  if not private.can_access_branch(v.branch_id) or not private.has_permission('sales','edit') then raise exception 'Access denied'; end if;
  if v.order_type<>'pre_order' or v.status<>'pending' or v.fulfillment_status<>'ready' then raise exception 'Pre-order is not ready for collection'; end if;
  select total_centavos into v_total from public.sales_order_totals where sales_order_id=p_order_id;
  select coalesce(sum(amount_centavos),0) into v_paid from public.sales_payments where sales_order_id=p_order_id and status='paid' and payment_type='charge';
  v_balance:=v_total-v_paid;
  if v_balance<0 then raise exception 'Pre-order is overpaid'; end if;
  if v_balance>0 and coalesce((p_payment->>'amount_centavos')::bigint,0)<>v_balance then raise exception 'Balance payment must equal the remaining balance'; end if;

  insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('STK-'||v.order_code,v.branch_id,'sale','sales','pre_order_collection',v.id,'preorder-stock:'||v.id,'draft',v_actor) returning id into v_tx;
  insert into public.inventory_transaction_lines(transaction_id,item_id,quantity)
  select v_tx,item_id,-quantity from public.sales_order_items where sales_order_id=p_order_id;
  perform public.post_inventory_transaction(v_tx);

  select id into v_cash from public.accounting_accounts where account_code=case when coalesce(p_payment->>'method','cash')='cash' then 'CASH' else 'DIGITAL_CLEARING' end;
  select id into v_deposits from public.accounting_accounts where account_code='CUSTOMER_DEPOSITS';
  select id into v_sales from public.accounting_accounts where account_code='SALES';
  insert into public.journal_entries(entry_code,branch_id,entry_date,description,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('JE-COLLECT-'||v.order_code,v.branch_id,current_date,'Pre-order collection','sales','pre_order_collection',v.id,'preorder-journal:'||v.id,'draft',v_actor) returning id into v_journal;
  if v_balance>0 then insert into public.journal_entry_lines(journal_entry_id,account_id,debit_centavos) values(v_journal,v_cash,v_balance); end if;
  if v_paid>0 then insert into public.journal_entry_lines(journal_entry_id,account_id,debit_centavos) values(v_journal,v_deposits,v_paid); end if;
  insert into public.journal_entry_lines(journal_entry_id,account_id,credit_centavos) values(v_journal,v_sales,v_total);
  perform public.post_journal_entry(v_journal);
  if v_balance>0 then
    insert into public.sales_payments(payment_code,sales_order_id,payment_type,purpose,method,amount_centavos,cash_tendered_centavos,change_centavos,external_reference,status,received_by,journal_entry_id)
    values(p_payment->>'payment_code',v.id,'charge','pre_order_balance',coalesce(p_payment->>'method','cash'),v_balance,
      nullif(p_payment->>'cash_tendered_centavos','')::bigint,nullif(p_payment->>'change_centavos','')::bigint,
      nullif(p_payment->>'external_reference',''),'paid',v_actor,v_journal);
  end if;
  update public.sales_orders set status='completed',fulfillment_status='collected',completed_at=now(),inventory_transaction_id=v_tx where id=v.id;
  return v.id;
end;
$$;

create or replace function public.start_production_order(p_order_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.production_orders; v_actor uuid := (select auth.uid()); v_tx uuid; v_yield numeric; v_recipe uuid;
begin
  select * into v from public.production_orders where id=p_order_id for update;
  if not found then raise exception 'Production order not found'; end if;
  if not private.can_access_branch(v.branch_id) or not private.has_permission('operations','edit') then raise exception 'Access denied'; end if;
  if v.status<>'ready' or v.material_issue_transaction_id is not null then raise exception 'Production order is not ready'; end if;
  select yield_quantity,recipe_id into v_yield,v_recipe from public.recipe_versions where id=v.recipe_version_id and status='approved';
  if not found then raise exception 'Approved recipe version not found'; end if;
  insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('USE-'||v.order_code,v.branch_id,'production_issue','operations','production_order',v.id,'production-start:'||v.id,'draft',v_actor) returning id into v_tx;
  insert into public.inventory_transaction_lines(transaction_id,item_id,quantity)
  select v_tx,item_id,-round(quantity*(v.planned_quantity/v_yield),3) from public.recipe_ingredients where recipe_version_id=v.recipe_version_id;
  perform public.post_inventory_transaction(v_tx);
  update public.production_orders set status='started',material_issue_transaction_id=v_tx,issued_by=v_actor,issued_at=now(),started_at=now() where id=v.id;
  return v_tx;
end;
$$;

create or replace function public.save_production_result(p_order_id uuid, p_result jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.production_orders; v_actor uuid := (select auth.uid()); v_result uuid; v_revision integer;
begin
  select * into v from public.production_orders where id=p_order_id for update;
  if not found then raise exception 'Production order not found'; end if;
  if not private.can_access_branch(v.branch_id) or not private.has_permission('operations','edit') then raise exception 'Access denied'; end if;
  if v.status not in ('started','results_saved') then raise exception 'Production order cannot accept results'; end if;
  select coalesce(max(revision),0)+1 into v_revision from public.production_results where production_order_id=p_order_id;
  insert into public.production_results(result_code,production_order_id,revision,accepted_quantity,defective_quantity,defect_reason,recorded_by,submitted_at,notes)
  values(p_result->>'result_code',p_order_id,v_revision,(p_result->>'accepted_quantity')::numeric,coalesce((p_result->>'defective_quantity')::numeric,0),
    nullif(p_result->>'defect_reason',''),v_actor,case when coalesce((p_result->>'submit')::boolean,false) then now() else null end,p_result->>'notes') returning id into v_result;
  insert into public.production_result_materials(production_result_id,item_id,issued_quantity,consumed_quantity,waste_quantity,returned_quantity,unit,waste_reason,return_reason)
  select v_result,(x->>'item_id')::uuid,(x->>'issued_quantity')::numeric,(x->>'consumed_quantity')::numeric,
    coalesce((x->>'waste_quantity')::numeric,0),coalesce((x->>'returned_quantity')::numeric,0),x->>'unit',nullif(x->>'waste_reason',''),nullif(x->>'return_reason','')
  from jsonb_array_elements(p_result->'materials') x;
  update public.production_orders set status=case when coalesce((p_result->>'submit')::boolean,false) then 'submitted' else 'results_saved' end where id=p_order_id;
  return v_result;
end;
$$;

create or replace function public.acknowledge_production_result(p_result_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_branch uuid; v_actor uuid := (select auth.uid());
begin
  select o.branch_id into v_branch from public.production_results r join public.production_orders o on o.id=r.production_order_id where r.id=p_result_id for update of r;
  if not found then raise exception 'Production result not found'; end if;
  if not private.can_access_branch(v_branch) or not private.has_permission('inventory','edit') then raise exception 'Access denied'; end if;
  update public.production_results set inventory_acknowledged_by=v_actor,inventory_acknowledged_at=now() where id=p_result_id and submitted_at is not null;
  if not found then raise exception 'Result has not been submitted'; end if;
  return p_result_id;
end;
$$;

create or replace function public.finalize_production_result(p_result_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_result public.production_results; v_order public.production_orders; v_actor uuid := (select auth.uid()); v_product uuid; v_tx uuid;
begin
  select * into v_result from public.production_results where id=p_result_id for update;
  if not found then raise exception 'Production result not found'; end if;
  select * into v_order from public.production_orders where id=v_result.production_order_id for update;
  if not private.can_access_branch(v_order.branch_id) or not private.has_permission('operations','edit') then raise exception 'Access denied'; end if;
  if v_result.submitted_at is null or v_result.inventory_acknowledged_at is null or v_result.finalized_at is not null then raise exception 'Result is not ready to finalize'; end if;
  select r.product_item_id into v_product from public.recipe_versions rv join public.recipes r on r.id=rv.recipe_id where rv.id=v_order.recipe_version_id;
  insert into public.inventory_transactions(transaction_code,branch_id,transaction_type,source_module,source_type,source_id,idempotency_key,status,created_by)
  values('OUT-'||v_result.result_code,v_order.branch_id,'production_output','operations','production_result',v_result.id,'production-finalize:'||v_result.id,'draft',v_actor) returning id into v_tx;
  insert into public.inventory_transaction_lines(transaction_id,item_id,quantity) values(v_tx,v_product,v_result.accepted_quantity);
  insert into public.inventory_transaction_lines(transaction_id,item_id,quantity)
  select v_tx,item_id,returned_quantity from public.production_result_materials where production_result_id=p_result_id and returned_quantity>0;
  perform public.post_inventory_transaction(v_tx);
  update public.production_results set output_inventory_transaction_id=v_tx,finalized_at=now() where id=p_result_id;
  update public.production_orders set status='completed',completed_at=now() where id=v_order.id;
  return v_tx;
end;
$$;

revoke execute on function public.post_inventory_transaction(uuid) from public, anon;
revoke execute on function public.post_journal_entry(uuid) from public, anon;
revoke execute on function public.review_purchase_order(uuid,text,text) from public, anon;
revoke execute on function public.review_recipe_version(uuid,text,text) from public, anon;
revoke execute on function public.receive_purchase_order(uuid,timestamptz,uuid,jsonb,text) from public, anon;
revoke execute on function public.checkout_sale(jsonb,jsonb) from public, anon;
revoke execute on function public.refund_sale(uuid,jsonb) from public, anon;
revoke execute on function public.collect_pre_order(uuid,jsonb) from public, anon;
revoke execute on function public.start_production_order(uuid) from public, anon;
revoke execute on function public.save_production_result(uuid,jsonb) from public, anon;
revoke execute on function public.acknowledge_production_result(uuid) from public, anon;
revoke execute on function public.finalize_production_result(uuid) from public, anon;
grant execute on function public.post_inventory_transaction(uuid),public.post_journal_entry(uuid),
  public.review_purchase_order(uuid,text,text),public.review_recipe_version(uuid,text,text),
  public.receive_purchase_order(uuid,timestamptz,uuid,jsonb,text),public.checkout_sale(jsonb,jsonb),public.refund_sale(uuid,jsonb),
  public.collect_pre_order(uuid,jsonb),
  public.start_production_order(uuid),public.save_production_result(uuid,jsonb),public.acknowledge_production_result(uuid),
  public.finalize_production_result(uuid) to authenticated;

commit;

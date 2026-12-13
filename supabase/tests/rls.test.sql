begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-000000000014","role":"authenticated"}';
select is(private.current_role_code(),'ROL-06','Cashier role resolves from Auth profile');
select is(private.current_branch_id(),'00000000-0000-0000-0000-000000000001'::uuid,'Cashier branch resolves');
select ok(private.has_permission('sales','view'),'Cashier can view Sales');
select ok(not private.has_permission('hr','view'),'Cashier cannot view HR');
select is((select count(*)::integer from branches),1,'Cashier sees only assigned branch');
select is((select count(*)::integer from sales_orders),6,'Cashier sees seeded branch sales');

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::integer from branches),3,'System Admin sees all branches');
select ok(private.is_system_admin(),'System Admin helper is true');

select * from finish();
rollback;


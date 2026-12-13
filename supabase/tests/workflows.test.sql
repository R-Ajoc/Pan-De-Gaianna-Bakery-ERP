begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);

select ok(not exists(select 1 from inventory_balances where quantity_on_hand<0),'Seeded inventory has no negative balance');
select ok(not exists(
  select 1 from journal_entries e join journal_entry_lines l on l.journal_entry_id=e.id where e.status='posted'
  group by e.id having sum(l.debit_centavos)<>sum(l.credit_centavos)
),'Every posted journal is balanced');
select is((select sum(total_centavos)::bigint from sales_order_totals),745000::bigint,'Six sample sales total PHP 7,450');
select is((select sum(amount_centavos)::bigint from sales_payments where payment_type='charge'),745000::bigint,'Payments reconcile to sample sales');
select is((select total_centavos from purchase_order_totals where purchase_order_id='62100000-0000-0000-0000-000000000002'),145000::bigint,'PO total is derived from its lines');
select is((select net_pay_centavos from payroll_items where payroll_run_id='60000000-0000-0000-0000-000000000032'),163800::bigint,'Payroll net pay is generated consistently');

insert into inventory_transactions(id,transaction_code,branch_id,transaction_type,source_module,source_type,idempotency_key,status,created_by)
values('a0000000-0000-0000-0000-000000000001','TEST-NEGATIVE','00000000-0000-0000-0000-000000000001','manual_adjustment','test','test','test:negative','draft','30000000-0000-0000-0000-000000000002');
insert into inventory_transaction_lines(transaction_id,item_id,quantity)
values('a0000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000001001',-999999);
select throws_ok($$select post_inventory_transaction('a0000000-0000-0000-0000-000000000001')$$,'Posting would create negative inventory','Negative inventory is rejected');

insert into journal_entries(id,entry_code,branch_id,entry_date,description,source_module,source_type,idempotency_key,status,created_by)
values('a1000000-0000-0000-0000-000000000001','TEST-UNBALANCED','00000000-0000-0000-0000-000000000001',current_date,'Unbalanced test','test','test','test:unbalanced','draft','30000000-0000-0000-0000-000000000002');
insert into journal_entry_lines(journal_entry_id,account_id,debit_centavos)
values('a1000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',100);
select throws_ok($$select post_journal_entry('a1000000-0000-0000-0000-000000000001')$$,'Journal entry is not balanced','Unbalanced journal is rejected');

select throws_ok($$update inventory_transactions set notes='changed' where id='61000000-0000-0000-0000-000000000001'$$,'Posted records are immutable; create a reversal','Posted inventory header is immutable');

select * from finish();
rollback;

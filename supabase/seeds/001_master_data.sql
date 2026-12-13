-- Canonical master data. Safe to re-run after migrations.
begin;

insert into public.branches(id,code,name,address,is_main) values
('00000000-0000-0000-0000-000000000001','BR-MAIN','Pres. Magsaysay (Main Branch)','Pres. Magsaysay Street',true),
('00000000-0000-0000-0000-000000000002','BR-ZAP','Zapatera Branch','Zapatera',false),
('00000000-0000-0000-0000-000000000003','BR-STN','Sto. Niño Branch','Sto. Niño',false)
on conflict (id) do nothing;

insert into public.roles(id,code,name,responsibility,is_system) values
('10000000-0000-0000-0000-000000000001','ROL-01','System Admin','Manages accounts, configuration, integrations and audit logs',true),
('10000000-0000-0000-0000-000000000002','ROL-02','Manager','Oversees all business modules and approvals',true),
('10000000-0000-0000-0000-000000000003','ROL-03','HR Staff','Manages employees and HR processes',true),
('10000000-0000-0000-0000-000000000004','ROL-04','Finance Staff','Manages financial records and reports',true),
('10000000-0000-0000-0000-000000000005','ROL-05','Baker','Handles production and ingredient use',true),
('10000000-0000-0000-0000-000000000006','ROL-06','Cashier','Handles counter sales',true)
on conflict (id) do nothing;

with matrix(role_code,module_code,actions) as (values
('ROL-01','dashboard',array['view','add','edit','delete','print']),('ROL-01','sales',array['view','add','edit','delete','print']),
('ROL-01','inventory',array['view','add','edit','delete','print']),('ROL-01','purchasing',array['view','add','edit','delete','print']),
('ROL-01','operations',array['view','add','edit','delete','print']),('ROL-01','finance',array['view','add','edit','delete','print']),
('ROL-01','hr',array['view','add','edit','delete','print']),('ROL-01','administration',array['view','add','edit','delete','print']),
('ROL-02','dashboard',array['view','add','edit','delete','print']),('ROL-02','sales',array['view','add','edit','delete','print']),
('ROL-02','inventory',array['view','add','edit','delete','print']),('ROL-02','purchasing',array['view','add','edit','delete','print']),
('ROL-02','operations',array['view','add','edit','delete','print']),('ROL-02','finance',array['view','add','edit','delete','print']),
('ROL-02','hr',array['view','add','edit','delete','print']),('ROL-02','administration',array['view']),
('ROL-03','dashboard',array['view']),('ROL-03','hr',array['view','add','edit','delete','print']),
('ROL-04','dashboard',array['view']),('ROL-04','sales',array['view','print']),('ROL-04','purchasing',array['view','print']),
('ROL-04','finance',array['view','add','edit','delete','print']),
('ROL-05','dashboard',array['view']),('ROL-05','inventory',array['view','add','edit','print']),('ROL-05','purchasing',array['view']),
('ROL-05','operations',array['view','add','edit','print']),
('ROL-06','dashboard',array['view']),('ROL-06','sales',array['view','add','edit','print']),('ROL-06','inventory',array['view']),('ROL-06','finance',array['view'])
)
insert into public.role_permissions(role_id,module_code,action_code)
select r.id,m.module_code,a from matrix m join public.roles r on r.code=m.role_code cross join lateral unnest(m.actions) a
on conflict do nothing;

-- Administration/Auth employees are authoritative. HR/Finance-only people use EMP-101 onward.
insert into public.employees(id,employee_code,branch_id,first_name,last_name,position,employment_type,daily_rate_centavos,hire_date,work_email,status) values
('20000000-0000-0000-0000-000000000001','EMP-001','00000000-0000-0000-0000-000000000001','Mia','Santos','Manager','full_time',65000,'2024-01-08','mia.santos@gmail.com','active'),
('20000000-0000-0000-0000-000000000002','EMP-002','00000000-0000-0000-0000-000000000001','Carlo','Dizon','System Admin','full_time',65000,'2024-01-08','carlo.d@gmail.com','active'),
('20000000-0000-0000-0000-000000000009','EMP-009','00000000-0000-0000-0000-000000000001','Joy','Villanueva','HR Staff','full_time',55000,'2024-02-01','joy.v@gmail.com','active'),
('20000000-0000-0000-0000-000000000011','EMP-011','00000000-0000-0000-0000-000000000001','Ben','Ramos','Finance Staff','full_time',55000,'2024-02-01','ben.r@gmail.com','active'),
('20000000-0000-0000-0000-000000000014','EMP-014','00000000-0000-0000-0000-000000000001','Paolo','Reyes','Cashier','full_time',30000,'2024-03-01','paolo.r@gmail.com','active'),
('20000000-0000-0000-0000-000000000018','EMP-018','00000000-0000-0000-0000-000000000001','Ana','Mendoza','Baker','full_time',30000,'2024-03-01','ana.m@gmail.com','active'),
('20000000-0000-0000-0000-000000000022','EMP-022','00000000-0000-0000-0000-000000000001','Rico','Bautista','Cashier','full_time',30000,'2024-03-01','rico.b@gmail.com','inactive'),
('20000000-0000-0000-0000-000000000101','EMP-101','00000000-0000-0000-0000-000000000001','Maria','Santos','Head Baker','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000102','EMP-102','00000000-0000-0000-0000-000000000002','Carlo','Reyes','Cashier','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000103','EMP-103','00000000-0000-0000-0000-000000000003','Ana','Lim','Assistant Baker','full_time',30000,'2024-01-01',null,'on_leave'),
('20000000-0000-0000-0000-000000000104','EMP-104','00000000-0000-0000-0000-000000000001','Ana','Dela Cruz','Bakery Staff','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000105','EMP-105','00000000-0000-0000-0000-000000000001','Jose','Villanueva','Bakery Staff','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000106','EMP-106','00000000-0000-0000-0000-000000000001','Liza','Bautista','Bakery Staff','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000107','EMP-107','00000000-0000-0000-0000-000000000001','Ramon','Garcia','Bakery Staff','full_time',30000,'2024-01-01',null,'active'),
('20000000-0000-0000-0000-000000000108','EMP-108','00000000-0000-0000-0000-000000000001','Grace','Mendoza','Bakery Staff','full_time',30000,'2024-01-01',null,'active')
on conflict (id) do nothing;

-- Canonical ingredients and supplies.
insert into public.items(id,item_code,item_type,name,category,stock_unit,is_perishable) values
('40000000-0000-0000-0000-000000001001','ING-001','ingredient','Bread flour','Flours & Starches','kg',false),
('40000000-0000-0000-0000-000000001002','ING-002','ingredient','White sugar','Sugars & Sweeteners','kg',false),
('40000000-0000-0000-0000-000000001003','ING-003','ingredient','Butter','Fats & Oils','kg',true),
('40000000-0000-0000-0000-000000001004','ING-004','ingredient','Instant yeast','Leavening Agents','kg',false),
('40000000-0000-0000-0000-000000001005','ING-005','ingredient','Salt','Seasonings','kg',false),
('40000000-0000-0000-0000-000000001006','ING-006','ingredient','Milk powder','Dairy & Eggs','kg',true),
('40000000-0000-0000-0000-000000001007','ING-007','ingredient','Cocoa powder','Flavorings & Fillings','kg',false),
('40000000-0000-0000-0000-000000001008','ING-008','ingredient','Eggs','Dairy & Eggs','piece',true),
('40000000-0000-0000-0000-000000001009','ING-009','ingredient','Baking powder','Leavening Agents','kg',false),
('40000000-0000-0000-0000-000000001010','ING-010','ingredient','Cooking oil','Fats & Oils','liter',false),
('40000000-0000-0000-0000-000000001011','ING-011','ingredient','Margarine','Fats & Oils','kg',true),
('40000000-0000-0000-0000-000000001012','ING-012','ingredient','Evaporated milk','Dairy & Eggs','can',true),
('40000000-0000-0000-0000-000000001013','ING-013','ingredient','Brown sugar','Sugars & Sweeteners','kg',false),
('40000000-0000-0000-0000-000000001014','ING-014','ingredient','Water','Liquids','liter',false),
('40000000-0000-0000-0000-000000001015','ING-015','ingredient','Vanilla extract','Flavorings & Fillings','ml',false),
('40000000-0000-0000-0000-000000001016','ING-016','ingredient','Reusable day-old bread','Recovered Materials','kg',false)
on conflict (id) do nothing;

-- Canonical products. Different selling forms remain distinct master items.
insert into public.items(id,item_code,item_type,name,category,stock_unit,selling_unit,current_price_centavos,is_sellable,is_active) values
('40000000-0000-0000-0000-000000002001','PRD-001','finished_product','Pandesal','Bread','piece','per piece',500,true,true),
('40000000-0000-0000-0000-000000002002','PRD-002','finished_product','Spanish Bread','Bread','piece','per piece',1000,true,true),
('40000000-0000-0000-0000-000000002003','PRD-003','finished_product','Ensaymada','Specialty Breads & Packs','piece','per piece',1200,true,true),
('40000000-0000-0000-0000-000000002016','PRD-016','finished_product','Choco German','Specialty Breads & Packs','pack','per pack',1200,true,true),
('40000000-0000-0000-0000-000000002056','PRD-056','finished_product','Choco Lanay','Sweet Treats & Snacks','piece','per piece',700,true,true),
('40000000-0000-0000-0000-000000002057','PRD-057','finished_product','Crinkles','Sweet Treats & Snacks','piece','per piece',700,true,true),
('40000000-0000-0000-0000-000000002058','PRD-058','finished_product','Donut','Sweet Treats & Snacks','piece','per piece',700,true,true),
('40000000-0000-0000-0000-000000002059','PRD-059','finished_product','Polvoron','Sweet Treats & Snacks','piece','per piece',700,true,true),
('40000000-0000-0000-0000-000000002060','PRD-060','finished_product','Shakoy','Sweet Treats & Snacks','piece','per piece',700,true,true),
('40000000-0000-0000-0000-000000002061','PRD-061','finished_product','Pan Burikat','Sweet Treats & Snacks','piece','per piece',800,true,true),
('40000000-0000-0000-0000-000000002062','PRD-062','finished_product','Kingroll','Specialty Breads & Packs','pack','per pack',1200,true,true),
('40000000-0000-0000-0000-000000002063','PRD-063','finished_product','Papaya','Specialty Breads & Packs','piece','per piece',1200,true,true),
('40000000-0000-0000-0000-000000002064','PRD-064','finished_product','Raisin Bread','Specialty Breads & Packs','piece','per piece',1200,true,true),
('40000000-0000-0000-0000-000000002065','PRD-065','finished_product','Star Bread','Specialty Breads & Packs','piece','per piece',1200,true,true),
('40000000-0000-0000-0000-000000002066','PRD-066','finished_product','Banana Cake Slice','Premium Pastries','slice','per slice',1500,true,true),
('40000000-0000-0000-0000-000000002067','PRD-067','finished_product','Torta','Premium Pastries','piece','per piece',1500,true,true),
('40000000-0000-0000-0000-000000002068','PRD-068','finished_product','Cinnamon Roll','Premium Pastries','piece','per piece',1800,true,true),
('40000000-0000-0000-0000-000000002069','PRD-069','finished_product','Pan de Leche','Premium Pastries','pack','per pack',2800,true,true),
('40000000-0000-0000-0000-000000002070','PRD-070','finished_product','Sliced Bread','Loaves & Whole Cakes','loaf','per loaf',6000,true,true),
('40000000-0000-0000-0000-000000002071','PRD-071','finished_product','Banana Cake Whole','Loaves & Whole Cakes','cake','whole cake',12000,true,true),
('40000000-0000-0000-0000-000000002072','PRD-072','finished_product','Softdrinks','Beverages','bottle','per bottle',2000,true,true),
('40000000-0000-0000-0000-000000002073','PRD-073','finished_product','Water Bottle','Beverages','bottle','per bottle',2500,true,true),
('40000000-0000-0000-0000-000000002074','PRD-074','finished_product','Pudding Bread','Additional Recipes','piece','per piece',null,false,true)
on conflict (id) do nothing;

insert into public.branch_item_settings(branch_id,item_id,reorder_level,target_level,storage_location)
select b.id,i.id,
  case when i.item_type='ingredient' then 3 else 5 end,
  case when i.item_type='ingredient' then 30 else 100 end,
  case when i.is_perishable then 'Cold chiller' when i.item_type='ingredient' then 'Dry storage' else 'Sales floor' end
from public.branches b cross join public.items i
on conflict do nothing;

insert into public.accounting_accounts(id,account_code,name,account_type,is_cash) values
('50000000-0000-0000-0000-000000000001','CASH','Cash on Hand','asset',true),
('50000000-0000-0000-0000-000000000002','DIGITAL_CLEARING','Digital Payment Clearing','asset',false),
('50000000-0000-0000-0000-000000000003','EQUITY','Owner Equity','equity',false),
('50000000-0000-0000-0000-000000000004','SALES','Sales Income','income',false),
('50000000-0000-0000-0000-000000000005','CUSTOMER_DEPOSITS','Customer Deposits','liability',false),
('50000000-0000-0000-0000-000000000006','SALES_RETURNS','Sales Returns','expense',false),
('50000000-0000-0000-0000-000000000007','INGREDIENTS','Ingredients and Supplies','expense',false),
('50000000-0000-0000-0000-000000000008','SALARIES','Salaries','expense',false),
('50000000-0000-0000-0000-000000000009','UTILITIES','Utilities','expense',false),
('50000000-0000-0000-0000-000000000010','RENT','Rent','expense',false)
on conflict (id) do nothing;

commit;

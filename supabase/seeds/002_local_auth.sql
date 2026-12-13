-- LOCAL DEVELOPMENT ONLY. Do not apply these shared demo passwords to production.
begin;

insert into auth.users (
  instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at,
  confirmation_token,recovery_token,email_change_token_new,email_change
) values
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000001','authenticated','authenticated','mia.santos@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-001"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000002','authenticated','authenticated','carlo.d@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-002"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000009','authenticated','authenticated','joy.v@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-009"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000011','authenticated','authenticated','ben.r@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-011"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000014','authenticated','authenticated','paolo.r@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-014"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000018','authenticated','authenticated','ana.m@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-018"}',now(),now(),'','','',''),
('00000000-0000-0000-0000-000000000000','30000000-0000-0000-0000-000000000022','authenticated','authenticated','rico.b@gmail.com',extensions.crypt('Admin12345',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"employee_code":"EMP-022"}',now(),now(),'','','','')
on conflict (id) do nothing;

insert into auth.identities(id,provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at) values
('31000000-0000-0000-0000-000000000001','mia.santos@gmail.com','30000000-0000-0000-0000-000000000001','{"sub":"30000000-0000-0000-0000-000000000001","email":"mia.santos@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000002','carlo.d@gmail.com','30000000-0000-0000-0000-000000000002','{"sub":"30000000-0000-0000-0000-000000000002","email":"carlo.d@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000009','joy.v@gmail.com','30000000-0000-0000-0000-000000000009','{"sub":"30000000-0000-0000-0000-000000000009","email":"joy.v@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000011','ben.r@gmail.com','30000000-0000-0000-0000-000000000011','{"sub":"30000000-0000-0000-0000-000000000011","email":"ben.r@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000014','paolo.r@gmail.com','30000000-0000-0000-0000-000000000014','{"sub":"30000000-0000-0000-0000-000000000014","email":"paolo.r@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000018','ana.m@gmail.com','30000000-0000-0000-0000-000000000018','{"sub":"30000000-0000-0000-0000-000000000018","email":"ana.m@gmail.com"}','email',now(),now(),now()),
('31000000-0000-0000-0000-000000000022','rico.b@gmail.com','30000000-0000-0000-0000-000000000022','{"sub":"30000000-0000-0000-0000-000000000022","email":"rico.b@gmail.com"}','email',now(),now(),now())
on conflict (provider_id,provider) do nothing;

insert into public.user_profiles(id,employee_id,role_id,status) values
('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','active'),
('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','active'),
('30000000-0000-0000-0000-000000000009','20000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000003','active'),
('30000000-0000-0000-0000-000000000011','20000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000004','active'),
('30000000-0000-0000-0000-000000000014','20000000-0000-0000-0000-000000000014','10000000-0000-0000-0000-000000000006','active'),
('30000000-0000-0000-0000-000000000018','20000000-0000-0000-0000-000000000018','10000000-0000-0000-0000-000000000005','active'),
('30000000-0000-0000-0000-000000000022','20000000-0000-0000-0000-000000000022','10000000-0000-0000-0000-000000000006','deactivated')
on conflict (id) do nothing;

commit;

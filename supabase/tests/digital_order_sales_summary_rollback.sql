-- Test the report with synthetic orders and roll back all fixture writes.
begin;
select set_config('runa.order_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('64caf4ad-af31-4687-af6a-1d4ace0ab454','runa-sales-member@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('64caf4ad-af31-4687-af6a-1d4ace0ab454','member');

insert into public.runa_digital_orders(
  id,user_id,customer_email,item_kind,item_id,item_title,price_rappen,billing_period,state,requested_at,resolved_at,payment_reference
)
select gen_random_uuid(),'64caf4ad-af31-4687-af6a-1d4ace0ab454','runa-sales-member@example.invalid',
  fixture.kind,gen_random_uuid()::text,'Synthetic offer',fixture.rappen,
  case when fixture.kind='package' then 'monat' end,fixture.state,timestamptz '2026-03-01 08:00Z',
  fixture.resolved_at,case when fixture.state='completed' then 'SYNTHETIC' end
from (values
  ('course',1000,'completed',timestamptz '2026-03-28 23:00:00Z'),
  ('course',2000,'completed',timestamptz '2026-03-29 21:59:59Z'),
  ('audio',250,'completed',timestamptz '2026-03-29 03:00:00Z'),
  ('package',4000,'completed',timestamptz '2026-03-29 12:00:00Z'),
  ('course',8000,'completed',timestamptz '2026-03-28 22:59:59Z'),
  ('course',9000,'completed',timestamptz '2026-03-29 22:00:00Z'),
  ('course',7000,'cancelled',timestamptz '2026-03-29 10:00:00Z'),
  ('course',6000,'requested',null)
) as fixture(kind,rappen,state,resolved_at);

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.order_admin');
  member_id text := '64caf4ad-af31-4687-af6a-1d4ace0ab454';
  day date := '2026-03-29';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  if exists (
    select e.item_kind from (values ('course',2,3000),('audio',1,250),('package',1,4000)) e(item_kind,order_count,amount_rappen)
    left join public.runa_admin_digital_order_sales(day,day) s using (item_kind)
    where s.order_count is distinct from e.order_count or s.amount_rappen is distinct from e.amount_rappen
  ) or (select count(*) from public.runa_admin_digital_order_sales(day,day)) <> 3 then
    raise exception 'Wrong grouped totals or Zurich date boundaries';
  end if;
  if exists(select 1 from public.runa_admin_digital_order_sales(date '1900-01-01',date '1900-01-01')) then
    raise exception 'Unexpected row in an empty result';
  end if;
  begin
    perform public.runa_admin_digital_order_sales(day+1,day);
    raise exception 'Reversed reporting period accepted';
  exception when invalid_parameter_value then null;
  end;

  perform set_config('request.jwt.claim.sub',member_id,true);
  begin
    perform public.runa_admin_digital_order_sales(day,day);
    raise exception 'Report was available to a member';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','',true);
  begin
    perform public.runa_admin_digital_order_sales(day,day);
    raise exception 'Report was available without an identity';
  exception when insufficient_privilege then null;
  end;
end;
$test$;
reset role;
rollback;

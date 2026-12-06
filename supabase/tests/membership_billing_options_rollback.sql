-- Test with synthetic member and package records. All changes are rolled back.
begin;
select set_config('runa.test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1), true);
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('d4c49f6c-f1e4-4881-9bd8-ad8fc5d962c3','runa-abopreis@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values ('d4c49f6c-f1e4-4881-9bd8-ad8fc5d962c3','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.test_admin');
  learner text := 'd4c49f6c-f1e4-4881-9bd8-ad8fc5d962c3';
  target_package uuid := '350c96e0-05ac-44ef-8f6e-a1241dc03b96';
  old_package uuid := '65044c42-91ac-42c3-bd59-7aace06e19b4';
  order_id uuid := '8f869644-6f0e-417b-a0fd-11f78a0a1843';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;
  insert into public.runa_membership_packages(id,name,billing_period,price_rappen,monthly_price_rappen,
    half_yearly_price_rappen,yearly_price_rappen,active_periods,recommended_period)
  values (target_package,'Test Abo-Varianten','einmalig',0,2000,10000,18000,array['monat','halbjahr','jahr'],'jahr');
  insert into public.runa_membership_packages(id,name,billing_period,price_rappen)
  values (old_package,'Test bisheriges Abo','monat',2900);
  update public.runa_membership_packages set listed=true where id in (target_package,old_package);

  perform set_config('request.jwt.claim.sub',learner,true);
  if (select count(*) from public.runa_digital_offer('package',target_package::text)) <> 3
    or not exists (select 1 from public.runa_digital_offer('package',old_package::text)
      where billing_period='monat' and price_rappen=2900) then
    raise exception 'Active and legacy prices incorrect';
  end if;
  update public.runa_membership_packages set yearly_price_rappen=1 where id=target_package;
  if found then raise exception 'Member changed package prices'; end if;
  if public.runa_request_digital_order(order_id,'package',target_package::text,2000,'halbjahr') <> 'changed' then
    raise exception 'Wrong price was accepted';
  end if;
  if public.runa_request_digital_order(order_id,'package',target_package::text,10000,'halbjahr') <> 'requested' then
    raise exception 'Selected period could not be requested';
  end if;
  if not exists(select 1 from public.runa_digital_orders where id=order_id and billing_period='halbjahr' and price_rappen=10000) then
    raise exception 'Selected period or price snapshot incorrect';
  end if;

  perform set_config('request.jwt.claim.sub',admin_id,true);
  update public.runa_membership_packages set active_periods=array['monat','jahr'] where id=target_package;
  if public.runa_resolve_digital_order(order_id,'complete','SYNTHETIC-ABO') <> 'completed' then
    raise exception 'Existing order could not be completed after disabling the period';
  end if;

  perform set_config('request.jwt.claim.sub',learner,true);
  if exists(select 1 from public.runa_digital_offer('package',target_package::text) where billing_period='halbjahr')
    or not exists(select 1 from public.runa_membership_assignments a where a.package_id=target_package and a.user_id=learner::uuid
      and a.expires_at = ((now() at time zone 'Europe/Zurich') + interval '6 months') at time zone 'Europe/Zurich')
  then raise exception 'Disabled plan or six-month access incorrect'; end if;
end;
$test$;
reset role;
rollback;

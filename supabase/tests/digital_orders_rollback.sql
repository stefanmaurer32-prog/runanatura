-- This fixture transaction rolls back every write.
begin;
select set_config('runa.order_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('7f64a837-848d-45e4-9eb8-740931feb045','runa-order-a@example.invalid',now(),false),
 ('9cb9eb2a-0781-4750-aa0a-175de92992ed','runa-order-b@example.invalid',now(),false);
insert into public.user_roles(user_id,role) values
 ('7f64a837-848d-45e4-9eb8-740931feb045','member'),
 ('9cb9eb2a-0781-4750-aa0a-175de92992ed','member');
insert into public.runa_audio_entries(id,kind,title,audio_key,uploaded_at,visible,price_rappen)
values ('559569ed-ec4a-4e78-9c2d-1abf752c5625','mp3','Anfrage-Meditation',
  'audiothek/559569ed-ec4a-4e78-9c2d-1abf752c5625/' || repeat('a',64) || '.mp3',now(),true,900);

set local role authenticated;
do $test$
declare
  a text := '7f64a837-848d-45e4-9eb8-740931feb045';
  b text := '9cb9eb2a-0781-4750-aa0a-175de92992ed';
  test_package uuid := '9295884a-8d12-4e98-aa65-c939860c6461';
  course_id text := '36b0f931-f03d-4a2d-aa08-606bb7d343a6';
  audio_id text := '559569ed-ec4a-4e78-9c2d-1abf752c5625';
  package_order uuid := '5e75639b-851c-4daf-8fbb-48d9f9070841';
  course_order uuid := '1fc20b7c-c881-4d9c-9229-ce44aeec22f0';
  audio_order uuid := '80e11477-7983-4937-8753-3e16a1db58a8';
  expires_initial timestamptz;
begin
  perform set_config('request.jwt.claim.sub',current_setting('runa.order_admin'),true);
  if not public.is_admin() then raise exception 'Missing admin fixture'; end if;
  insert into public.runa_membership_packages(id,name,price_rappen,billing_period) values(test_package,'Anfragepaket',2300,'monat');
  update public.runa_membership_packages p set listed=true where p.id=test_package;
  insert into public.runa_course_drafts(slug,title,body) values(course_id,'Anfragekurs','Geschützter Inhalt');
  insert into public.runa_course_access_settings(slug,price_rappen) values(course_id,2900);
  if not public.runa_set_course_publication(course_id,1,true) then raise exception 'Course could not be published'; end if;

  perform set_config('request.jwt.claim.sub',a,true);
  if public.runa_request_digital_order(package_order,'package',test_package::text,2299,'monat')<>'changed'
    or public.runa_request_digital_order(package_order,'package',test_package::text,2300,'monat')<>'requested'
    or public.runa_request_digital_order(gen_random_uuid(),'package',test_package::text,2300,'monat')<>'existing'
    or public.runa_request_digital_order(course_order,'course',course_id,2900,null)<>'requested'
    or public.runa_request_digital_order(audio_order,'audio',audio_id,900,null)<>'requested' then
    raise exception 'Price snapshot or deduplication failed';
  end if;
  if public.runa_resolve_digital_order(package_order,'complete','TEST-PRIVATE')<>'unavailable'
    or exists(select 1 from public.runa_course_publications where slug=course_id)
    or exists(select 1 from public.runa_playable_audio(audio_id)) then
    raise exception 'A member got access before payment confirmation';
  end if;

  perform set_config('request.jwt.claim.sub',b,true);
  if exists(select 1 from public.runa_digital_orders where id=package_order)
    or public.runa_resolve_digital_order(package_order,'cancel')<>'unavailable' then
    raise exception 'Another member could see or cancel the order';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.order_admin'),true);
  if public.runa_resolve_digital_order(course_order,'complete',null)<>'reference' then
    raise exception 'Successful fulfillment without a reference';
  end if;

  update public.runa_membership_packages p set price_rappen=2800 where p.id=test_package;
  if public.runa_resolve_digital_order(package_order,'complete','TEST-PKG')<>'completed'
    or public.runa_resolve_digital_order(course_order,'complete','TEST-KURS')<>'completed'
    or public.runa_resolve_digital_order(audio_order,'complete','TEST-AUDIO')<>'completed' then
    raise exception 'Admin fulfillment failed';
  end if;
  select m.expires_at into expires_initial from public.runa_membership_assignments m where m.package_id=test_package and m.user_id=a::uuid;
  if expires_initial is null or expires_initial<=now()
    or not exists(select 1 from public.runa_digital_orders where id=package_order and price_rappen=2300 and state='completed')
    or public.runa_resolve_digital_order(package_order,'complete','TEST-PKG')<>'completed'
    or (select m.expires_at from public.runa_membership_assignments m where m.package_id=test_package and m.user_id=a::uuid)<>expires_initial then
    raise exception 'Repeat marked another period or overwrote the quoted price';
  end if;

  perform set_config('request.jwt.claim.sub',a,true);
  if not exists(select 1 from public.runa_course_publications where slug=course_id)
    or not exists(select 1 from public.runa_playable_audio(audio_id))
    or public.runa_resolve_digital_order(course_order,'cancel')<>'conflict' then
    raise exception 'Order fulfillment did not grant access';
  end if;
end;
$test$;
reset role;
rollback;
select 'passed' as digital_orders_rollback, booking_mode from public.booking_security_settings where id=1;

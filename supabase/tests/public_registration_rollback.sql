begin;
insert into auth.users (id,email,email_confirmed_at,is_anonymous)
values
 ('e5b20833-c679-47b4-8fde-036315604e3c','registrierung-a@example.invalid',null,false),
 ('f371306e-bf53-49f2-b0a5-c62c061b8104','registrierung-b@example.invalid',now(),false);

select set_config('runa.qa_registration_terms', public.get_current_legal_documents()::jsonb#>>'{agb,document_id}',true);
select set_config('runa.qa_registration_privacy', public.get_current_legal_documents()::jsonb#>>'{privacy,document_id}',true);

set local role service_role;
insert into public.runa_registration_consents (user_id,email,terms_document_id,privacy_document_id)
values ('e5b20833-c679-47b4-8fde-036315604e3c','registrierung-a@example.invalid',
  current_setting('runa.qa_registration_terms')::uuid,current_setting('runa.qa_registration_privacy')::uuid);
reset role;

do $test$
begin
  if has_function_privilege('anon','public.activate_runa_registration()','execute')
    or has_table_privilege('authenticated','public.runa_registration_consents','select')
    or has_table_privilege('authenticated','public.runa_registration_consents','insert') then
    raise exception 'Registration grant exposes private consent';
  end if;
end;
$test$;

set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claim.sub','e5b20833-c679-47b4-8fde-036315604e3c',true);
  if public.activate_runa_registration() then
    raise exception 'Unconfirmed account was activated';
  end if;
  perform set_config('request.jwt.claim.sub','f371306e-bf53-49f2-b0a5-c62c061b8104',true);
  if public.activate_runa_registration() then
    raise exception 'Account without consent was activated';
  end if;
end;
$test$;
reset role;

update auth.users set email_confirmed_at=now() where id='e5b20833-c679-47b4-8fde-036315604e3c';
set local role authenticated;
select set_config('request.jwt.claim.sub','e5b20833-c679-47b4-8fde-036315604e3c',true) is not null;
do $test$
begin
  if not public.activate_runa_registration() then
    raise exception 'Confirmed consent did not activate';
  end if;
  if not exists (select 1 from public.user_roles where user_id=auth.uid() and role='member')
    or public.is_admin() then
    raise exception 'Registration did not grant exactly the member role';
  end if;
end;
$test$;
reset role;

delete from public.user_roles where user_id='e5b20833-c679-47b4-8fde-036315604e3c';
set local role authenticated;
do $test$
begin
  if public.activate_runa_registration() then
    raise exception 'Registration restored a revoked role';
  end if;
end;
$test$;
reset role;
rollback;
select 'passed' as public_registration_rollback, booking_mode from public.booking_security_settings where id=1;

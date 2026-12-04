-- Run as the database owner. No users, invitations or role changes are kept.
begin;
select set_config('runa.invite_admin', (
  select user_id::text from public.user_roles where role in ('admin', 'superadmin') limit 1
), true) is not null as administrator_available;

insert into auth.users (id, email, email_confirmed_at, is_anonymous)
values
  ('d63f063c-b821-445e-9899-7a53486083cb', 'runa-accepted-rollback@example.invalid', now(), false),
  ('480bcc8f-ed48-49f8-a810-5702a7894550', 'runa-wrong-rollback@example.invalid', now(), false),
  ('27787220-6625-448a-8f9e-5ef62b40c481', 'runa-unconfirmed-rollback@example.invalid', null, false);

do $setup$
begin
  if (select count(*) from public.profiles where id in (
    'd63f063c-b821-445e-9899-7a53486083cb',
    '480bcc8f-ed48-49f8-a810-5702a7894550',
    '27787220-6625-448a-8f9e-5ef62b40c481'
  )) <> 3 then
    raise exception 'Profile setup changed';
  end if;
  if exists (select 1 from public.user_roles where user_id in (
    'd63f063c-b821-445e-9899-7a53486083cb',
    '480bcc8f-ed48-49f8-a810-5702a7894550',
    '27787220-6625-448a-8f9e-5ef62b40c481'
  )) then
    raise exception 'Account creation granted membership without invitation';
  end if;
  if has_function_privilege('anon', 'public.redeem_runa_member_invitation(text)', 'execute')
    or has_function_privilege('anon', 'public.handle_new_user()', 'execute')
    or has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')
    or has_column_privilege('authenticated', 'public.runa_member_invitations', 'code_hash', 'select') then
    raise exception 'Unexpected invitation privileges';
  end if;
end;
$setup$;

insert into public.runa_member_invitations(email, code_hash, expires_at)
values ('runa-accepted-rollback@example.invalid', repeat('e',64), now() - interval '1 hour');

set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claim.sub', '480bcc8f-ed48-49f8-a810-5702a7894550', true);
  begin
    insert into public.runa_member_invitations(email, code_hash, created_by)
    values ('runa-wrong-rollback@example.invalid', repeat('9',64), auth.uid());
    raise exception 'A non-admin created an invitation';
  exception when insufficient_privilege then
    null;
  end;
  if exists (select id from public.runa_member_invitations) then
    raise exception 'A non-admin can list invitations';
  end if;

end;
$test$;

do $issue_and_redeem$
declare
  v_active uuid;
  v_revoked uuid;
  v_expires timestamptz;
begin
  perform set_config('request.jwt.claim.sub', current_setting('runa.invite_admin'), true);
  insert into public.runa_member_invitations(email, code_hash, created_by)
  values ('runa-accepted-rollback@example.invalid', repeat('a',64), auth.uid())
  returning id, expires_at into v_active, v_expires;
  if v_active is null or v_expires is distinct from now() + interval '24 hours' then
    raise exception 'Invitation expiry or admin creation failed';
  end if;
  insert into public.runa_member_invitations(email, code_hash, created_by)
  values ('runa-accepted-rollback@example.invalid', repeat('b',64), auth.uid())
  returning id into v_revoked;
  insert into public.runa_member_invitations(email, code_hash, created_by)
  values ('runa-unconfirmed-rollback@example.invalid', repeat('c',64), auth.uid());

  update public.runa_member_invitations set revoked_at=now() where id=v_revoked;
  if not found then raise exception 'An admin cannot revoke an open invitation'; end if;

  perform set_config('request.jwt.claim.sub', '480bcc8f-ed48-49f8-a810-5702a7894550', true);
  if public.redeem_runa_member_invitation(repeat('a',64)) then
    raise exception 'An invitation was claimed by a different email';
  end if;

  perform set_config('request.jwt.claim.sub', '27787220-6625-448a-8f9e-5ef62b40c481', true);
  if public.redeem_runa_member_invitation(repeat('c',64)) then
    raise exception 'An unconfirmed account claimed an invitation';
  end if;

  perform set_config('request.jwt.claim.sub', 'd63f063c-b821-445e-9899-7a53486083cb', true);
  if public.redeem_runa_member_invitation(repeat('b',64))
    or public.redeem_runa_member_invitation(repeat('e',64)) then
    raise exception 'An expired or revoked invitation was accepted';
  end if;
  if public.redeem_runa_member_invitation(repeat('a',64)) is distinct from true then
    raise exception 'An eligible invitation was rejected';
  end if;
  if (select role from public.user_roles where user_id=auth.uid()) is distinct from 'member' then
    raise exception 'An invited account did not gain membership';
  end if;
  if public.redeem_runa_member_invitation(repeat('a',64)) is distinct from true then
    raise exception 'Same-account retry failed';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('runa.invite_admin'), true);
  if (select redeemed_at from public.runa_member_invitations where id=v_active) is null then
    raise exception 'Successful redemption was not recorded';
  end if;
  update public.runa_member_invitations set revoked_at=now() where id=v_active;
  if found then raise exception 'An already redeemed invitation could be revoked'; end if;
end;
$issue_and_redeem$;

reset role;
rollback;
select 'passed' as member_invitation_rollback, booking_mode from public.booking_security_settings where id = 1;

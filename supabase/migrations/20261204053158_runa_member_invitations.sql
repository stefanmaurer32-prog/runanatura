create table public.runa_member_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  revoked_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  check (revoked_at is null or redeemed_at is null)
);

alter table public.runa_member_invitations enable row level security;
revoke all on public.runa_member_invitations from public, anon, authenticated, service_role;
grant select (id, email, created_at, expires_at, revoked_at, redeemed_at)
on public.runa_member_invitations to authenticated;
grant insert (email, code_hash, created_by), update (revoked_at)
on public.runa_member_invitations to authenticated;
grant select on public.runa_member_invitations to service_role;

create policy runa_invitations_admin_read on public.runa_member_invitations
for select to authenticated using ((select public.is_admin()));

create policy runa_invitations_admin_issue on public.runa_member_invitations
for insert to authenticated with check (
  (select public.is_admin()) and created_by = (select auth.uid())
);

create policy runa_invitations_admin_revoke on public.runa_member_invitations
for update to authenticated
using ((select public.is_admin()) and revoked_at is null and redeemed_at is null and expires_at > now())
with check ((select public.is_admin()) and revoked_at is not null and redeemed_at is null);

-- A new Auth account can sign in to redeem its code, but gains membership only after redemption.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, email, first_name, last_name)
  values (new.id, new.email, new.raw_user_meta_data->>'first_name', new.raw_user_meta_data->>'last_name')
  on conflict (id) do nothing;
  return new;
end;
$function$;

create schema runa_member_access;
revoke all on schema runa_member_access from public, anon, authenticated;
grant usage on schema runa_member_access to authenticated;

create function runa_member_access.redeem_invitation(p_code_hash text)
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_email text;
begin
  if v_user_id is null or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    return false;
  end if;

  select lower(email) into v_email
  from auth.users
  where id = v_user_id and email_confirmed_at is not null and is_anonymous is false;
  if v_email is null then
    return false;
  end if;

  update public.runa_member_invitations
  set redeemed_at = now(), redeemed_by = v_user_id
  where code_hash = p_code_hash and email = v_email
    and expires_at > now() and revoked_at is null and redeemed_at is null;

  if found then
    insert into public.user_roles (user_id, role) values (v_user_id, 'member')
    on conflict (user_id) do nothing;
    return true;
  end if;

  -- A retry by the same account is safe after a lost response.
  return exists (
    select 1
    from public.runa_member_invitations i
    join public.user_roles r on r.user_id = i.redeemed_by
    where i.code_hash = p_code_hash and i.redeemed_by = v_user_id and i.email = v_email
  );
end;
$function$;

revoke all on function runa_member_access.redeem_invitation(text)
from public, anon, authenticated, service_role;
grant execute on function runa_member_access.redeem_invitation(text) to authenticated;

create function public.redeem_runa_member_invitation(p_code_hash text)
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.redeem_invitation(p_code_hash);
$function$;

revoke all on function public.redeem_runa_member_invitation(text)
from public, anon, authenticated, service_role;
grant execute on function public.redeem_runa_member_invitation(text) to authenticated;

notify pgrst, 'reload schema';

create table public.runa_registration_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  terms_document_id uuid not null references public.legal_document_versions (id),
  privacy_document_id uuid not null references public.legal_document_versions (id),
  accepted_at timestamptz not null default now(),
  activated_at timestamptz,
  check (activated_at is null or activated_at >= accepted_at)
);

alter table public.runa_registration_consents enable row level security;
revoke all on public.runa_registration_consents from public, anon, authenticated, service_role;
grant insert (user_id, email, terms_document_id, privacy_document_id) on public.runa_registration_consents to service_role;

create function runa_member_access.activate_registration()
returns boolean
language plpgsql security definer
set search_path = ''
as $function$
declare
  member_id uuid := (select auth.uid());
begin
  if member_id is null then return false; end if;

  update public.runa_registration_consents c set activated_at = now()
  from auth.users u
  where c.user_id = member_id and c.activated_at is null
    and u.id = c.user_id and lower(btrim(u.email)) = c.email
    and u.email_confirmed_at is not null and u.is_anonymous is false;

  if not found then return false; end if;

  insert into public.user_roles (user_id, role) values (member_id, 'member')
  on conflict (user_id) do nothing;
  return true;
end;
$function$;
revoke all on function runa_member_access.activate_registration() from public, anon, authenticated, service_role;
grant execute on function runa_member_access.activate_registration() to authenticated;

create function public.activate_runa_registration()
returns boolean
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.activate_registration();
$function$;
revoke all on function public.activate_runa_registration() from public, anon, authenticated, service_role;
grant execute on function public.activate_runa_registration() to authenticated;

notify pgrst, 'reload schema';

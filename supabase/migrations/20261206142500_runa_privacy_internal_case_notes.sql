create table public.runa_privacy_case_notes (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.runa_privacy_cases(id) on delete cascade,
  actor_id uuid not null default auth.uid() references auth.users(id),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  recorded_at timestamptz not null default now()
);

create index runa_privacy_case_notes_case on public.runa_privacy_case_notes(case_id, id desc);
alter table public.runa_privacy_case_notes enable row level security;
revoke all on public.runa_privacy_case_notes from public, anon, authenticated, service_role;
grant select on public.runa_privacy_case_notes to authenticated;

create policy runa_privacy_case_notes_admin_read on public.runa_privacy_case_notes
  for select to authenticated
  using ((select public.is_admin()) and (select auth.jwt()->>'aal') = 'aal2');

create function runa_privacy_internal.add_case_note(p_case uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.is_admin() is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception using errcode = '42501', message = 'Privileged session required';
  end if;
  if p_body is null or pg_catalog.char_length(pg_catalog.btrim(p_body, E' \t\r\n')) not between 1 and 2000 then
    raise exception using errcode = '22023', message = 'Valid note required';
  end if;

  perform id from public.runa_privacy_cases
  where id = p_case and status in ('received', 'in_review')
  for share;
  if not found then
    raise exception using errcode = '22023', message = 'Open request required';
  end if;

  insert into public.runa_privacy_case_notes (case_id, body) values (p_case, pg_catalog.btrim(p_body, E' \t\r\n'));
end;
$function$;

revoke all on function runa_privacy_internal.add_case_note(uuid, text) from public, anon, authenticated, service_role;
grant execute on function runa_privacy_internal.add_case_note(uuid, text) to authenticated;

create function public.runa_add_privacy_case_note(p_case uuid, p_body text)
returns void
language sql
security invoker
set search_path = ''
as $function$
  select runa_privacy_internal.add_case_note(p_case, p_body);
$function$;

revoke all on function public.runa_add_privacy_case_note(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.runa_add_privacy_case_note(uuid, text) to authenticated;

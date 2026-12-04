create table public.runa_meditation_scripts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  theme text not null check (theme in ('natur', 'ankommen', 'abend', 'freundlichkeit')),
  planned_minutes integer not null check (planned_minutes in (3, 5, 8, 12, 18)),
  body text not null check (char_length(btrim(body)) between 1 and 18000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index runa_meditation_scripts_updated on public.runa_meditation_scripts (updated_at desc, id);

alter table public.runa_meditation_scripts enable row level security;
revoke all on public.runa_meditation_scripts from public, anon, authenticated;
grant select on public.runa_meditation_scripts to authenticated;
grant insert (id, title, theme, planned_minutes, body)
on public.runa_meditation_scripts to authenticated;
grant update (title, theme, planned_minutes, body, revision, updated_at)
on public.runa_meditation_scripts to authenticated;

create policy runa_meditation_scripts_read on public.runa_meditation_scripts
for select to authenticated using ((select public.is_admin()));

create policy runa_meditation_scripts_create on public.runa_meditation_scripts
for insert to authenticated with check ((select public.is_admin()));

create policy runa_meditation_scripts_edit on public.runa_meditation_scripts
for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

notify pgrst, 'reload schema';

create table public.runa_course_drafts (
  slug text primary key check (
    slug = 'naturimpuls' or slug ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 360),
  body text not null check (char_length(btrim(body)) between 1 and 16000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now()
);

create table public.runa_course_publications (
  slug text primary key references public.runa_course_drafts(slug),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  summary text not null check (char_length(summary) <= 360),
  body text not null check (char_length(btrim(body)) between 1 and 16000),
  version integer not null default 1 check (version > 0),
  visible boolean not null default true,
  published_at timestamptz not null default now()
);

create table public.runa_course_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null references public.runa_course_publications(slug),
  version integer not null check (version > 0),
  primary key (user_id, slug)
);

create index runa_course_progress_slug on public.runa_course_progress (slug);

alter table public.runa_course_drafts enable row level security;
alter table public.runa_course_publications enable row level security;
alter table public.runa_course_progress enable row level security;

revoke all on public.runa_course_drafts, public.runa_course_publications, public.runa_course_progress from public, anon, authenticated;
grant select, insert on public.runa_course_drafts to authenticated;
grant update (title, summary, body, revision) on public.runa_course_drafts to authenticated;
grant select, insert on public.runa_course_publications to authenticated;
grant update (title, summary, body, version, visible, published_at) on public.runa_course_publications to authenticated;
grant select, insert, delete on public.runa_course_progress to authenticated;
grant update (version) on public.runa_course_progress to authenticated;

create policy runa_course_draft_read on public.runa_course_drafts for select to authenticated
  using ((select public.is_admin()));
create policy runa_course_draft_create on public.runa_course_drafts for insert to authenticated
  with check ((select public.is_admin()));
create policy runa_course_draft_edit on public.runa_course_drafts for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy runa_course_publication_read on public.runa_course_publications for select to authenticated
  using ((select public.is_admin()) or (visible and (select public.runa_community_access())));
create policy runa_course_publication_create on public.runa_course_publications for insert to authenticated
  with check ((select public.is_admin()));
create policy runa_course_publication_edit on public.runa_course_publications for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy runa_course_progress_read on public.runa_course_progress for select to authenticated
  using ((select public.runa_community_access()) and user_id = (select auth.uid()));
create policy runa_course_progress_mark on public.runa_course_progress for insert to authenticated
  with check ((select public.runa_community_access()) and user_id = (select auth.uid()) and exists (
    select 1 from public.runa_course_publications p
    where p.slug = runa_course_progress.slug and p.visible and p.version = runa_course_progress.version
  ));
create policy runa_course_progress_update on public.runa_course_progress for update to authenticated
  using ((select public.runa_community_access()) and user_id = (select auth.uid()))
  with check ((select public.runa_community_access()) and user_id = (select auth.uid()) and exists (
    select 1 from public.runa_course_publications p
    where p.slug = runa_course_progress.slug and p.visible and p.version = runa_course_progress.version
  ));
create policy runa_course_progress_clear on public.runa_course_progress for delete to authenticated
  using ((select public.runa_community_access()) and user_id = (select auth.uid()));

create function public.runa_set_course_publication(p_slug text, p_revision integer, p_publish boolean)
returns boolean
language plpgsql security invoker
set search_path = ''
as $$
declare
  draft public.runa_course_drafts%rowtype;
  affected integer;
begin
  if public.is_admin() is distinct from true or p_publish is null then return false; end if;

  select d.* into draft from public.runa_course_drafts d where d.slug = p_slug and d.revision = p_revision for update;
  if not found then return false; end if;

  if p_publish then
    insert into public.runa_course_publications as current_publication (slug, title, summary, body)
    values (draft.slug, draft.title, draft.summary, draft.body)
    on conflict (slug) do update
      set title = excluded.title, summary = excluded.summary, body = excluded.body, visible = true,
          version = current_publication.version + case when
            (current_publication.title, current_publication.summary, current_publication.body)
            is distinct from (excluded.title, excluded.summary, excluded.body) then 1 else 0 end,
          published_at = case when (current_publication.title, current_publication.summary, current_publication.body)
            is distinct from (excluded.title, excluded.summary, excluded.body) then now() else current_publication.published_at end
    where not current_publication.visible or (current_publication.title, current_publication.summary, current_publication.body)
          is distinct from (excluded.title, excluded.summary, excluded.body);
  else
    update public.runa_course_publications set visible = false where slug = p_slug and visible;
  end if;

  get diagnostics affected = row_count;
  if affected = 0 then return false; end if;
  update public.runa_course_drafts set revision = revision + 1 where slug = p_slug and revision = p_revision;
  return true;
end;
$$;

create function public.runa_set_course_progress(p_slug text, p_version integer, p_completed boolean)
returns boolean
language plpgsql security invoker
set search_path = ''
as $$
declare
  affected integer;
begin
  if public.runa_community_access() is distinct from true or p_completed is null then return false; end if;

  if p_completed then
    insert into public.runa_course_progress as existing (user_id, slug, version)
    select auth.uid(), p.slug, p.version from public.runa_course_publications p
    where p.slug = p_slug and p.visible and p.version = p_version
    on conflict (user_id, slug) do update set version = excluded.version where existing.version <= excluded.version;
    get diagnostics affected = row_count;
    return affected = 1;
  end if;

  delete from public.runa_course_progress r
  using public.runa_course_publications p
  where r.user_id = auth.uid() and r.slug = p_slug and r.version = p_version
    and p.slug = r.slug and p.visible and p.version = p_version;
  return exists (select 1 from public.runa_course_publications p where p.slug = p_slug and p.visible and p.version = p_version);
end;
$$;

revoke all on function public.runa_set_course_publication(text, integer, boolean), public.runa_set_course_progress(text, integer, boolean) from public, anon, authenticated;
grant execute on function public.runa_set_course_publication(text, integer, boolean), public.runa_set_course_progress(text, integer, boolean) to authenticated;

with initial_material as (
  insert into public.runa_course_drafts (slug, title, summary, body)
  values (
    'naturimpuls',
    'Fünf Minuten draussen',
    'Ein Naturimpuls für einen kurzen Spaziergang, den Garten oder den Balkon.',
    array_to_string(array[
      '1. Suche dir einen Platz, an dem du für einen Moment bleiben möchtest.',
      '2. Höre auf ein leises Geräusch in der Nähe. Wechsle dann zu einem Geräusch weiter weg.',
      '3. Schau dir ein kleines Detail an, etwa die Linie eines Blatts oder die Oberfläche eines Steins.',
      '4. Zum Abschluss halte in einem Satz fest, was dir aufgefallen ist.'
    ], E'\n\n')
  ) returning slug, title, summary, body
)
insert into public.runa_course_publications (slug, title, summary, body)
select slug, title, summary, body from initial_material;

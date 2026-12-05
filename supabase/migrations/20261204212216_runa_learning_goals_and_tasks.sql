alter table public.runa_development_goals
  add column learning_slug text references public.runa_course_publications(slug) on delete set null,
  add constraint runa_development_goal_single_source
    check (learning_slug is null or (source_result_id is null and source_title is null));

create index runa_development_goal_learning
  on public.runa_development_goals(learning_slug,user_id,created_at desc,id desc)
  where learning_slug is not null;

grant insert (learning_slug) on public.runa_development_goals to authenticated;
create policy runa_development_goal_learning_access on public.runa_development_goals
  as restrictive for insert to authenticated
  with check (
    learning_slug is null or exists (
      select 1 from public.runa_course_publications p
      where p.slug=runa_development_goals.learning_slug and p.visible
    )
  );

create table public.runa_development_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  goal_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_on date check (due_on between date '1900-01-01' and date '2199-12-31'),
  completed boolean not null default false,
  revision integer not null default 1 check (revision>0),
  created_at timestamptz not null default now(),
  foreign key (goal_id,user_id) references public.runa_development_goals(id,user_id) on delete cascade
);

create index runa_development_tasks_goal_order on public.runa_development_tasks
  (goal_id,user_id,completed,due_on,created_at,id);

alter table public.runa_development_tasks enable row level security;
revoke all on public.runa_development_tasks from public, anon, authenticated;
grant select, delete on public.runa_development_tasks to authenticated;
grant insert (id,goal_id,title,due_on), update (title,due_on,completed,revision)
  on public.runa_development_tasks to authenticated;

create policy runa_development_tasks_read on public.runa_development_tasks
  for select to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_development_tasks_add on public.runa_development_tasks
  for insert to authenticated
  with check (
    user_id=(select auth.uid()) and (select public.runa_community_access())
    and exists (
      select 1 from public.runa_development_goals g
      where g.id=runa_development_tasks.goal_id and g.user_id=(select auth.uid())
    )
  );
create policy runa_development_tasks_change on public.runa_development_tasks
  for update to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()))
  with check (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_development_tasks_remove on public.runa_development_tasks
  for delete to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));

notify pgrst, 'reload schema';

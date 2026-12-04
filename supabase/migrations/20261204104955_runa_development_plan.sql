create table public.runa_development_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  next_step text not null default '' check (char_length(next_step)<=500),
  target_on date check (target_on between date '1900-01-01' and date '2199-12-31'),
  source_result_id uuid references public.runa_compass_results(id) on delete set null,
  source_title text check (char_length(btrim(source_title)) between 1 and 160),
  revision integer not null default 1 check (revision>0),
  created_at timestamptz not null default now(),
  unique (id,user_id),
  unique (user_id,source_result_id,source_title),
  check (source_result_id is null or source_title is not null)
);
create index runa_development_goal_owner_order on public.runa_development_goals(user_id,created_at desc,id desc);
create index runa_development_goal_source on public.runa_development_goals(source_result_id)
where source_result_id is not null;

create table public.runa_development_check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  goal_id uuid not null,
  recorded_on date not null default ((now() at time zone 'Europe/Zurich')::date)
    check (recorded_on between date '1900-01-01' and date '2199-12-31'),
  progress smallint not null check (progress between 0 and 100),
  note text not null default '' check (char_length(note)<=1200),
  created_at timestamptz not null default now(),
  foreign key (goal_id,user_id) references public.runa_development_goals(id,user_id) on delete cascade
);
create index runa_development_check_ins_goal on public.runa_development_check_ins
  (goal_id,user_id,recorded_on desc,created_at desc,id desc);

alter table public.runa_development_goals enable row level security;
alter table public.runa_development_check_ins enable row level security;
revoke all on public.runa_development_goals,public.runa_development_check_ins from public,anon,authenticated;
grant select,delete on public.runa_development_goals,public.runa_development_check_ins to authenticated;
grant insert(id,title,next_step,target_on,source_result_id,source_title),update(title,next_step,target_on,revision)
on public.runa_development_goals to authenticated;
grant insert(id,goal_id,recorded_on,progress,note) on public.runa_development_check_ins to authenticated;

create policy runa_development_goal_read on public.runa_development_goals for select to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_development_goal_create on public.runa_development_goals for insert to authenticated
with check (user_id=(select auth.uid()) and (select public.runa_community_access())
  and ((source_result_id is null and source_title is null) or (source_result_id is not null and exists (
    select 1 from public.runa_compass_results r
    where r.id=runa_development_goals.source_result_id and r.user_id=(select auth.uid())
  ))));
create policy runa_development_goal_update on public.runa_development_goals for update to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()))
with check (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_development_goal_remove on public.runa_development_goals for delete to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));

create policy runa_development_check_in_read on public.runa_development_check_ins for select to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_development_check_in_create on public.runa_development_check_ins for insert to authenticated
with check (user_id=(select auth.uid()) and (select public.runa_community_access())
  and recorded_on<=(now() at time zone 'Europe/Zurich')::date
  and exists (select 1 from public.runa_development_goals g
    where g.id=runa_development_check_ins.goal_id and g.user_id=(select auth.uid())));
create policy runa_development_check_in_remove on public.runa_development_check_ins for delete to authenticated
using (user_id=(select auth.uid()) and (select public.runa_community_access()));

notify pgrst,'reload schema';

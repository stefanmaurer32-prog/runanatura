create table public.runa_growth_journal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('reflection','milestone','task','workshop','meditation')),
  recorded_on date not null,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  note text not null default '' check (char_length(note)<=2500)
);
create index runa_growth_journal_owner_date on public.runa_growth_journal(user_id,recorded_on desc,id);
alter table public.runa_growth_journal enable row level security;
revoke all on public.runa_growth_journal from public,anon,authenticated;
grant select,delete on public.runa_growth_journal to authenticated;
grant insert(kind,recorded_on,title,note),update(kind,recorded_on,title,note) on public.runa_growth_journal to authenticated;
create policy runa_growth_journal_private on public.runa_growth_journal for all to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()))
  with check (user_id=(select auth.uid()) and (select public.runa_community_access())
    and recorded_on between date '1900-01-01' and (now() at time zone 'Europe/Zurich')::date);

create table public.runa_growth_audio_completions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id text not null references public.runa_audio_entries(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key(user_id,entry_id)
);
create index runa_growth_audio_completed_entry on public.runa_growth_audio_completions(entry_id);
alter table public.runa_growth_audio_completions enable row level security;
revoke all on public.runa_growth_audio_completions from public,anon,authenticated;
grant select,delete on public.runa_growth_audio_completions to authenticated;
grant insert(entry_id) on public.runa_growth_audio_completions to authenticated;
create policy runa_growth_audio_private on public.runa_growth_audio_completions for select to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_growth_audio_clear on public.runa_growth_audio_completions for delete to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));
create policy runa_growth_audio_finish on public.runa_growth_audio_completions for insert to authenticated
  with check (user_id=(select auth.uid()) and exists(select 1 from public.runa_playable_audio(entry_id)));

-- Older lesson completions keep their unknown date.
alter table public.runa_course_lesson_progress add column completed_at timestamptz;
alter table public.runa_course_lesson_progress alter column completed_at set default now();
create function runa_member_access.refresh_lesson_completion()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.content_hash is distinct from old.content_hash then new.completed_at := now(); end if;
  return new;
end;
$function$;
revoke all on function runa_member_access.refresh_lesson_completion() from public,anon,authenticated;
create trigger runa_refresh_lesson_completion before update of content_hash on public.runa_course_lesson_progress
  for each row execute function runa_member_access.refresh_lesson_completion();

create table public.runa_growth_award_rules (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 90),
  message text not null check (char_length(btrim(message)) between 1 and 220),
  symbol text not null default '' check (char_length(symbol)<=12),
  metric text not null check (metric in ('compass','goal','course','meditation','workshop','task','milestone','active_days','streak')),
  threshold integer not null check (threshold between 1 and 10000),
  active boolean not null default false,
  revision integer not null default 1 check (revision>0)
);
alter table public.runa_growth_award_rules enable row level security;
revoke all on public.runa_growth_award_rules from public,anon,authenticated;
grant select,delete on public.runa_growth_award_rules to authenticated;
grant insert(title,message,symbol,metric,threshold,active),update(title,message,symbol,metric,threshold,active,revision)
  on public.runa_growth_award_rules to authenticated;
create policy runa_growth_rules_admin on public.runa_growth_award_rules for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- These starter definitions can be edited or disabled in the administrator interface.
insert into public.runa_growth_award_rules(title,message,symbol,metric,threshold,active) values
  ('Meinen inneren Kompass entdecken','Ich habe mir Zeit genommen, nach innen zu hören.','🧭','compass',1,true),
  ('Mein persönliches Ziel erreicht','Ich feiere einen Schritt, der für mich zählt.','🌱','goal',1,true),
  ('Zeit für mich','Ich habe mir einen Moment Ruhe geschenkt.','🌸','meditation',1,true),
  ('7 Tage Achtsamkeit','Ich habe mir an sieben aufeinanderfolgenden Tagen Zeit für mich genommen.','☀️','streak',7,true),
  ('30 Tage persönliche Entwicklung','Ich habe mir an 30 Tagen bewusst Raum für meine Entwicklung genommen.','🌙','active_days',30,true);

create table public.runa_growth_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  rule_id uuid not null references public.runa_growth_award_rules(id) on delete restrict,
  awarded_at timestamptz not null default now(),
  title text not null,
  message text not null,
  symbol text not null,
  metric text not null,
  achieved integer not null,
  unique(user_id,rule_id)
);
create index runa_growth_awards_rule on public.runa_growth_awards(rule_id);
alter table public.runa_growth_awards enable row level security;
revoke all on public.runa_growth_awards from public,anon,authenticated;
grant select on public.runa_growth_awards to authenticated;
create policy runa_growth_awards_private on public.runa_growth_awards for select to authenticated
  using (user_id=(select auth.uid()) and (select public.runa_community_access()));

create function runa_member_access.growth_overview(p_period text,p_anchor date)
returns jsonb
language plpgsql security definer
set search_path = ''
as $function$
declare
  member uuid := auth.uid();
  today date := (now() at time zone 'Europe/Zurich')::date;
  since date;
  until_date date;
  report jsonb;
  awards jsonb;
begin
  if member is null or public.runa_community_access() is distinct from true then
    raise exception 'Membership required' using errcode='42501';
  end if;
  if p_period is null or p_period not in ('week','month','year') then
    raise exception 'Invalid period' using errcode='22023';
  end if;
  if p_anchor is not null and (not isfinite(p_anchor) or p_anchor<date '1900-01-01' or p_anchor>today) then
    raise exception 'Invalid review date' using errcode='22023';
  end if;
  since := date_trunc(p_period,coalesce(p_anchor,today)::timestamp)::date;
  until_date := least(today,(since+case p_period when 'week' then interval '1 week'
    when 'month' then interval '1 month' else interval '1 year' end)::date-1);
  with course_done as (
    select p.slug,p.title,max(m.completed_at) as finished
    from public.runa_course_publications p
    cross join lateral jsonb_array_elements(p.curriculum) chapter
    cross join lateral jsonb_array_elements(case when jsonb_typeof(chapter->'lessons')='array' then chapter->'lessons' else '[]'::jsonb end) lesson
    left join public.runa_course_lesson_progress m on m.slug=p.slug and m.user_id=member
      and m.lesson_id::text=lesson->>'id' and public.runa_course_lesson_hash(p.curriculum,m.lesson_id)=m.content_hash
    where p.visible and not p.is_workbook
    group by p.slug,p.title
    having count(*)=count(m.lesson_id)
  ), events as (
    select 'compass' as kind,(created_at at time zone 'Europe/Zurich')::date as day, 'Kompass-Auswertung gespeichert' as title
      from public.runa_compass_results where user_id=member
    union all select 'goal',min(c.recorded_on),g.title
      from public.runa_development_check_ins c join public.runa_development_goals g on g.id=c.goal_id and g.user_id=c.user_id
      where c.user_id=member and c.progress=100 group by g.id,g.title
    union all select 'checkin',c.recorded_on,g.title
      from public.runa_development_check_ins c join public.runa_development_goals g on g.id=c.goal_id and g.user_id=c.user_id
      where c.user_id=member and c.progress<100
    union all select 'course',(finished at time zone 'Europe/Zurich')::date,title from course_done
    union all select 'meditation',(completion.completed_at at time zone 'Europe/Zurich')::date,entry.title
      from public.runa_growth_audio_completions completion join public.runa_audio_entries entry on entry.id=completion.entry_id
      where completion.user_id=member
    union all select kind,recorded_on,title from public.runa_growth_journal where user_id=member
  ), days as (
    select distinct day from events where day<=today
  ), numbered as (
    select day,day-(row_number() over(order by day))::integer as run from days
  ), consecutive as (
    select count(*) as total from numbered group by run having max(day)>=today-1
  ), counts as (
    select kind,count(*) as total from events group by kind
    union all select 'active_days',count(*) from days
    union all select 'streak',coalesce(max(total),0) from consecutive
  ), recent as (
    select kind,day,title from events where day between since and until_date
  ), series as (
    select date_trunc(case p_period when 'year' then 'month' else 'day' end,day::timestamp)::date as day,count(*) as total
    from recent group by 1
  )
  select jsonb_build_object(
    'from',since,'to',until_date,
    'totals',(select jsonb_object_agg(kind,total) from counts),
    'period',(select coalesce(jsonb_object_agg(kind,total),'{}'::jsonb) from (select kind,count(*) as total from recent group by kind) c),
    'series',(select coalesce(jsonb_agg(to_jsonb(series) order by day),'[]'::jsonb) from series),
    'timeline',(select coalesce(jsonb_agg(to_jsonb(items) order by day desc,title),'[]'::jsonb)
      from (select * from recent order by day desc,title limit 40) items)
  ) into report;

  insert into public.runa_growth_awards(user_id,rule_id,title,message,symbol,metric,achieved)
    select member,r.id,r.title,r.message,r.symbol,r.metric,(report->'totals'->>r.metric)::integer
    from public.runa_growth_award_rules r
    where r.active and (report->'totals'->>r.metric)::integer>=r.threshold
    on conflict(user_id,rule_id) do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',id,'title',title,'message',message,'symbol',symbol,'metric',metric,'achieved',achieved,
    'day',(awarded_at at time zone 'Europe/Zurich')::date
  ) order by awarded_at desc,id),'[]'::jsonb) into awards from public.runa_growth_awards where user_id=member;
  return report||jsonb_build_object('awards',awards);
end;
$function$;
revoke all on function runa_member_access.growth_overview(text,date) from public,anon,authenticated;
grant execute on function runa_member_access.growth_overview(text,date) to authenticated;
create function public.runa_growth_overview(p_period text,p_anchor date default null)
returns jsonb
language sql security invoker
set search_path = ''
as $function$
  select runa_member_access.growth_overview(p_period,p_anchor);
$function$;
revoke all on function public.runa_growth_overview(text,date) from public,anon,authenticated;
grant execute on function public.runa_growth_overview(text,date) to authenticated;
notify pgrst,'reload schema';

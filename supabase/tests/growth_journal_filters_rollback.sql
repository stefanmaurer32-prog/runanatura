begin;

do $fixtures$
declare
  writer_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  editor_id uuid := gen_random_uuid();
begin
  if has_function_privilege('anon','public.runa_search_growth_journal(text)','execute') then
    raise exception 'Guests can execute private journal search';
  end if;
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (writer_id,writer_id||'@example.invalid',now(),false),
    (other_id,other_id||'@example.invalid',now(),false),
    (editor_id,editor_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (writer_id,'member'),(other_id,'member'),(editor_id,'admin');
  perform set_config('runa.journal_writer',writer_id::text,true);
  perform set_config('runa.journal_other',other_id::text,true);
  perform set_config('runa.journal_editor',editor_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  writer_id uuid := current_setting('runa.journal_writer')::uuid;
  other_id uuid := current_setting('runa.journal_other')::uuid;
  editor_id uuid := current_setting('runa.journal_editor')::uuid;
  exact_note uuid;
  today date := (now() at time zone 'Europe/Zurich')::date;
begin
  perform set_config('request.jwt.claim.sub',writer_id::text,true);
  insert into public.runa_growth_journal(kind,recorded_on,title,note,mood)
    values('reflection',today,'Mein Eintrag','Wald%_ Ruhe am Morgen','calm') returning id into exact_note;
  insert into public.runa_growth_journal(kind,recorded_on,title,note)
    values('milestone',today-1,'Waldweg','Zweiter Eintrag');
  if not exists(select 1 from public.runa_search_growth_journal(' WALD%_ ') e
    where e.id=exact_note and e.mood='calm' and e.recorded_on=today)
    or (select count(*) from public.runa_search_growth_journal('wald%_')) <> 1
    or (select count(*) from public.runa_search_growth_journal('wald')) <> 2
    or exists(select 1 from public.runa_search_growth_journal(' '))
    or exists(select 1 from public.runa_search_growth_journal(repeat('a',121))) then
    raise exception 'Literal search, blank term protections, note matching or mood failed';
  end if;
  begin
    update public.runa_growth_journal set mood='invalid' where id=exact_note;
    raise exception 'An unsupported mood was accepted';
  exception when check_violation then null;
  end;
  update public.runa_growth_journal set mood='thoughtful' where id=exact_note;
  if not exists(select 1 from public.runa_growth_journal where id=exact_note and mood='thoughtful') then
    raise exception 'Writer could not update the mood';
  end if;
  update public.runa_growth_journal set mood=null where id=exact_note;
  if not exists(select 1 from public.runa_growth_journal where id=exact_note and mood is null) then
    raise exception 'Writer could not clear the mood';
  end if;

  perform set_config('request.jwt.claim.sub',other_id::text,true);
  insert into public.runa_growth_journal(kind,recorded_on,title,note,mood)
    values('reflection',today,'Wald%_ anderer Eintrag','Private Notiz','tired');
  if (select count(*) from public.runa_search_growth_journal('wald%_')) <> 1
     or exists(select 1 from public.runa_search_growth_journal('wald%_') e where e.id=exact_note) then
    raise exception 'Search exposed a different user journal';
  end if;
  perform set_config('request.jwt.claim.sub',editor_id::text,true);
  if exists(select 1 from public.runa_search_growth_journal('wald%_')) then
    raise exception 'A staff account could search member journals';
  end if;
end;
$verify$;
select 'Journal literal search, optional moods and owner-only access passed' as result;
rollback;

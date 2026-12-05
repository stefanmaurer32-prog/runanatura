-- Check offer details with synthetic data. All changes are rolled back.
begin;
select set_config('runa.course_test_admin', (select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),true) is not null;

insert into auth.users(id,email,email_confirmed_at,is_anonymous)
values ('91bf348d-8506-4ec3-9dd9-f8565199418f','runa-course-offer@example.invalid',now(),false);
insert into public.user_roles(user_id,role)
values ('91bf348d-8506-4ec3-9dd9-f8565199418f','member');

set local role authenticated;
do $test$
declare
  admin_id text := current_setting('runa.course_test_admin');
  member_id text := '91bf348d-8506-4ec3-9dd9-f8565199418f';
  course text := '07a7f179-c212-4e4e-9f33-5e69f473ec2a';
  offer jsonb := jsonb_build_object('offerHighlights', E'Arbeitsblätter\nZwei Audios', 'offerFlow', E'Schritt 1\n\nSchritt 2');
  private_details jsonb := '{"introVideo":"https://example.invalid/introduction.mp4"}';
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if public.is_admin() is distinct from true then raise exception 'Missing test admin'; end if;

  insert into public.runa_course_drafts(slug,title,summary,body,details)
  values (course,'Angebot','Beschreibung','Geschützter Lerninhalt',private_details);
  insert into public.runa_course_access_settings(slug,price_rappen,package_only)
  values (course,2900,false);
  if not public.runa_set_course_publication(course,1,true) then
    raise exception 'Could not publish without offer fields';
  end if;

  begin
    update public.runa_course_drafts set details=jsonb_build_object('offerHighlights',repeat(E'Leistung\n',6)||'Siebte Leistung'), revision=3 where slug=course;
    raise exception 'More than six highlights accepted';
  exception when check_violation then null;
  end;
  begin
    update public.runa_course_drafts set details=jsonb_build_object('offerHighlights',repeat('x',161)), revision=3 where slug=course;
    raise exception 'Overlong highlight accepted';
  exception when check_violation then null;
  end;
  begin
    update public.runa_course_drafts set details=jsonb_build_object('offerFlow',repeat('x',1601)), revision=3 where slug=course;
    raise exception 'Overlong flow accepted';
  exception when check_violation then null;
  end;
  begin
    update public.runa_course_publications set details='{"offerHighlights":["wrong type"]}' where slug=course;
    raise exception 'Non-text publication field accepted';
  exception when check_violation then null;
  end;

  update public.runa_course_drafts set details=offer||private_details, revision=3 where slug=course;
  perform set_config('request.jwt.claim.sub',member_id,true);
  if (select details from public.runa_course_catalog(course)) is distinct from '{}'::jsonb then
    raise exception 'Unpublished changes exposed';
  end if;
  perform set_config('request.jwt.claim.sub',admin_id,true);
  if not public.runa_set_course_publication(course,3,true) then
    raise exception 'Could not publish offer sections';
  end if;
  if (select version from public.runa_course_publications where slug=course) is distinct from 1 then
    raise exception 'Offer edit unexpectedly changed the learning version';
  end if;

  perform set_config('request.jwt.claim.sub',member_id,true);
  if (select details from public.runa_course_catalog(course) where not can_open) is distinct from offer
     or (select details from public.runa_course_catalog() where slug=course) is distinct from '{}'::jsonb
     or exists (select 1 from public.runa_course_publications where slug=course) then
    raise exception 'Wrong visibility of offer, catalogue or learning content';
  end if;
  perform set_config('request.jwt.claim.sub','',true);
  if exists(select 1 from public.runa_course_catalog(course)) then
    raise exception 'Offer exposed without a member identity';
  end if;
end;
$test$;
reset role;
rollback;

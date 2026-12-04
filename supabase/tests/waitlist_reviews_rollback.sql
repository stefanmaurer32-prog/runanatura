begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  offer_id uuid := gen_random_uuid();
  session_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),
    (member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  insert into public.offers(id,category_id,title,slug,min_participants,max_participants,waitlist_enabled)
    values(offer_id,category_id,'QA Nachrückprüfung','qa-waitlist-review-'||offer_id,1,5,true);
  insert into public.offer_sessions(id,offer_id,starts_at,ends_at,max_participants,status)
    values(session_id,offer_id,now()+interval '3 days',now()+interval '3 days 2 hours',5,'scheduled');
  insert into public.bookings(booking_number,offer_id,session_id,first_name,last_name,email,participants,
    unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking)
    overriding system value values
    (9223372036854775274,offer_id,session_id,'QA','Confirmed','qa@example.invalid',2,0,'confirmed','none',0,false),
    (9223372036854775275,offer_id,session_id,'QA','Waiting','qa@example.invalid',2,0,'waitlisted','none',0,false);
  perform set_config('runa.review_admin',admin_id::text,true);
  perform set_config('runa.review_member',member_id::text,true);
  perform set_config('runa.review_offer',offer_id::text,true);
  perform set_config('runa.review_session',session_id::text,true);
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  term_id uuid := current_setting('runa.review_session')::uuid;
  offer uuid := current_setting('runa.review_offer')::uuid;
  review jsonb;
  version text;
  new_version text;
begin
  if has_function_privilege('anon','public.runa_read_waitlist_review(uuid,integer)','EXECUTE')
     or has_function_privilege('anon','public.runa_record_waitlist_review(uuid,integer,text,text,text)','EXECUTE')
     or has_table_privilege('authenticated','public.runa_waitlist_reviews','INSERT')
     or has_table_privilege('authenticated','public.runa_waitlist_reviews','UPDATE')
     or has_table_privilege('authenticated','public.runa_waitlist_reviews','DELETE') then
    raise exception 'Unexpected review grants';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.review_member'),true);
  begin
    perform public.runa_read_waitlist_review(term_id);
    raise exception 'Member can read private waitlist review';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.runa_record_waitlist_review(term_id,0,repeat('a',32),'proposed','');
    raise exception 'Member can write a review';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('runa.review_admin'),true);
  review := public.runa_read_waitlist_review(term_id);
  version := review->>'version';
  if review#>>'{preview,result_code}' is distinct from 'ready' or version is null then raise exception 'Missing proposal candidate'; end if;
  if public.runa_record_waitlist_review(term_id,0,version,'confirmed','') is distinct from 'ineligible'
     or public.runa_record_waitlist_review(term_id,0,version,'proposed','QA start') is distinct from 'saved'
     or public.runa_record_waitlist_review(term_id,0,version,'proposed','Conflict') is distinct from 'changed'
     or public.runa_record_waitlist_review(term_id,1,version,'proposed','Duplicate') is distinct from 'already_open' then
    raise exception 'Unexpected transition for original proposal';
  end if;

  insert into public.runa_waitlist_settings (offer_id,hold_hours) values (offer,36);
  review := public.runa_read_waitlist_review(term_id);
  new_version := review->>'version';
  if review->>'stale' is distinct from 'true' or version=new_version
     or public.runa_record_waitlist_review(term_id,1,version,'confirmed','') is distinct from 'changed'
     or public.runa_record_waitlist_review(term_id,1,new_version,'confirmed','') is distinct from 'changed' then
    raise exception 'Changed conditions did not invalidate the original review';
  end if;
  if public.runa_record_waitlist_review(term_id,1,new_version,'proposed','QA refresh') is distinct from 'saved'
     or public.runa_record_waitlist_review(term_id,2,new_version,'confirmed','QA internal') is distinct from 'saved'
     or public.runa_record_waitlist_review(term_id,3,new_version,'withdrawn','QA withdraw') is distinct from 'saved' then
    raise exception 'Unexpected transition after reviewing updated conditions';
  end if;
  review := public.runa_read_waitlist_review(term_id);
  if review->>'decision' is distinct from 'withdrawn' or jsonb_array_length(review->'history')<>4
     or review#>>'{history,0,booking_number}' is distinct from '9223372036854775275'
     or review#>>'{history,1,note}' is distinct from 'QA internal'
     or (select b.status from public.bookings b where b.booking_number=9223372036854775275) is distinct from 'waitlisted' then
    raise exception 'Review history or booking preservation failed';
  end if;

  perform set_config('request.jwt.claim.sub',current_setting('runa.review_member'),true);
  if exists(select 1 from public.runa_waitlist_reviews where session_id=term_id) then
    raise exception 'Member can see review history';
  end if;
end;
$verify$;
select 'Waitlist review transitions, stale conditions, roles and booking preservation passed' as result;
rollback;

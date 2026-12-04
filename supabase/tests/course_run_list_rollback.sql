begin;
do $fixtures$
declare
  admin_id uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  course_id uuid := gen_random_uuid();
  category_id uuid := (select id from public.offer_categories order by id limit 1);
  scheduled record;
  test_session uuid;
  check_version text;
begin
  insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
    (admin_id,admin_id||'@example.invalid',now(),false),(member_id,member_id||'@example.invalid',now(),false);
  insert into public.user_roles(user_id,role) values (admin_id,'admin'),(member_id,'member');
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  perform set_config('runa.course_list_admin',admin_id::text,true);
  perform set_config('runa.course_list_member',member_id::text,true);
  perform set_config('runa.course_list_offer',course_id::text,true);
  perform set_config('runa.course_list_baseline',(public.runa_course_run_list()->'counts')::text,true);

  insert into public.offers(id,category_id,title,slug,min_participants,max_participants,run_warning_days,run_decision_days)
    values (course_id,category_id,'Test Kursfilter','qa-course-filter-'||course_id,4,12,7,5);

  for scheduled in select * from (values
    (1,3,8,1,0),(2,7,8,0,0),(3,12,8,1,0),(4,4,4,4,0),
    (5,10,4,3,1),(6,2,8,4,0),(7,1,8,1,0),(8,11,8,2,0)
  ) as fixture(number,days,capacity,confirmed,held)
  loop
    insert into public.offer_sessions(offer_id,starts_at,ends_at,max_participants,status)
      values(course_id,now()+make_interval(days=>scheduled.days),
        now()+make_interval(days=>scheduled.days,hours=>2),scheduled.capacity,'scheduled')
      returning id into test_session;
    if scheduled.confirmed>0 then
      insert into public.bookings(booking_number,offer_id,session_id,first_name,last_name,email,participants,
        unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking)
        overriding system value values (9223372036854775400+scheduled.number,course_id,test_session,
          'QA','Kursfilter','qa-kursfilter@example.invalid',scheduled.confirmed,0,'confirmed','none',0,false);
    end if;
    if scheduled.held>0 then
      insert into public.bookings(booking_number,offer_id,session_id,first_name,last_name,email,participants,
        unit_price,status,cancellation_policy,cancellation_notice_hours,is_test_booking,reservation_expires_at)
        overriding system value values (9223372036854775410+scheduled.number,course_id,test_session,
          'QA','Reservation','qa-kursfilter@example.invalid',scheduled.held,0,'pending','none',0,false,now()+interval '1 hour');
      perform set_config('runa.course_list_held',test_session::text,true);
    end if;
    if scheduled.number in (7,8) then
      select c.check_version into strict check_version from runa_booking_access.course_run_decision_context c where c.session_id=test_session;
      if public.runa_record_course_run_decision(test_session,0,check_version,'proceed','Kleingruppe') is distinct from 'saved' then
        raise exception 'Failed to record decision fixture';
      end if;
    end if;
    if scheduled.number=8 then
      update public.offer_sessions s set starts_at=s.starts_at+interval '2 hours',ends_at=s.ends_at+interval '2 hours' where s.id=test_session;
      perform set_config('runa.course_list_stale',test_session::text,true);
    end if;
  end loop;
end;
$fixtures$;

set local role authenticated;
do $verify$
declare
  course_id uuid := current_setting('runa.course_list_offer')::uuid;
  before_counts jsonb := current_setting('runa.course_list_baseline')::jsonb;
  data jsonb;
  one jsonb;
  two jsonb;
  colour text;
  colours text[];
  places int[];
  starts timestamptz[];
  deadline date[];
begin
  if has_function_privilege('anon','public.runa_course_run_list(text,text,integer,integer)','EXECUTE') then
    raise exception 'Anonymous course list access';
  end if;
  perform set_config('request.jwt.claim.sub',current_setting('runa.course_list_member'),true);
  begin
    perform public.runa_course_run_list();
    raise exception 'A member can see the admin course list';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.course_list_admin'),true);
  data := public.runa_course_run_list('all','colour',0,100);
  select array_agg((entry.item->>'tone') order by entry.ordinality) into colours
  from jsonb_array_elements(data->'items') with ordinality entry(item,ordinality) where (entry.item->>'offer_id')::uuid=course_id;
  if colours is distinct from array['red','red','green','green','yellow','yellow','other','other'] then
    raise exception 'Unexpected colour order or effective decision classification: %',colours;
  end if;
  foreach colour in array array['red','green','yellow','other'] loop
    if (data->'counts'->>colour)::integer-(before_counts->>colour)::integer<>2 then
      raise exception 'The count for % omitted matching results',colour;
    end if;
    one := public.runa_course_run_list(colour,'date_desc',0,1);
    two := public.runa_course_run_list(colour,'date_desc',1,1);
    if jsonb_array_length(one->'items')<>1 or jsonb_array_length(two->'items')<>1
       or one#>>'{items,0,tone}' is distinct from colour or two#>>'{items,0,tone}' is distinct from colour
       or one#>>'{items,0,session_id}' = two#>>'{items,0,session_id}'
       or one->'counts' is distinct from two->'counts' then
      raise exception 'Colour selection did not precede pagination';
    end if;
  end loop;
  if not exists (select 1 from jsonb_array_elements(data->'items') a
      where a->>'session_id'=current_setting('runa.course_list_held') and a->>'tone'='green' and (a->>'free_places')::int=0)
     or not exists (select 1 from jsonb_array_elements(data->'items') a
      where a->>'session_id'=current_setting('runa.course_list_stale') and a->>'tone'='red') then
    raise exception 'Held capacity or stale decisions were ignored';
  end if;
  select array_agg((entry.item->>'free_places')::int order by entry.ordinality) into places
  from jsonb_array_elements(public.runa_course_run_list('all','few_seats',0,100)->'items') with ordinality entry(item,ordinality)
  where (entry.item->>'offer_id')::uuid=course_id;
  if places is distinct from array[0,0,4,6,7,7,7,8] then raise exception 'Free place sort incorrect: %',places; end if;
  select array_agg((entry.item->>'starts_at')::timestamptz order by entry.ordinality) into starts
  from jsonb_array_elements(public.runa_course_run_list('all','date_desc',0,100)->'items') with ordinality entry(item,ordinality)
  where (entry.item->>'offer_id')::uuid=course_id;
  if cardinality(starts)<>8 or starts is distinct from (select array_agg(t order by t desc) from unnest(starts) t) then
    raise exception 'Latest first did not order appointments';
  end if;
  select array_agg((entry.item->>'decision_on')::date order by entry.ordinality) into deadline
  from jsonb_array_elements(public.runa_course_run_list('all','deadline',0,100)->'items') with ordinality entry(item,ordinality)
  where (entry.item->>'offer_id')::uuid=course_id;
  if cardinality(deadline)<>8 or deadline is distinct from (select array_agg(t order by t) from unnest(deadline) t) then
    raise exception 'Decision deadlines were not sorted';
  end if;
end;
$verify$;
select 'Course review filters, stable page order, colours, free places, deadlines and authorization passed' as result;
rollback;

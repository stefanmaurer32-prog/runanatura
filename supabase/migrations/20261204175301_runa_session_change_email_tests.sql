select pg_advisory_xact_lock(174421,31);

alter table public.runa_email_schedule_rules
  drop constraint runa_email_schedule_rules_trigger_event_check,
  drop constraint runa_email_schedule_rules_check,
  drop constraint runa_email_schedule_rules_check1,
  add constraint runa_email_schedule_rules_trigger_event_check check (
    trigger_event in ('course_start','course_end','course_rescheduled','waitlist_expires','order_placed','order_paid',
      'order_cancelled','member_confirmed','membership_started','membership_expiring','membership_revoked')
  ),
  add constraint runa_email_schedule_rules_check check (
    (trigger_event='course_start' and condition_key='booking_confirmed')
    or (trigger_event='course_end' and condition_key='participation_confirmed')
    or (trigger_event='course_rescheduled' and condition_key='session_response_pending' and offset_amount>=0)
    or (trigger_event='waitlist_expires' and condition_key='reservation_open')
    or (trigger_event='order_placed' and condition_key='order_open')
    or (trigger_event='order_paid' and condition_key='order_completed' and offset_amount>=0)
    or (trigger_event='order_cancelled' and condition_key='order_cancelled' and offset_amount>=0)
    or (trigger_event='member_confirmed' and condition_key='account_confirmed')
    or (trigger_event='membership_started' and condition_key='membership_active' and offset_amount>=0)
    or (trigger_event='membership_expiring' and condition_key='membership_ends' and offset_amount<=0)
    or (trigger_event='membership_revoked' and condition_key='membership_revoked' and offset_amount>=0)
  ),
  add constraint runa_email_schedule_rules_check1 check (
    offer_id is null or trigger_event in ('course_start','course_end','course_rescheduled','waitlist_expires')
  );

alter table public.runa_email_test_queue drop constraint runa_email_test_queue_context_kind_check,
  add constraint runa_email_test_queue_context_kind_check check (context_kind in ('booking','order','account','membership','session_change'));

insert into public.runa_email_schedule_rules(title,template_id,trigger_event,condition_key,offset_unit,offset_amount)
select 'Terminverschiebung · Rückmeldung anfragen',t.id,'course_rescheduled','session_response_pending','minutes',0
from public.runa_email_templates t
where t.event_key='kurs_verschiebung' and t.purpose='transactional' and t.trashed_at is null
  and not exists(select 1 from public.runa_email_schedule_rules r where r.trigger_event='course_rescheduled')
order by (t.released is not null) desc,t.id limit 1;

create function runa_booking_access.session_change_email_contexts(p_session uuid,p_response uuid,p_offset integer)
returns jsonb
language plpgsql stable security definer
set search_path=''
as $$
declare result jsonb;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if (p_session is null)=(p_response is null) or p_offset is null or p_offset<0 then
    raise exception 'Invalid session change scope' using errcode='22023';
  end if;

  select coalesce(jsonb_agg(to_jsonb(records) order by records.booking_number::bigint,records.id),'[]'::jsonb) into result
  from (
    select r.id,c.session_id,c.changed_at,c.previous_start,c.new_start,c.new_end,c.id as change_id,
      o.id as offer_id,o.title,coalesce(nullif(s.location,''),o.location) as location,o.requirements,
      b.booking_number::text,b.first_name,b.last_name,b.email,b.is_test_booking,b.total_price,b.currency,
      b.status as booking_status,r.state,s.status as session_status,
      s.starts_at=c.new_start and s.ends_at=c.new_end and b.session_id=c.session_id and not exists(
        select 1 from runa_booking_access.session_changes newer where newer.session_id=c.session_id and newer.revision>c.revision
      ) as current_change,
      exists(select 1 from auth.users u join public.user_roles roles on roles.user_id=u.id
        where u.id=b.user_id and u.email_confirmed_at is not null and not u.is_anonymous
          and roles.role in ('member','admin','superadmin')) as has_account
    from runa_booking_access.session_change_responses r
    join runa_booking_access.session_changes c on c.id=r.change_id
    join public.bookings b on b.id=r.booking_id
    join public.offer_sessions s on s.id=c.session_id
    join public.offers o on o.id=s.offer_id
    where (p_session is not null and c.session_id=p_session and not exists(
      select 1 from runa_booking_access.session_changes newer where newer.session_id=c.session_id and newer.revision>c.revision
    )) or r.id=p_response
    order by b.booking_number,b.id offset p_offset limit 24
  ) records;
  return result;
end;
$$;
revoke all on function runa_booking_access.session_change_email_contexts(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.session_change_email_contexts(uuid,uuid,integer) to authenticated;
create function public.runa_session_change_email_contexts(p_session uuid,p_response uuid default null,p_offset integer default 0)
returns jsonb language sql stable security invoker set search_path=''
as $$ select runa_booking_access.session_change_email_contexts(p_session,p_response,p_offset); $$;
revoke all on function public.runa_session_change_email_contexts(uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.runa_session_change_email_contexts(uuid,uuid,integer) to authenticated;

create function public.runa_record_session_change_email_tests(p_responses uuid[],p_checks jsonb,p_checked timestamptz)
returns void
language plpgsql security invoker set search_path=''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_responses is null or cardinality(p_responses)>24 or jsonb_typeof(p_checks) is distinct from 'array' or p_checked is null then
    raise exception 'Invalid session change check' using errcode='22023';
  end if;
  if jsonb_array_length(p_checks)>2400 then
    raise exception 'Invalid session change check size' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_to_recordset(p_checks) as c(response_id uuid)
    where (c.response_id=any(p_responses)) is distinct from true) then
    raise exception 'Invalid session change check scope' using errcode='22023';
  end if;

  with checks as materialized (
    select * from jsonb_to_recordset(p_checks) as c(response_id uuid,rule_id uuid,result_code text,due_at timestamptz)
  ), recorded as (
    insert into public.runa_email_test_queue as q(context_kind,context_id,package_id,rule_id,result_code,due_at,checked_at)
    select 'session_change',c.response_id,null,c.rule_id,c.result_code,c.due_at,p_checked from checks c order by c.response_id,c.rule_id
    on conflict (context_kind,context_id,package_id,rule_id) do update
      set result_code=excluded.result_code,due_at=excluded.due_at,checked_at=excluded.checked_at
      where q.checked_at<=excluded.checked_at
  )
  update public.runa_email_test_queue q set result_code='rule_unavailable',due_at=null,checked_at=p_checked
  where q.context_kind='session_change' and q.context_id=any(p_responses) and q.checked_at<=p_checked
    and not exists(select 1 from checks c where c.response_id=q.context_id and c.rule_id=q.rule_id);
end;
$$;
revoke all on function public.runa_record_session_change_email_tests(uuid[],jsonb,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.runa_record_session_change_email_tests(uuid[],jsonb,timestamptz) to authenticated;

create function runa_booking_access.session_change_email_test_labels(p_responses uuid[])
returns table(id uuid, booking_number text, title text)
language plpgsql stable security definer
set search_path=''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Administrator access required' using errcode='42501';
  end if;
  if p_responses is null or cardinality(p_responses)>100 then
    raise exception 'Invalid session change label scope' using errcode='22023';
  end if;
  return query
  select r.id,b.booking_number::text,o.title
  from runa_booking_access.session_change_responses r
  join public.bookings b on b.id=r.booking_id
  join public.offers o on o.id=b.offer_id
  where r.id=any(p_responses);
end;
$$;
revoke all on function runa_booking_access.session_change_email_test_labels(uuid[]) from public,anon,authenticated,service_role;
grant execute on function runa_booking_access.session_change_email_test_labels(uuid[]) to authenticated;
create function public.runa_session_change_email_test_labels(p_responses uuid[])
returns table(id uuid, booking_number text, title text)
language sql stable security invoker set search_path=''
as $$ select * from runa_booking_access.session_change_email_test_labels(p_responses); $$;
revoke all on function public.runa_session_change_email_test_labels(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.runa_session_change_email_test_labels(uuid[]) to authenticated;

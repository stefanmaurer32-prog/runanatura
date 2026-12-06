-- Run against a disposable database with synthetic admin, member and source fixtures.
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal1"}', true);
select public.runa_request_own_account_closure();

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
do $$
declare
  case_uuid uuid;
  first_id bigint;
  next_id bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  first_id := public.runa_record_closure_review(case_uuid, 'ready', 'Geprüft');
  next_id := public.runa_record_closure_review(case_uuid, 'ready', 'Geprüft');
  if first_id is distinct from next_id then raise exception 'Duplicate review of same state'; end if;

  if not exists (select 1 from public.runa_privacy_closure_reviews
    where id = first_id and inventory_snapshot ? 'profiles'
    and identity_review_event_id is not null)
  then raise exception 'Approval state not recorded'; end if;

  update public.runa_privacy_cases set identity_method = null where id = case_uuid;
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  next_id := public.runa_record_closure_review(case_uuid, 'ready', 'Geprüft');
  if first_id = next_id then raise exception 'Reverification reused old approval'; end if;
end;
$$;

reset role;
insert into public.bookings(user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
set local role authenticated;
do $$
declare
  case_uuid uuid;
  previous_id bigint;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  select id into previous_id from public.runa_privacy_closure_reviews where case_id = case_uuid order by id desc limit 1;
  if previous_id = public.runa_record_closure_review(case_uuid, 'ready', 'Geprüft')
  then raise exception 'Changed inventory reused old approval'; end if;
end;
$$;
rollback;

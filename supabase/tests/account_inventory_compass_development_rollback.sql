-- Run against a disposable database with synthetic admin, member and Kompass fixtures.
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
  inventory jsonb;
begin
  select id into strict case_uuid from public.runa_privacy_cases where request_kind = 'account_closure';
  update public.runa_privacy_cases set identity_method = 'account' where id = case_uuid;
  inventory := public.runa_account_closure_inventory(case_uuid);
  if inventory is distinct from '{
    "profiles":1,"memberships":2,"orders":1,"bookings":0,
    "lesson_progress":2,"lesson_notes":1,"audio_listening":1,"audio_playlists":0,
    "forum_posts":1,"forum_replies":2,"compass_results":1,"development_goals":2,
    "development_tasks":3,"development_check_ins":0,"journal_entries":1
  }'::jsonb then raise exception 'Wrong inventory or unrelated data counted'; end if;

  update public.runa_privacy_cases set identity_method = null where id = case_uuid;
  begin
    perform public.runa_account_closure_inventory(case_uuid);
    raise exception 'Inventory visible after identity reset';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
rollback;

-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_development_goals (user_id, id, title, next_step, created_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Testziel', 'Schritt 1', '2020-01-01T23:30:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Fremdes Ziel', '', '2020-01-02T23:30:00Z');
insert into public.runa_development_tasks (user_id, id, goal_id, title, completed, created_at)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Testaufgabe', false, '2020-01-02T23:30:00Z');
insert into public.runa_development_check_ins (user_id, id, goal_id, recorded_on, progress, note, created_at)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc', '2020-01-03', 0, E'Noch offen\n\nZweiter Absatz', '2020-01-03T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Entwicklungsdaten', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Entwicklungsdaten';
  items := public.runa_privacy_access_development(target_id, 0);
  if jsonb_array_length(items) <> 3
    or items->0->>'kind' is distinct from 'check_in'
    or items->0->>'progress' is distinct from '0'
    or items->0->>'note' is distinct from E'Noch offen\n\nZweiter Absatz'
    or items->1->>'completed' is distinct from 'false'
    or items->1->>'goal_title' is distinct from 'Testziel'
    or items->2->>'next_step' is distinct from 'Schritt 1' then
    raise exception 'Expected only linked goals, tasks and progress notes';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_development(target_id, 0);
    raise exception 'Development data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

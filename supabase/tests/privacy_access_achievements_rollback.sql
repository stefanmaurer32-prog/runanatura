-- Run against a disposable database with synthetic admin, member, course and award fixtures.
begin;
insert into public.runa_course_participation_confirmations
  (id, user_id, slug, course_version, course_title, participant_name, is_workbook, lesson_count, issued_at)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'testkurs', 2, 'Testkurs', 'Person Test', false, 3, '2020-01-01T23:30:00Z');
insert into public.runa_growth_awards
  (id, user_id, rule_id, title, message, symbol, metric, achieved, awarded_at)
values
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '11111111-1111-4111-8111-111111111111', 'Testauszeichnung', 'Geschafft', 'star', 'finished_courses', 3, '2020-01-03T00:00:00Z'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '11111111-1111-4111-8111-111111111111', 'Fremde Auszeichnung', '', 'star', 'finished_courses', 3, '2020-01-04T00:00:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Nachweisauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Nachweisauskunft';
  items := public.runa_privacy_access_achievements(target_id, 0);
  if jsonb_array_length(items) <> 2
    or items->0->>'kind' is distinct from 'award'
    or items->0->>'title' is distinct from 'Testauszeichnung'
    or items->1->>'participant_name' is distinct from 'Person Test'
    or items->1->>'recorded_on' is distinct from '2020-01-02'
    or items->0 ? 'rule_id' or items->1 ? 'user_id' then
    raise exception 'Expected both achievements for the linked account only';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_achievements(target_id, 0);
    raise exception 'Achievements accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

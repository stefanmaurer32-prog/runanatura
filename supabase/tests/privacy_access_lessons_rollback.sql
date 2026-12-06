-- Run against a disposable database with the synthetic admin and member fixtures.
begin;
insert into public.runa_course_publications (slug, title, curriculum)
values ('testkurs', 'Testkurs', '[{"lessons":[{"id":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","title":"Einführung","body":"Unrelated content"}]}]');
insert into public.runa_course_lesson_progress (user_id, slug, lesson_id, content_hash, completed_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'testkurs', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', repeat('a', 64), '2020-01-01T23:30:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'testkurs', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', repeat('b', 64), null),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'testkurs', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', repeat('c', 64), null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Lektionsauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Lektionsauskunft';
  items := public.runa_privacy_access_lessons(target_id);
  if jsonb_array_length(items) <> 2 or items->0->>'lesson_title' is distinct from 'Einführung'
    or items->0->>'completed_on' is distinct from '2020-01-02'
    or items->1->>'lesson_id' is distinct from 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    or items->1->>'completed_on' is not null
    or items->0 ? 'content_hash' or items->0 ? 'body' then
    raise exception 'Expected only linked progress and preserved historical entries';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_lessons(target_id);
    raise exception 'Lessons accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

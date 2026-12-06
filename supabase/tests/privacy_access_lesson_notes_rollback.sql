-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_private_lesson_notes (user_id, id, course_title, lesson_title, note, updated_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Testkurs', 'Einführung',
    E'Erste Zeile\n\nZweite Zeile', '2020-01-01T23:30:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Testkurs', 'Einführung',
    'Fremder Inhalt', '2020-01-02T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Notizauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Notizauskunft';
  items := public.runa_privacy_access_lesson_notes(target_id);
  if jsonb_array_length(items) <> 1
    or items->0->>'note' is distinct from E'Erste Zeile\n\nZweite Zeile'
    or items->0->>'updated_on' is distinct from '2020-01-02'
    or items->0 ? 'revision' then
    raise exception 'Expected only the verified account note with intact formatting';
  end if;
  update public.runa_privacy_cases set status = 'closed' where id = target_id;
  begin
    perform public.runa_privacy_access_lesson_notes(target_id);
    raise exception 'Closed case could read notes';
  exception when invalid_parameter_value then null;
  end;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_lesson_notes(target_id);
    raise exception 'Lesson notes accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

-- Run against a disposable database with synthetic admin, member and workbook fixtures.
begin;
insert into public.runa_workbook_answers
  (id, user_id, slug, lesson_id, workbook_title, lesson_title, exercise_hash, answer, updated_at)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'testbuch', '11111111-1111-4111-8111-111111111111', 'Testbuch', 'Reflexion',
    repeat('a', 64), E'Erste Zeile\n\nZweite Zeile', '2020-01-01T23:30:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'testbuch', '11111111-1111-4111-8111-111111111111', 'Testbuch', 'Reflexion',
    repeat('a', 64), 'Fremde Antwort', '2020-01-04T23:30:00Z');
insert into public.runa_workbook_table_answers
  (id, user_id, slug, lesson_id, block_id, workbook_title, table_title, layout, entries, updated_at)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'testbuch', '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'Testbuch', 'Tabelle',
  '{"columns":["Antwort"],"rows":[[""]]}', '{"0-0":"Eigene Tabellenantwort"}', '2020-01-03T00:00:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Arbeitsbuchauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Arbeitsbuchauskunft';
  items := public.runa_privacy_access_workbook(target_id, 0);
  if jsonb_array_length(items) <> 2
    or items->0->>'kind' is distinct from 'table'
    or items->0->'entries'->>'0-0' is distinct from 'Eigene Tabellenantwort'
    or items->1->>'answer' is distinct from E'Erste Zeile\n\nZweite Zeile'
    or items->1->>'updated_on' is distinct from '2020-01-02'
    or items->1 ? 'exercise_hash' then
    raise exception 'Expected only linked account answers with intact original text and table structure';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_workbook(target_id, 0);
    raise exception 'Workbook data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_growth_journal (user_id, id, kind, recorded_on, title, note, mood)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'reflection', '2020-01-04',
    'Testeintrag', E'Erster Absatz\n\nZweiter Absatz', 'calm'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'reflection', '2020-01-05',
    'Fremder Eintrag', 'Fremder Text', null);

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Tagebuchauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Tagebuchauskunft';
  items := public.runa_privacy_access_journal(target_id, 0);
  if jsonb_array_length(items) <> 1
    or items->0->>'note' is distinct from E'Erster Absatz\n\nZweiter Absatz'
    or items->0->>'mood' is distinct from 'calm'
    or items->0->>'recorded_on' is distinct from '2020-01-04' then
    raise exception 'Expected only the verified account journal text';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_journal(target_id, 0);
    raise exception 'Journal accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

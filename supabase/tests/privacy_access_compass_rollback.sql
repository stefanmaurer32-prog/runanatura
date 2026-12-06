-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_compass_results (user_id, id, slug, source_revision, summary, created_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'testkompass', 2,
    '{"title":"Testauswertung","themes":[{"title":"Ruhe","score":3}],"goals":["Spaziergang"]}', '2020-01-01T23:30:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'testkompass', 2,
    '{"title":"Fremde Auswertung"}', '2020-01-02T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Kompassauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Kompassauskunft';
  items := public.runa_privacy_access_compass(target_id);
  if jsonb_array_length(items) <> 1
    or items->0->'summary'->>'title' is distinct from 'Testauswertung'
    or items->0->>'created_on' is distinct from '2020-01-02'
    or items->0->>'source_revision' is distinct from '2'
    or items->0 ? 'user_id' then
    raise exception 'Expected stored evaluation data for the linked account only';
  end if;
  update public.runa_privacy_cases set identity_method = null where id = target_id;
  begin
    perform public.runa_privacy_access_compass(target_id);
    raise exception 'Unverified case could read the compass result';
  exception when invalid_parameter_value then null;
  end;
end;
$$;
rollback;

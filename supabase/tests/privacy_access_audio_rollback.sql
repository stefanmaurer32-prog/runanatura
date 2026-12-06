-- Run against a disposable database with the synthetic admin and member fixtures.
begin;
insert into public.runa_audio_entries (id, title)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Testmeditation');
insert into public.runa_audio_listening (user_id, entry_id, favorite, resume_seconds, media_version)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true, 0, 'test-version'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', false, 99, 'other-version');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Audiothekauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Audiothekauskunft';
  items := public.runa_privacy_access_audio(target_id);
  if jsonb_array_length(items) <> 1 or items->0->>'title' is distinct from 'Testmeditation'
    or items->0->>'favorite' is distinct from 'true'
    or items->0->>'resume_seconds' is distinct from '0'
    or items->0->>'media_version' is distinct from 'test-version'
    or items->0 ? 'user_id' then
    raise exception 'Expected the verified account’s listening record only';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);
  begin
    perform public.runa_privacy_access_audio(target_id);
    raise exception 'Non-admin could read an audio source page';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

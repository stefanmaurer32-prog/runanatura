-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_audio_entries (id, title)
values ('audio-a', 'Später hinzugefügt'), ('audio-b', 'Zuerst hinzugefügt');
insert into public.runa_audio_playlists (user_id, id, name, created_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Testliste', '2020-01-01T23:30:00Z'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Leere Liste', '2020-01-01T20:00:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Fremde Liste', '2020-01-03T23:30:00Z');
insert into public.runa_audio_playlist_items (playlist_id, entry_id, added_at)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'audio-a', '2020-01-04T23:30:00Z'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'audio-b', '2020-01-03T23:30:00Z'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'audio-a', '2020-01-05T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Listenauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Listenauskunft';
  items := public.runa_privacy_access_playlists(target_id);
  if jsonb_array_length(items) <> 2 or items->0->>'name' is distinct from 'Testliste'
    or items->0->>'created_on' is distinct from '2020-01-02'
    or items->0->'entries'->0->>'entry_id' is distinct from 'audio-b'
    or items->0->'entries'->1->>'entry_id' is distinct from 'audio-a'
    or items->1->'entries' is distinct from '[]'::jsonb then
    raise exception 'Expected ordered audio entries, an empty playlist and no foreign data';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_playlists(target_id);
    raise exception 'Playlist accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

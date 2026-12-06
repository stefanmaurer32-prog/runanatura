-- Run against a disposable database with synthetic admin and member fixtures.
begin;
insert into public.runa_community_posts (id, author_id, author, group_slug, title, body, hidden, created_at)
values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Testmitglied', 'testgruppe',
    'Eigener Beitrag', 'Eigener Text', true, '2020-01-01T23:30:00Z'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fremder Anzeigename', 'testgruppe',
    'Fremder Beitrag', 'Fremder Text', false, '2020-01-02T23:30:00Z');
insert into public.runa_community_replies (id, post_id, author_id, author, body, hidden, created_at)
values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Testmitglied', E'Eigene Antwort\n\nAbsatz', false, '2020-01-03T23:30:00Z'),
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fremder Anzeigename', 'Fremde Antwort', false, '2020-01-04T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Forumauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Forumauskunft';
  items := public.runa_privacy_access_forum(target_id, 0);
  if jsonb_array_length(items) <> 2
    or items->0->>'kind' is distinct from 'reply'
    or items->0->>'post_id' is distinct from 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    or items->0->>'body' is distinct from E'Eigene Antwort\n\nAbsatz'
    or items->1->>'hidden' is distinct from 'true'
    or items->1->>'created_on' is distinct from '2020-01-02'
    or items::text like '%Fremder%' then
    raise exception 'Expected only the account’s own posts and replies';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_forum(target_id, 0);
    raise exception 'Forum data accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

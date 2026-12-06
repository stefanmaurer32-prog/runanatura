-- Run against a disposable database with synthetic admin, member and course fixtures.
begin;
insert into public.runa_course_ratings (user_id, slug, course_version, course_title, rating, updated_at)
values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'testkurs', 2, 'Testkurs', 4, '2020-01-01T23:30:00Z'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'testkurs', 2, 'Testkurs', 1, '2020-01-04T23:30:00Z');

select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'Bewertungsauskunft', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
  items jsonb;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'Bewertungsauskunft';
  items := public.runa_privacy_access_ratings(target_id, 0);
  if jsonb_array_length(items) <> 1 or items->0->>'rating' is distinct from '4'
    or items->0->>'course_version' is distinct from '2'
    or items->0->>'updated_on' is distinct from '2020-01-02'
    or items->0 ? 'user_id' then
    raise exception 'Expected only the rating from the verified account';
  end if;
  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  begin
    perform public.runa_privacy_access_ratings(target_id, 0);
    raise exception 'Ratings accessible without two factors';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

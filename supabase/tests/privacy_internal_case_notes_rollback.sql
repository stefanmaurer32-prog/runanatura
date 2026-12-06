-- Run against a disposable database with synthetic admin and member fixtures.
begin;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
insert into public.runa_privacy_cases
  (request_kind, first_name, last_name, contact_email, intake_channel, received_on, due_on, requester_user_id, identity_method)
values ('access', 'Test', 'InterneFallnotiz', 'member@example.invalid', 'phone', '2030-01-01', '2030-01-31',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'account');

set local role authenticated;
do $$
declare
  target_id uuid;
begin
  select id into strict target_id from public.runa_privacy_cases where last_name = 'InterneFallnotiz';
  perform public.runa_add_privacy_case_note(target_id, E'  Erste Zeile\n\nZweiter Absatz  ');
  if (select count(*) from public.runa_privacy_case_notes where case_id = target_id
    and actor_id = auth.uid() and body = E'Erste Zeile\n\nZweiter Absatz') <> 1 then
    raise exception 'Expected a note with author and preserved paragraphs';
  end if;
  if exists (select 1 from public.runa_privacy_report_drafts where case_id = target_id) then
    raise exception 'Internal note leaked into the draft';
  end if;

  perform set_config('request.jwt.claims',
    '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","aal":"aal2"}', true);
  if exists (select 1 from public.runa_privacy_case_notes) then
    raise exception 'A member can read internal notes';
  end if;
  begin
    perform public.runa_add_privacy_case_note(target_id, 'Member note');
    raise exception 'A member can write internal notes';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal1"}', true);
  if exists (select 1 from public.runa_privacy_case_notes) then
    raise exception 'An admin can read without a second factor';
  end if;
  begin
    perform public.runa_add_privacy_case_note(target_id, 'Unverified admin note');
    raise exception 'An admin can write without a second factor';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',
    '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","aal":"aal2"}', true);
  update public.runa_privacy_cases set status = 'closed' where id = target_id;
  begin
    perform public.runa_add_privacy_case_note(target_id, 'Closed case note');
    raise exception 'A closed case accepted a note';
  exception when invalid_parameter_value then null;
  end;
  if (select count(*) from public.runa_privacy_case_notes where case_id = target_id) <> 1 then
    raise exception 'Expected original note to remain visible in the archived case';
  end if;
end;
$$;
rollback;

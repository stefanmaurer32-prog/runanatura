-- Run as the database owner. All draft changes and test publications roll back.
begin;
select set_config('runa.admin', coalesce(
  (select user_id::text from public.user_roles where role in ('admin', 'superadmin') limit 1), ''
), true) <> '' as admin_fixture_present;

do $privileges$
begin
  if has_function_privilege('anon', 'public.publish_legal_test_revision(text,text,boolean)', 'execute')
    or has_function_privilege('service_role', 'public.publish_legal_test_revision(text,text,boolean)', 'execute')
    or has_function_privilege('authenticated', 'public.publish_legal_document(text,boolean)', 'execute') then
    raise exception 'Unexpected execution grant';
  end if;
end;
$privileges$;

set local role authenticated;
do $test$
declare
  kind text;
  old_version uuid;
  draft jsonb;
  saved jsonb;
  published jsonb;
  repeated jsonb;
  visible_sections jsonb;
  saved_sections jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  begin
    perform public.publish_legal_test_revision('agb', repeat('0', 64), true);
    raise exception 'Non-admin publication accepted';
  exception when raise_exception then
    if sqlerrm <> 'Keine Berechtigung' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', current_setting('runa.admin'), true);
  if public.is_admin() is distinct from true then raise exception 'Admin fixture unavailable'; end if;
  if (select booking_mode from public.booking_security_settings where id = 1) is distinct from 'disabled' then
    raise exception 'Publication test requires disabled bookings';
  end if;

  foreach kind in array array['agb', 'datenschutz'] loop
    select version_id into old_version from public.legal_document_current where document_type = kind;
    draft := public.get_legal_document_draft(kind);
    begin
      perform public.publish_legal_test_revision(kind, draft->>'revision_token', false);
      raise exception 'Unconfirmed publication accepted';
    exception when raise_exception then
      if sqlerrm <> 'LEGAL_PUBLICATION_UNCONFIRMED' then raise; end if;
    end;

    saved := public.save_legal_document_draft(kind, draft->>'revision_token', 'Test mit Rollback',
      '[{"id":null,"title":"","subtitle":"","content":"  ","visible":true}]'::jsonb);
    begin
      perform public.publish_legal_test_revision(kind, saved->>'revision_token', true);
      raise exception 'Empty publication accepted';
    exception when raise_exception then
      if sqlerrm <> 'LEGAL_PUBLICATION_EMPTY' then raise; end if;
    end;

    saved_sections := '[
      {"id":null,"title":"Erster Abschnitt","subtitle":"","content":"Sichtbarer Text","visible":true},
      {"id":null,"title":"Verborgener Abschnitt","subtitle":"","content":"Interner Text","visible":false},
      {"id":null,"title":"Letzter Abschnitt","subtitle":"","content":"Ein zweiter Absatz","visible":true}
    ]'::jsonb;
    draft := saved;
    saved := public.save_legal_document_draft(kind, draft->>'revision_token', 'Test mit Rollback', saved_sections);

    begin
      perform public.publish_legal_test_revision(kind, draft->>'revision_token', true);
      raise exception 'Stale publication accepted';
    exception when raise_exception then
      if sqlerrm <> 'ENTWURF_KONFLIKT' then raise; end if;
    end;
    if (select version_id from public.legal_document_current where document_type = kind) is distinct from old_version then
      raise exception 'A rejected publication changed the active version';
    end if;

    published := public.publish_legal_test_revision(kind, saved->>'revision_token', true);
    if published->>'is_test' is distinct from 'true' or published->>'booking_enabled' is distinct from 'false'
      or coalesce(published->>'version','') not like 'TEST-%'
      or not exists (
        select 1 from public.legal_document_current c
        join public.legal_document_versions v on v.id = c.version_id
        where c.document_type = kind and v.id = (published->>'document_id')::uuid
      ) then
      raise exception 'Test publication missing or inactive';
    end if;
    if old_version is not null and not exists (select 1 from public.legal_document_versions where id = old_version) then
      raise exception 'Earlier version was not archived';
    end if;

    select content->'sections' into visible_sections
    from public.legal_document_versions where id = (published->>'document_id')::uuid;
    if jsonb_array_length(visible_sections) is distinct from 2
      or visible_sections->0->>'title' is distinct from 'Erster Abschnitt'
      or visible_sections->1->>'title' is distinct from 'Letzter Abschnitt' then
      raise exception 'Snapshot content or order differs from the preview';
    end if;

    draft := public.get_legal_document_draft(kind);
    repeated := public.publish_legal_test_revision(kind, draft->>'revision_token', true);
    if repeated->>'existing' is distinct from 'true' or repeated->>'version' is distinct from published->>'version' then
      raise exception 'Unchanged content created a duplicate version';
    end if;
  end loop;
end;
$test$;
reset role;
rollback;
select 'passed' as tested_with_rollback, booking_mode from public.booking_security_settings where id = 1;

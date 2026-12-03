-- Run against the Runa Natura database as its owner. All test writes are rolled back.
begin;
select set_config('runa.admin',coalesce((select user_id::text from public.user_roles where role in ('admin','superadmin') limit 1),''),true) is not null;
select set_config('runa.public',md5(public.get_current_legal_documents()::text),true) is not null;
set local role authenticated;
do $test$
declare draft jsonb; saved jsonb; kind text;
begin
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
  begin
    perform public.get_legal_document_draft('agb');
    raise exception 'Expected access denial';
  exception when raise_exception then
    if sqlerrm <> 'Keine Berechtigung' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',current_setting('runa.admin'),true);
  if public.is_admin() is distinct from true then raise exception 'Admin fixture unavailable'; end if;
  foreach kind in array array['agb','datenschutz'] loop
    draft := public.get_legal_document_draft(kind);
    if coalesce(draft->>'revision_token','') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid draft token'; end if;
    begin
      perform public.save_legal_document_draft(kind,repeat('0',64),draft->>'title',draft->'sections');
      raise exception 'Expected conflict';
    exception when raise_exception then
      if sqlerrm <> 'ENTWURF_KONFLIKT' then raise; end if;
    end;
    saved := public.save_legal_document_draft(kind,draft->>'revision_token','Transaktionstest',draft->'sections');
    if saved->>'title' is distinct from 'Transaktionstest' or saved->>'revision_token' is not distinct from draft->>'revision_token' then
      raise exception 'Save or revision failed for %',kind;
    end if;
  end loop;
  if md5(public.get_current_legal_documents()::text) is distinct from current_setting('runa.public') then raise exception 'Public version changed'; end if;
end;
$test$;
reset role;
rollback;
select 'passed' as draft_security_and_save, booking_mode from public.booking_security_settings;

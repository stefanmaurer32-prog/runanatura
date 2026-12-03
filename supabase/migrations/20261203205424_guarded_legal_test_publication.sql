-- Publish the exact saved revision reviewed by an administrator.
create or replace function public.publish_legal_test_revision(
  p_document_type text,
  p_revision_token text,
  p_confirmed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_draft jsonb;
  v_current public.legal_document_versions%rowtype;
  v_visible_sections jsonb;
  v_booking_mode text;
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise exception 'Keine Berechtigung';
  end if;
  if p_document_type is null or p_document_type not in ('agb', 'datenschutz')
    or p_revision_token is null or p_revision_token !~ '^[0-9a-f]{64}$' then
    raise exception 'LEGAL_PUBLICATION_INVALID';
  end if;
  if p_confirmed is distinct from true then
    raise exception 'LEGAL_PUBLICATION_UNCONFIRMED';
  end if;

  -- Use the publication routine's lock order. Draft saves also lock the CMS page.
  select booking_mode into v_booking_mode
  from public.booking_security_settings where id = 1 for share;
  if v_booking_mode is distinct from 'disabled' then
    raise exception 'LEGAL_PUBLICATION_BOOKING_MODE';
  end if;

  perform 1 from public.cms_pages
  where slug = p_document_type and status <> 'archived' for update;
  if not found then
    raise exception 'LEGAL_PUBLICATION_INVALID';
  end if;

  v_draft := public.get_legal_draft_internal(p_document_type);
  if v_draft->>'revision_token' is distinct from p_revision_token then
    raise exception 'ENTWURF_KONFLIKT';
  end if;

  select jsonb_agg(section.value - 'updated_at' order by section.position)
  into v_visible_sections
  from jsonb_array_elements(v_draft->'sections') with ordinality as section(value, position)
  where section.value->>'visible' = 'true';
  if not exists (
    select 1 from jsonb_array_elements(v_visible_sections) as section(value)
    where section.value->>'content' ~ '[^[:space:]]'
  ) then
    raise exception 'LEGAL_PUBLICATION_EMPTY';
  end if;

  select v.* into v_current
  from public.legal_document_current c
  join public.legal_document_versions v on v.id = c.version_id
  where c.document_type = p_document_type;
  if found then
    if left(v_current.version, 5) <> 'TEST-' then
      raise exception 'LEGAL_PUBLICATION_ACTIVE_RELEASE';
    end if;
    if v_current.content->'page_id' = v_draft->'page_id'
      and v_current.content->'title' = v_draft->'title'
      and v_current.content->'seo_title' = v_draft->'seo_title'
      and v_current.content->'seo_description' = v_draft->'seo_description'
      and v_current.content->'sections' = v_visible_sections then
      return jsonb_build_object('success', true, 'existing', true, 'is_test', true,
        'document_type', p_document_type, 'version', v_current.version, 'booking_enabled', false);
    end if;
  end if;

  return public.publish_legal_document(p_document_type, true);
end;
$function$;

revoke all on function public.publish_legal_test_revision(text, text, boolean)
from public, anon, authenticated, service_role;
grant execute on function public.publish_legal_test_revision(text, text, boolean) to authenticated;

-- The original routine remains internal so callers cannot skip the revision check.
revoke all on function public.publish_legal_document(text, boolean)
from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';

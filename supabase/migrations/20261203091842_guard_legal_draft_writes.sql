-- Protect legal drafts against direct CMS writes.
CREATE OR REPLACE FUNCTION public.guard_legal_draft_writes()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE protected_row boolean := false;
BEGIN
  IF TG_TABLE_NAME = 'cms_pages' THEN
    IF TG_OP <> 'INSERT' THEN protected_row := OLD.slug IN ('agb','datenschutz'); END IF;
    IF TG_OP <> 'DELETE' THEN protected_row := protected_row OR NEW.slug IN ('agb','datenschutz'); END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN
      protected_row := EXISTS (SELECT 1 FROM public.cms_pages WHERE id=OLD.page_id AND slug IN ('agb','datenschutz'));
    END IF;
    IF TG_OP <> 'DELETE' THEN
      protected_row := protected_row OR EXISTS (SELECT 1 FROM public.cms_pages WHERE id=NEW.page_id AND slug IN ('agb','datenschutz'));
    END IF;
  END IF;
  IF protected_row AND current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Rechtliche Dokumente nur über die geschützte Dokumentverwaltung bearbeiten.';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_legal_draft_writes() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER guard_legal_page_writes BEFORE INSERT OR UPDATE OR DELETE ON public.cms_pages FOR EACH ROW EXECUTE FUNCTION public.guard_legal_draft_writes();
CREATE TRIGGER guard_legal_section_writes BEFORE INSERT OR UPDATE OR DELETE ON public.cms_sections FOR EACH ROW EXECUTE FUNCTION public.guard_legal_draft_writes();
ALTER FUNCTION public.cms_restore_revision(uuid,integer) RENAME TO cms_restore_revision_internal;
REVOKE ALL ON FUNCTION public.cms_restore_revision_internal(uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.cms_restore_revision(p_page_id uuid,p_version_number integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_slug text;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Keine Berechtigung'; END IF;
  SELECT slug INTO v_slug FROM public.cms_pages WHERE id=p_page_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Webseite nicht gefunden'; END IF;
  IF v_slug IN ('agb','datenschutz') THEN RAISE EXCEPTION 'Rechtliche Dokumente nur über die geschützte Dokumentverwaltung bearbeiten.'; END IF;
  RETURN public.cms_restore_revision_internal(p_page_id,p_version_number);
END;
$$;
REVOKE ALL ON FUNCTION public.cms_restore_revision(uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cms_restore_revision(uuid,integer) TO authenticated;
NOTIFY pgrst, 'reload schema';

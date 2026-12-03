BEGIN;

-- ==========================================
-- 1. SICHERHEITSPRÜFUNG
-- ==========================================

DO $$
BEGIN

    IF (
        SELECT booking_mode
        FROM public.booking_security_settings
        WHERE id = 1
    ) IS DISTINCT FROM 'disabled' THEN

        RAISE EXCEPTION
            'Buchungen müssen deaktiviert sein.';

    END IF;

END;
$$;


-- ==========================================
-- 2. RECHTLICHE CMS-SEITEN SCHÜTZEN
-- ==========================================

CREATE OR REPLACE FUNCTION
public.protect_legal_cms_pages()

RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''

AS $$
BEGIN

    -- Löschen rechtlicher Seiten verhindern

    IF TG_OP = 'DELETE' THEN

        IF OLD.slug IN (
            'agb',
            'datenschutz'
        ) THEN

            RAISE EXCEPTION
                'Rechtliche Webseiten dürfen nicht gelöscht werden.';

        END IF;

        RETURN OLD;

    END IF;


    -- Rechtliche Seiten schützen

    IF OLD.slug IN (
        'agb',
        'datenschutz'
    ) THEN

        -- URL darf nicht verändert werden

        IF NEW.slug IS DISTINCT FROM OLD.slug THEN

            RAISE EXCEPTION
                'Die URL einer rechtlichen Webseite darf nicht verändert werden.';

        END IF;


        -- Seiten-ID darf nicht verändert werden

        IF NEW.id IS DISTINCT FROM OLD.id THEN

            RAISE EXCEPTION
                'Die ID einer rechtlichen Webseite darf nicht verändert werden.';

        END IF;


        -- Archivierung verhindern

        IF NEW.status = 'archived' THEN

            RAISE EXCEPTION
                'Rechtliche Webseiten dürfen nicht archiviert werden.';

        END IF;

    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    protect_legal_cms_pages
ON public.cms_pages;


CREATE TRIGGER protect_legal_cms_pages

BEFORE UPDATE OR DELETE

ON public.cms_pages

FOR EACH ROW

EXECUTE FUNCTION
    public.protect_legal_cms_pages();


-- ==========================================
-- 3. VERÖFFENTLICHTE CMS-INHALTE SCHÜTZEN
-- ==========================================

CREATE OR REPLACE FUNCTION
public.protect_legal_cms_publication()

RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''

AS $$
DECLARE

    v_protected boolean := false;

    v_internal_owner name;

BEGIN

    -- Eigentümer der internen
    -- Veröffentlichungsfunktion bestimmen

    SELECT pg_get_userbyid(p.proowner)
    INTO STRICT v_internal_owner

    FROM pg_proc p

    WHERE p.oid =
        'public.cms_publish_page_internal(uuid)'
        ::regprocedure;


    -- Bisherigen Datensatz überprüfen

    IF TG_OP IN ('UPDATE', 'DELETE') THEN

        IF OLD.slug IN (
            'agb',
            'datenschutz'
        )
        OR EXISTS (

            SELECT 1
            FROM public.cms_pages p

            WHERE p.id = OLD.page_id

              AND p.slug IN (
                  'agb',
                  'datenschutz'
              )

        ) THEN

            v_protected := true;

        END IF;

    END IF;


    -- Neuen Datensatz überprüfen

    IF TG_OP IN ('INSERT', 'UPDATE') THEN

        IF NEW.slug IN (
            'agb',
            'datenschutz'
        )
        OR EXISTS (

            SELECT 1
            FROM public.cms_pages p

            WHERE p.id = NEW.page_id

              AND p.slug IN (
                  'agb',
                  'datenschutz'
              )

        ) THEN

            v_protected := true;

        END IF;

    END IF;


    -- Direkte Änderungen verhindern

    IF v_protected THEN

        IF TG_OP = 'DELETE' THEN

            RAISE EXCEPTION
                'Veröffentlichte rechtliche Webseiten dürfen nicht gelöscht werden.';

        END IF;


        IF current_user IS DISTINCT FROM
            v_internal_owner
        THEN

            RAISE EXCEPTION
                'Rechtliche Dokumente müssen über die spezielle Veröffentlichungsfunktion veröffentlicht werden.';

        END IF;

    END IF;


    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;

END;
$$;


DROP TRIGGER IF EXISTS
    protect_legal_cms_publication
ON public.cms_published_pages;


CREATE TRIGGER protect_legal_cms_publication

BEFORE INSERT OR UPDATE OR DELETE

ON public.cms_published_pages

FOR EACH ROW

EXECUTE FUNCTION
    public.protect_legal_cms_publication();


-- ==========================================
-- 4. TRUNCATE-SCHUTZ
-- ==========================================

CREATE OR REPLACE FUNCTION
public.protect_legal_cms_truncate()

RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''

AS $$
BEGIN

    RAISE EXCEPTION
        'Diese CMS-Tabelle enthält geschützte rechtliche Dokumente und darf nicht vollständig geleert werden.';

END;
$$;


DROP TRIGGER IF EXISTS
    protect_legal_cms_pages_truncate
ON public.cms_pages;


CREATE TRIGGER protect_legal_cms_pages_truncate

BEFORE TRUNCATE

ON public.cms_pages

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.protect_legal_cms_truncate();


DROP TRIGGER IF EXISTS
    protect_legal_cms_publication_truncate
ON public.cms_published_pages;


CREATE TRIGGER
    protect_legal_cms_publication_truncate

BEFORE TRUNCATE

ON public.cms_published_pages

FOR EACH STATEMENT

EXECUTE FUNCTION
    public.protect_legal_cms_truncate();


-- ==========================================
-- 5. FUNKTIONSBERECHTIGUNGEN
-- ==========================================

REVOKE ALL
ON FUNCTION public.protect_legal_cms_pages()
FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL
ON FUNCTION public.protect_legal_cms_publication()
FROM PUBLIC, anon, authenticated, service_role;


REVOKE ALL
ON FUNCTION public.protect_legal_cms_truncate()
FROM PUBLIC, anon, authenticated, service_role;


-- ==========================================
-- 6. TRUNCATE-BERECHTIGUNGEN ENTFERNEN
-- ==========================================

REVOKE TRUNCATE

ON TABLE

    public.cms_pages,

    public.cms_published_pages,

    public.legal_document_versions,

    public.legal_document_current

FROM PUBLIC, anon, authenticated, service_role;


-- ==========================================
-- 7. SCHEMA AKTUALISIEREN
-- ==========================================

NOTIFY pgrst, 'reload schema';

COMMIT;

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
-- 2. BESTEHENDE CMS-FUNKTION INTERN SICHERN
-- ==========================================

ALTER FUNCTION public.cms_publish_page(uuid)
RENAME TO cms_publish_page_internal;

REVOKE ALL
ON FUNCTION public.cms_publish_page_internal(uuid)
FROM PUBLIC, anon, authenticated, service_role;


-- ==========================================
-- 3. NORMALE CMS-VERÖFFENTLICHUNG
-- ==========================================

CREATE FUNCTION public.cms_publish_page(
    p_page_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_slug text;
BEGIN

    IF auth.uid() IS NULL
       OR public.is_admin() IS DISTINCT FROM true
    THEN
        RAISE EXCEPTION 'Keine Berechtigung';
    END IF;

    SELECT slug
    INTO v_slug
    FROM public.cms_pages
    WHERE id = p_page_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Webseite nicht gefunden';
    END IF;

    IF v_slug IN ('agb', 'datenschutz') THEN

        RAISE EXCEPTION
            'Rechtliche Dokumente müssen über die spezielle Veröffentlichungsfunktion veröffentlicht werden.';

    END IF;

    RETURN public.cms_publish_page_internal(
        p_page_id
    );

END;
$$;

REVOKE ALL
ON FUNCTION public.cms_publish_page(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.cms_publish_page(uuid)
TO authenticated;


-- ==========================================
-- 4. RECHTLICHE DOKUMENTE VERÖFFENTLICHEN
-- ==========================================

CREATE FUNCTION public.publish_legal_document(
    p_document_type text,
    p_confirmed boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE

    v_user_id uuid;
    v_page_id uuid;
    v_title text;
    v_snapshot jsonb;

    v_cms_version integer;
    v_legal_version text;
    v_document_id uuid;

    v_published_at timestamptz;

    v_booking_mode text;

BEGIN

    -- Administratorrechte prüfen

    v_user_id := auth.uid();

    IF v_user_id IS NULL
       OR public.is_admin() IS DISTINCT FROM true
    THEN
        RAISE EXCEPTION 'Keine Berechtigung';
    END IF;


    -- Dokumenttyp prüfen

    IF p_document_type IS NULL
       OR p_document_type NOT IN (
           'agb',
           'datenschutz'
       )
    THEN
        RAISE EXCEPTION
            'Ungültiger Dokumenttyp';
    END IF;


    -- Ausdrückliche Bestätigung verlangen

    IF p_confirmed IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'Die Veröffentlichung muss bestätigt werden.';

    END IF;


    -- Sicherheitsmodus prüfen und sperren

    SELECT booking_mode
    INTO v_booking_mode
    FROM public.booking_security_settings
    WHERE id = 1
    FOR SHARE;

    IF v_booking_mode IS DISTINCT FROM 'disabled'
    THEN

        RAISE EXCEPTION
            'Die Veröffentlichung ist momentan nur bei deaktivierten Buchungen erlaubt.';

    END IF;


    -- CMS-Seite laden und sperren

    SELECT id, title
    INTO v_page_id, v_title
    FROM public.cms_pages
    WHERE slug = p_document_type
      AND status <> 'archived'
    FOR UPDATE;

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Rechtliche Webseite nicht gefunden';

    END IF;


    -- Titel kontrollieren

    IF char_length(btrim(v_title)) < 1
       OR char_length(btrim(v_title)) > 280
    THEN

        RAISE EXCEPTION
            'Ungültiger Dokumenttitel';

    END IF;


    -- Vorhandene CMS-Funktion verwenden

    v_cms_version :=
        public.cms_publish_page_internal(
            v_page_id
        );


    -- Exakt veröffentlichten Snapshot laden

    SELECT snapshot, published_at
    INTO STRICT v_snapshot, v_published_at
    FROM public.cms_published_pages
    WHERE page_id = v_page_id
      AND slug = p_document_type;


    -- Dokumentstruktur überprüfen

    IF jsonb_typeof(
        v_snapshot -> 'sections'
    ) IS DISTINCT FROM 'array'
    THEN

        RAISE EXCEPTION
            'Ungültige Dokumentstruktur';

    END IF;


    -- Leere Dokumente verhindern

    IF NOT EXISTS (

        SELECT 1

        FROM jsonb_array_elements(
            v_snapshot -> 'sections'
        ) AS s(section)

        WHERE s.section ->> 'visible' = 'true'

          AND char_length(
              btrim(
                  COALESCE(
                      s.section ->> 'content',
                      ''
                  )
              )
          ) > 0

    ) THEN

        RAISE EXCEPTION
            'Das Dokument enthält keinen sichtbaren Text.';

    END IF;


    -- Automatische Testversionsnummer

    v_legal_version :=
        'TEST-'
        || to_char(
            v_published_at
                AT TIME ZONE 'Europe/Zurich',
            'YYYY-MM-DD'
        )
        || '-cms-v'
        || v_cms_version::text;


    -- Neue unveränderbare Version archivieren

    INSERT INTO public.legal_document_versions (

        document_type,
        version,
        title,
        content,
        published_at,
        published_by

    )
    VALUES (

        p_document_type,
        v_legal_version,
        'TEST – ' || btrim(v_title),
        v_snapshot,
        v_published_at,
        v_user_id

    )
    RETURNING id INTO v_document_id;


    -- Neue Version aktivieren

    INSERT INTO public.legal_document_current (

        document_type,
        version_id,
        activated_at,
        activated_by

    )
    VALUES (

        p_document_type,
        v_document_id,
        now(),
        v_user_id

    )
    ON CONFLICT (document_type)
    DO UPDATE SET

        version_id = EXCLUDED.version_id,
        activated_at = EXCLUDED.activated_at,
        activated_by = EXCLUDED.activated_by;


    -- Ergebnis zurückgeben

    RETURN jsonb_build_object(

        'success', true,

        'document_type', p_document_type,

        'document_id', v_document_id,

        'version', v_legal_version,

        'cms_version', v_cms_version,

        'published_at', v_published_at,

        'is_test', true,

        'version_url',
            '/rechtliches/'
            || p_document_type
            || '/'
            || v_legal_version,

        'booking_enabled', false

    );

END;
$$;


-- ==========================================
-- 5. FUNKTIONSBERECHTIGUNGEN
-- ==========================================

REVOKE ALL
ON FUNCTION public.publish_legal_document(
    text, boolean
)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE
ON FUNCTION public.publish_legal_document(
    text, boolean
)
TO authenticated;


-- ==========================================
-- 6. SCHEMA AKTUALISIEREN
-- ==========================================

NOTIFY pgrst, 'reload schema';

COMMIT;

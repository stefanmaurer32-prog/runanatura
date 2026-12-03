BEGIN;


-- ============================================
-- RUNA NATURA
-- GESCHÜTZTE RECHTLICHE ENTWURFSVERWALTUNG
-- ============================================


-- ============================================
-- 1. SICHERHEIT DER MIGRATION
-- ============================================

DO $$
BEGIN

    IF (
        SELECT booking_mode
        FROM public.booking_security_settings
        WHERE id = 1
    ) IS DISTINCT FROM 'disabled' THEN

        RAISE EXCEPTION
            'Buchungen müssen deaktiviert sein';

    END IF;

    IF (
        SELECT count(*)
        FROM public.cms_pages
        WHERE slug IN ('agb', 'datenschutz')
    ) <> 2 THEN

        RAISE EXCEPTION
            'Rechtliche CMS-Seiten fehlen';

    END IF;

END;
$$;


-- ============================================
-- 2. INTERNER ENTWURFSSTAND
-- ============================================

CREATE OR REPLACE FUNCTION
public.get_legal_draft_internal(
    p_document_type text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$

DECLARE

    v_page public.cms_pages%ROWTYPE;
    v_sections jsonb;
    v_document jsonb;

BEGIN

    IF p_document_type IS NULL
       OR p_document_type NOT IN (
           'agb',
           'datenschutz'
       ) THEN

        RAISE EXCEPTION
            'Ungültiger Dokumenttyp';

    END IF;


    SELECT *
    INTO v_page
    FROM public.cms_pages
    WHERE slug = p_document_type
      AND status <> 'archived';

    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Rechtliches Dokument nicht gefunden';

    END IF;


    SELECT COALESCE(

        jsonb_agg(

            jsonb_build_object(

                'id', s.id,

                'section_key',
                    s.section_key,

                'section_type',
                    s.section_type,

                'title', s.title,

                'subtitle', s.subtitle,

                'content', s.content,

                'image_url', s.image_url,

                'button_text', s.button_text,

                'button_url', s.button_url,

                'settings', s.settings,

                'sort_order', s.sort_order,

                'visible', s.visible,

                'updated_at', s.updated_at

            )

            ORDER BY
                s.sort_order NULLS LAST,
                s.id

        ),

        '[]'::jsonb

    )

    INTO v_sections

    FROM public.cms_sections s

    WHERE s.page_id = v_page.id;


    v_document := jsonb_build_object(

        'page_id', v_page.id,

        'document_type', v_page.slug,

        'title', v_page.title,

        'status', v_page.status,

        'updated_at', v_page.updated_at,

        'published_at', v_page.published_at,

        'seo_title', v_page.seo_title,

        'seo_description',
            v_page.seo_description,

        'sections', v_sections

    );


    RETURN v_document || jsonb_build_object(

        'success', true,

        'revision_token',

            encode(
                sha256(
                    convert_to(
                        v_document::text,
                        'UTF8'
                    )
                ),
                'hex'
            )

    );

END;

$function$;


REVOKE ALL ON FUNCTION
public.get_legal_draft_internal(text)
FROM PUBLIC, anon, authenticated, service_role;


-- ============================================
-- 3. GESCHÜTZTEN ENTWURF LADEN
-- ============================================

CREATE OR REPLACE FUNCTION
public.get_legal_document_draft(
    p_document_type text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$

BEGIN

    IF auth.uid() IS NULL

       OR public.is_admin()
          IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'Keine Berechtigung';

    END IF;


    RETURN public.get_legal_draft_internal(
        p_document_type
    );

END;

$function$;


REVOKE ALL ON FUNCTION
public.get_legal_document_draft(text)
FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE ON FUNCTION
public.get_legal_document_draft(text)
TO authenticated;


-- ============================================
-- 4. ENTWURF SICHER SPEICHERN
-- ============================================

CREATE OR REPLACE FUNCTION
public.save_legal_document_draft(

    p_document_type text,

    p_revision_token text,

    p_title text,

    p_sections jsonb

)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$

DECLARE

    v_page_id uuid;

    v_current jsonb;

    v_section jsonb;

    v_section_id uuid;

    v_section_ids uuid[] := ARRAY[]::uuid[];

    v_position integer := 0;

    v_mode text;

    v_field text;

BEGIN


    -- ========================================
    -- ADMINISTRATORPRÜFUNG
    -- ========================================

    IF auth.uid() IS NULL

       OR public.is_admin()
          IS DISTINCT FROM true THEN

        RAISE EXCEPTION
            'Keine Berechtigung';

    END IF;


    -- ========================================
    -- DOKUMENTTYP
    -- ========================================

    IF p_document_type IS NULL

       OR p_document_type NOT IN (
           'agb',
           'datenschutz'
       ) THEN

        RAISE EXCEPTION
            'Ungültiger Dokumenttyp';

    END IF;


    -- ========================================
    -- TITEL VALIDIEREN
    -- ========================================

    IF p_title IS NULL

       OR char_length(btrim(p_title))
          NOT BETWEEN 1 AND 280 THEN

        RAISE EXCEPTION
            'Ungültiger Dokumenttitel';

    END IF;


    -- ========================================
    -- REVISIONSTOKEN VALIDIEREN
    -- ========================================

    IF p_revision_token IS NULL

       OR p_revision_token
          !~ '^[a-f0-9]{64}$' THEN

        RAISE EXCEPTION
            'Ungültiger Bearbeitungsstand';

    END IF;


    -- ========================================
    -- ABSCHNITTE VALIDIEREN
    -- ========================================

    IF jsonb_typeof(p_sections)
       IS DISTINCT FROM 'array' THEN

        RAISE EXCEPTION
            'Ungültige Dokumentabschnitte';

    END IF;


    IF jsonb_array_length(p_sections)
       NOT BETWEEN 1 AND 100 THEN

        RAISE EXCEPTION
            'Ein Dokument benötigt 1 bis 100 Abschnitte';

    END IF;


    IF octet_length(p_sections::text)
       > 1000000 THEN

        RAISE EXCEPTION
            'Dokument ist zu gross';

    END IF;


    -- ========================================
    -- BUCHUNGSSICHERHEIT
    -- ========================================

    SELECT booking_mode
    INTO v_mode

    FROM public.booking_security_settings

    WHERE id = 1

    FOR SHARE;


    IF v_mode IS DISTINCT FROM 'disabled' THEN

        RAISE EXCEPTION
            'Entwurfsbearbeitung momentan nicht verfügbar';

    END IF;


    -- ========================================
    -- DOKUMENT SPERREN
    -- ========================================

    SELECT id
    INTO v_page_id

    FROM public.cms_pages

    WHERE slug = p_document_type

      AND status <> 'archived'

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Rechtliches Dokument nicht gefunden';

    END IF;


    -- Während des Speicherns konkurrierende
    -- Änderungen an CMS-Abschnitten verhindern.
    --
    -- Diese Tabellensperre ist bewusst streng
    -- und gilt nur für die kurze Transaktion.

    LOCK TABLE public.cms_sections
    IN SHARE ROW EXCLUSIVE MODE;


    -- ========================================
    -- KONFLIKTERKENNUNG
    -- ========================================

    v_current :=
        public.get_legal_draft_internal(
            p_document_type
        );


    IF v_current ->> 'revision_token'

       IS DISTINCT FROM p_revision_token THEN

        RAISE EXCEPTION
            'ENTWURF_KONFLIKT';

    END IF;


    -- ========================================
    -- ALLE ABSCHNITTE VALIDIEREN
    -- UND SPEICHERN
    -- ========================================

    FOR v_section IN

        SELECT value

        FROM jsonb_array_elements(
            p_sections
        )

    LOOP

        IF jsonb_typeof(v_section)
           IS DISTINCT FROM 'object' THEN

            RAISE EXCEPTION
                'Ungültiger Abschnitt';

        END IF;


        -- Textfelder kontrollieren

        FOREACH v_field IN ARRAY ARRAY[
            'title',
            'subtitle',
            'content'
        ]
        LOOP

            IF jsonb_typeof(
                v_section -> v_field
            ) IS DISTINCT FROM 'string' THEN

                RAISE EXCEPTION
                    'Ungültiges Textfeld: %',
                    v_field;

            END IF;

        END LOOP;


        IF char_length(
            v_section ->> 'title'
        ) > 280 THEN

            RAISE EXCEPTION
                'Abschnittstitel zu lang';

        END IF;


        IF char_length(
            v_section ->> 'subtitle'
        ) > 500 THEN

            RAISE EXCEPTION
                'Untertitel zu lang';

        END IF;


        IF char_length(
            v_section ->> 'content'
        ) > 50000 THEN

            RAISE EXCEPTION
                'Abschnittstext zu lang';

        END IF;


        IF jsonb_typeof(
            v_section -> 'visible'
        ) IS DISTINCT FROM 'boolean' THEN

            RAISE EXCEPTION
                'Ungültige Sichtbarkeit';

        END IF;


        -- ====================================
        -- ABSCHNITTS-ID
        -- ====================================

        v_section_id := NULL;


        IF v_section ? 'id'

           AND jsonb_typeof(
               v_section -> 'id'
           ) IS DISTINCT FROM 'null' THEN

            IF jsonb_typeof(
                v_section -> 'id'
            ) IS DISTINCT FROM 'string'

               OR (v_section ->> 'id') !~
               '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            THEN

                RAISE EXCEPTION
                    'Ungültige Abschnitts-ID';

            END IF;


            v_section_id :=
                (v_section ->> 'id')::uuid;

        END IF;


        v_position := v_position + 1;


        -- ====================================
        -- BESTEHENDEN ABSCHNITT AKTUALISIEREN
        -- ====================================

        IF v_section_id IS NOT NULL THEN

            IF v_section_id = ANY(v_section_ids)
            THEN

                RAISE EXCEPTION
                    'Abschnitt mehrfach vorhanden';

            END IF;


            UPDATE public.cms_sections

            SET

                title =
                    v_section ->> 'title',

                subtitle =
                    v_section ->> 'subtitle',

                content =
                    v_section ->> 'content',

                visible =
                    (v_section ->> 'visible')::boolean,

                sort_order = v_position

            WHERE id = v_section_id

              AND page_id = v_page_id;


            IF NOT FOUND THEN

                RAISE EXCEPTION
                    'Abschnitt gehört nicht zum Dokument';

            END IF;


        -- ====================================
        -- NEUEN ABSCHNITT ERSTELLEN
        -- ====================================

        ELSE

            v_section_id := gen_random_uuid();


            INSERT INTO public.cms_sections (

                id,

                page_id,

                section_key,

                section_type,

                title,

                subtitle,

                content,

                visible,

                sort_order,

                settings

            )

            VALUES (

                v_section_id,

                v_page_id,

                'section-' || v_section_id::text,

                'text',

                v_section ->> 'title',

                v_section ->> 'subtitle',

                v_section ->> 'content',

                (v_section ->> 'visible')::boolean,

                v_position,

                '{}'::jsonb

            );

        END IF;


        v_section_ids := array_append(

            v_section_ids,

            v_section_id

        );

    END LOOP;


    -- ========================================
    -- ENTFERNTE ABSCHNITTE LÖSCHEN
    -- ========================================

    DELETE FROM public.cms_sections

    WHERE page_id = v_page_id

      AND NOT (
          id = ANY(v_section_ids)
      );


    -- ========================================
    -- DOKUMENTTITEL SPEICHERN
    -- ========================================

    UPDATE public.cms_pages

    SET

        title = btrim(p_title),

        updated_at = now()

    WHERE id = v_page_id;


    -- ========================================
    -- NEUEN ENTWURFSSTAND ZURÜCKGEBEN
    -- ========================================

    RETURN public.get_legal_draft_internal(
        p_document_type
    );

END;

$function$;


-- ============================================
-- 5. FUNKTIONSBERECHTIGUNGEN
-- ============================================

REVOKE ALL ON FUNCTION
public.save_legal_document_draft(
    text,
    text,
    text,
    jsonb
)
FROM PUBLIC, anon, authenticated, service_role;


GRANT EXECUTE ON FUNCTION
public.save_legal_document_draft(
    text,
    text,
    text,
    jsonb
)
TO authenticated;


-- ============================================
-- 6. POSTGREST AKTUALISIEREN
-- ============================================

NOTIFY pgrst, 'reload schema';


COMMIT;


-- ============================================
-- 7. ABSCHLUSSKONTROLLE
-- ============================================

SELECT

    'Rechtliche Entwurfsverwaltung eingerichtet'
        AS status,

    (
        SELECT booking_mode
        FROM public.booking_security_settings
        WHERE id = 1
    ) AS booking_mode,

    public.get_current_legal_documents()
        ->> 'documents_complete'
        AS documents_complete,

    public.get_current_legal_documents()
        ->> 'production_ready'
        AS production_ready;

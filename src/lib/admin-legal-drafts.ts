import 'server-only';

import { createClient } from './supabase/server';

import {
  isLegalDocumentType,
  type LegalDocumentType
} from './legal-documents';


// ============================================
// RUNA NATURA
// GESCHÜTZTE ENTWURFSVERWALTUNG
// ============================================


// ============================================
// DATENTYPEN
// ============================================

export type LegalDraftSection = {

  id: string;

  section_key: string;

  section_type: string | null;

  title: string;

  subtitle: string;

  content: string;

  image_url: string | null;

  button_text: string | null;

  button_url: string | null;

  settings: unknown;

  sort_order: number | null;

  visible: boolean;

  updated_at: string | null;

};


export type LegalDocumentDraft = {

  page_id: string;

  document_type: LegalDocumentType;

  title: string;

  status: string;

  updated_at: string | null;

  published_at: string | null;

  seo_title: string | null;

  seo_description: string | null;

  revision_token: string;

  sections: LegalDraftSection[];

};


export type LegalDraftInputSection = {

  id: string | null;

  title: string;

  subtitle: string;

  content: string;

  visible: boolean;

};


export type LegalDraftSaveInput = {

  document_type: LegalDocumentType;

  revision_token: string;

  title: string;

  sections: LegalDraftInputSection[];

};


export type LegalDraftErrorCode =

  | 'UNAUTHORISED'

  | 'INVALID_DOCUMENT'

  | 'INVALID_INPUT'

  | 'CONFLICT'

  | 'LOAD_FAILED'

  | 'SAVE_FAILED';


export type LegalDraftResult =

  | {
      success: true;
      draft: LegalDocumentDraft;
    }

  | {
      success: false;
      code: LegalDraftErrorCode;
      error: string;
    };


// ============================================
// VALIDIERUNG
// ============================================

function isRecord(
  value: unknown
): value is Record<string, unknown> {

  return (

    typeof value === 'object'

    && value !== null

    && !Array.isArray(value)

  );

}


function isUuid(
  value: unknown
): value is string {

  return (

    typeof value === 'string'

    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value)

  );

}


function isRevisionToken(
  value: unknown
): value is string {

  return (

    typeof value === 'string'

    && /^[a-f0-9]{64}$/.test(value)

  );

}


function isNullableString(
  value: unknown
): value is string | null {

  return (

    value === null

    || typeof value === 'string'

  );

}


function isNullableDate(
  value: unknown
): value is string | null {

  return (

    value === null

    || (

      typeof value === 'string'

      && Number.isFinite(
        Date.parse(value)
      )

    )

  );

}


function textOrEmpty(
  value: string | null
): string {

  return value ?? '';

}


// ============================================
// FEHLERRESULTAT
// ============================================

function failure(

  code: LegalDraftErrorCode,

  error: string

): LegalDraftResult {

  return {

    success: false,

    code,

    error

  };

}


// ============================================
// ABSCHNITT AUS DATENBANK VALIDIEREN
// ============================================

function parseSection(
  value: unknown
): LegalDraftSection | null {

  if (!isRecord(value)) {

    return null;

  }


  if (

    !isUuid(value.id)

    || typeof value.section_key !== 'string'

    || !isNullableString(value.section_type)

    || !isNullableString(value.title)

    || !isNullableString(value.subtitle)

    || !isNullableString(value.content)

    || !isNullableString(value.image_url)

    || !isNullableString(value.button_text)

    || !isNullableString(value.button_url)

    || !isNullableDate(value.updated_at)

    || typeof value.visible !== 'boolean'

    || !(

      value.sort_order === null

      || (

        typeof value.sort_order === 'number'

        && Number.isInteger(value.sort_order)

      )

    )

  ) {

    return null;

  }


  return {

    id: value.id,

    section_key: value.section_key,

    section_type: value.section_type,

    title: textOrEmpty(value.title),

    subtitle: textOrEmpty(value.subtitle),

    content: textOrEmpty(value.content),

    image_url: value.image_url,

    button_text: value.button_text,

    button_url: value.button_url,

    settings: value.settings ?? {},

    sort_order: value.sort_order,

    visible: value.visible,

    updated_at: value.updated_at

  };

}


// ============================================
// ENTWURF AUS DATENBANK VALIDIEREN
// ============================================

function parseDraft(

  value: unknown,

  documentType: LegalDocumentType

): LegalDocumentDraft | null {

  if (!isRecord(value)) {

    return null;

  }


  if (

    value.success !== true

    || !isUuid(value.page_id)

    || value.document_type !== documentType

    || typeof value.title !== 'string'

    || !value.title.trim()

    || typeof value.status !== 'string'

    || !['draft', 'published']
      .includes(value.status)

    || !isNullableDate(value.updated_at)

    || !isNullableDate(value.published_at)

    || !isNullableString(value.seo_title)

    || !isNullableString(value.seo_description)

    || !isRevisionToken(value.revision_token)

    || !Array.isArray(value.sections)

  ) {

    return null;

  }


  const sections: LegalDraftSection[] = [];

  const ids = new Set<string>();


  for (const item of value.sections) {

    const section = parseSection(item);


    if (!section || ids.has(section.id)) {

      return null;

    }


    ids.add(section.id);

    sections.push(section);

  }


  return {

    page_id: value.page_id,

    document_type: documentType,

    title: value.title,

    status: value.status,

    updated_at: value.updated_at,

    published_at: value.published_at,

    seo_title: value.seo_title,

    seo_description: value.seo_description,

    revision_token: value.revision_token,

    sections

  };

}


// ============================================
// ADMINISTRATORPRÜFUNG
// ============================================

async function getAuthorisedClient() {

  const supabase = await createClient();


  const {

    data: { user },

    error: userError

  } = await supabase.auth.getUser();


  if (userError || !user) {

    return null;

  }


  const {

    data: isAdmin,

    error: roleError

  } = await supabase.rpc('is_admin');


  if (roleError || isAdmin !== true) {

    return null;

  }


  return supabase;

}


// ============================================
// ENTWURF LADEN
// ============================================

export async function getLegalDocumentDraft(

  documentType: unknown

): Promise<LegalDraftResult> {

  if (

    typeof documentType !== 'string'

    || !isLegalDocumentType(documentType)

  ) {

    return failure(

      'INVALID_DOCUMENT',

      'Ungültiger Dokumenttyp.'

    );

  }


  try {

    const supabase =
      await getAuthorisedClient();


    if (!supabase) {

      return failure(

        'UNAUTHORISED',

        'Du hast keine Berechtigung für diesen Bereich.'

      );

    }


    const {

      data,

      error

    } = await supabase.rpc(

      'get_legal_document_draft',

      {

        p_document_type: documentType

      }

    );


    if (error) {

      console.error(

        '[LegalDraft] Laden fehlgeschlagen',

        error.code

      );


      return failure(

        'LOAD_FAILED',

        'Der Dokumententwurf konnte nicht geladen werden.'

      );

    }


    const draft = parseDraft(

      data,

      documentType

    );


    if (!draft) {

      return failure(

        'LOAD_FAILED',

        'Der Dokumententwurf enthält ungültige Daten.'

      );

    }


    return {

      success: true,

      draft

    };


  } catch {

    return failure(

      'LOAD_FAILED',

      'Der Dokumententwurf ist momentan nicht verfügbar.'

    );

  }

}


// ============================================
// EINGABEDATEN VALIDIEREN
// ============================================

function validateSaveInput(

  value: unknown

): LegalDraftSaveInput | null {

  if (!isRecord(value)) {

    return null;

  }


  if (

    typeof value.document_type !== 'string'

    || !isLegalDocumentType(
      value.document_type
    )

    || !isRevisionToken(
      value.revision_token
    )

    || typeof value.title !== 'string'

    || !value.title.trim()

    || value.title.trim().length > 280

    || !Array.isArray(value.sections)

    || value.sections.length < 1

    || value.sections.length > 100

  ) {

    return null;

  }


  const sections: LegalDraftInputSection[] = [];

  const ids = new Set<string>();


  for (const item of value.sections) {

    if (!isRecord(item)) {

      return null;

    }


    if (

      !(

        item.id === null

        || isUuid(item.id)

      )

      || typeof item.title !== 'string'

      || item.title.length > 280

      || typeof item.subtitle !== 'string'

      || item.subtitle.length > 500

      || typeof item.content !== 'string'

      || item.content.length > 50000

      || typeof item.visible !== 'boolean'

    ) {

      return null;

    }


    if (item.id !== null) {

      const id = item.id.toLowerCase();


      if (ids.has(id)) {

        return null;

      }


      ids.add(id);

    }


    sections.push({

      id: item.id,

      title: item.title,

      subtitle: item.subtitle,

      content: item.content,

      visible: item.visible

    });

  }


  const size = new TextEncoder().encode(

    JSON.stringify(sections)

  ).length;


  if (size > 1000000) {

    return null;

  }


  return {

    document_type: value.document_type,

    revision_token: value.revision_token,

    title: value.title.trim(),

    sections

  };

}


// ============================================
// ENTWURF SPEICHERN
// ============================================

export async function saveLegalDocumentDraft(

  input: unknown

): Promise<LegalDraftResult> {

  try {

    const supabase =
      await getAuthorisedClient();


    if (!supabase) {

      return failure(

        'UNAUTHORISED',

        'Du hast keine Berechtigung für diesen Bereich.'

      );

    }


    const validated =
      validateSaveInput(input);


    if (!validated) {

      return failure(

        'INVALID_INPUT',

        'Bitte überprüfe den Dokumenttitel und die Abschnitte.'

      );

    }


    const {

      data,

      error

    } = await supabase.rpc(

      'save_legal_document_draft',

      {

        p_document_type:
          validated.document_type,

        p_revision_token:
          validated.revision_token,

        p_title:
          validated.title,

        p_sections:
          validated.sections

      }

    );


    if (error) {

      if (

        error.message === 'ENTWURF_KONFLIKT'

      ) {

        return failure(

          'CONFLICT',

          'Das Dokument wurde zwischenzeitlich verändert. Sichere deine Eingaben und lade den aktuellen Entwurf neu.'

        );

      }


      if (

        error.message === 'Keine Berechtigung'

      ) {

        return failure(

          'UNAUTHORISED',

          'Du hast keine Berechtigung für diesen Bereich.'

        );

      }


      console.error(

        '[LegalDraft] Speichern fehlgeschlagen',

        error.code

      );


      return failure(

        'SAVE_FAILED',

        'Der Entwurf konnte nicht gespeichert werden. Bitte überprüfe den aktuellen Entwurfsstand.'

      );

    }


    const draft = parseDraft(

      data,

      validated.document_type

    );


    if (!draft) {

      return failure(

        'SAVE_FAILED',

        'Der Speicherstatus konnte nicht bestätigt werden. Bitte lade den Entwurf neu.'

      );

    }


    return {

      success: true,

      draft

    };


  } catch {

    return failure(

      'SAVE_FAILED',

      'Der Speicherstatus konnte nicht bestätigt werden. Bitte überprüfe den aktuellen Entwurf.'

    );

  }

}

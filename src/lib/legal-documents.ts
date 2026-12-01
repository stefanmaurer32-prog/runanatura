
import 'server-only';

import { createClient } from '@supabase/supabase-js';


// ============================================
// RUNA NATURA
// RECHTLICHE DOKUMENTE
// ============================================

export type LegalDocumentType =
  | 'agb'
  | 'datenschutz';


// ============================================
// DOKUMENTABSCHNITTE
// ============================================

export interface LegalDocumentSection {

  title: string;

  subtitle: string;

  content: string;

  section_type: string;

}


// ============================================
// RECHTLICHES DOKUMENT
// ============================================

export interface LegalDocument {

  document_id: string;

  document_type: LegalDocumentType;

  title: string;

  version: string;

  published_at: string;

  activated_at: string;

  url: string;

  is_test: boolean;

  sections: LegalDocumentSection[];

}


// ============================================
// DOKUMENTSTATUS
// ============================================

export interface LegalDocumentsResult {

  success: boolean;

  documents_complete: boolean;

  test_mode: boolean;

  production_ready: boolean;

  agb: LegalDocument | null;

  privacy: LegalDocument | null;

}


// ============================================
// SICHERER STANDARDWERT
// ============================================

function unavailableDocuments(): LegalDocumentsResult {

  return {

    success: false,

    documents_complete: false,

    test_mode: false,

    production_ready: false,

    agb: null,

    privacy: null

  };

}


// ============================================
// HILFSFUNKTIONEN
// ============================================

function isRecord(

  value: unknown

): value is Record<string, unknown> {

  return (

    value !== null &&

    typeof value === 'object' &&

    !Array.isArray(value)

  );

}


function isUuid(value: unknown): value is string {

  return (

    typeof value === 'string' &&

    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value)

  );

}


function isValidDate(value: unknown): value is string {

  return (

    typeof value === 'string' &&

    Number.isFinite(Date.parse(value))

  );

}


function cleanText(value: unknown): string {

  return typeof value === 'string'

    ? value

    : '';

}


// ============================================
// DOKUMENTABSCHNITTE VALIDIEREN
// ============================================

function parseSections(

  value: unknown

): LegalDocumentSection[] | null {

  if (!Array.isArray(value)) {

    return null;

  }

  const sections: LegalDocumentSection[] = [];

  for (const section of value) {

    if (!isRecord(section)) {

      return null;

    }

    if (

      section.content !== null &&

      section.content !== undefined &&

      typeof section.content !== 'string'

    ) {

      return null;

    }

    sections.push({

      title: cleanText(section.title),

      subtitle: cleanText(section.subtitle),

      content: cleanText(section.content),

      section_type:
        cleanText(section.section_type) || 'text'

    });

  }

  const hasContent = sections.some(

    section => section.content.trim().length > 0

  );

  if (!hasContent) {

    return null;

  }

  return sections;

}


// ============================================
// EINZELNES DOKUMENT VALIDIEREN
// ============================================

function parseDocument(

  value: unknown,

  expectedType: LegalDocumentType

): LegalDocument | null {

  if (!isRecord(value)) {

    return null;

  }


  // Dokument-ID prüfen

  if (!isUuid(value.document_id)) {

    return null;

  }


  // Dokumenttyp prüfen

  if (value.document_type !== expectedType) {

    return null;

  }


  // Titel prüfen

  if (

    typeof value.title !== 'string' ||

    value.title.trim().length === 0 ||

    value.title.length > 300

  ) {

    return null;

  }


  // Version prüfen

  if (

    typeof value.version !== 'string' ||

    value.version.trim().length === 0 ||

    value.version.length > 100 ||

    value.version !== value.version.trim()

  ) {

    return null;

  }


  // Veröffentlichungsdatum prüfen

  if (!isValidDate(value.published_at)) {

    return null;

  }


  // Aktivierungsdatum prüfen

  if (!isValidDate(value.activated_at)) {

    return null;

  }


  // Zukünftige Dokumente nicht zulassen

  const now = Date.now();

  if (

    Date.parse(value.published_at) > now ||

    Date.parse(value.activated_at) > now

  ) {

    return null;

  }


  // Testdokumente eindeutig erkennen

  if (typeof value.is_test !== 'boolean') {

    return null;

  }

  const isTestVersion =
    value.version.startsWith('TEST-');

  if (value.is_test !== isTestVersion) {

    return null;

  }


  // Dokumentinhalt prüfen

  const sections = parseSections(value.sections);

  if (!sections) {

    return null;

  }


  // Sichere interne URL verwenden

  const url = expectedType === 'agb'

    ? '/agb'

    : '/datenschutz';


  return {

    document_id: value.document_id,

    document_type: expectedType,

    title: value.title,

    version: value.version,

    published_at: value.published_at,

    activated_at: value.activated_at,

    url,

    is_test: value.is_test,

    sections

  };

}


// ============================================
// ÖFFENTLICHEN SUPABASE CLIENT ERSTELLEN
// ============================================

function createLegalDocumentsClient() {

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {

    throw new Error(
      'Supabase configuration missing'
    );

  }

  return createClient(url, key, {

    auth: {

      autoRefreshToken: false,

      persistSession: false,

      detectSessionInUrl: false

    },

    global: {

      fetch: (input, init) =>

        fetch(input, {

          ...init,

          cache: 'no-store'

        })

    }

  });

}


// ============================================
// AKTUELLE RECHTLICHE DOKUMENTE LADEN
// ============================================

export async function getCurrentLegalDocuments():

  Promise<LegalDocumentsResult> {

  try {

    const supabase =
      createLegalDocumentsClient();


    const { data, error } = await supabase.rpc(

      'get_current_legal_documents'

    );


    if (error) {

      console.error(

        '[RUNA NATURA] Legal documents RPC failed',

        { code: error.code }

      );

      return unavailableDocuments();

    }


    if (!isRecord(data)) {

      return unavailableDocuments();

    }


    if (data.success !== true) {

      return unavailableDocuments();

    }


    const agb = parseDocument(

      data.agb,

      'agb'

    );


    const privacy = parseDocument(

      data.privacy,

      'datenschutz'

    );


    const documentsComplete =

      data.documents_complete === true &&

      agb !== null &&

      privacy !== null;


    const testMode =

      data.test_mode === true ||

      agb?.is_test === true ||

      privacy?.is_test === true;


    const productionReady =

      documentsComplete &&

      data.production_ready === true &&

      data.test_mode === false &&

      !testMode;


    return {

      success: true,

      documents_complete: documentsComplete,

      test_mode: testMode,

      production_ready: productionReady,

      agb,

      privacy

    };


  } catch (error) {

    console.error(

      '[RUNA NATURA] Legal documents unavailable',

      {

        type: error instanceof Error

          ? error.name

          : 'UnknownError'

      }

    );

    return unavailableDocuments();

  }

}


// ============================================
// VERÖFFENTLICHUNGSDATUM FORMATIEREN
// ============================================

export function formatLegalDocumentDate(

  value: string

): string {

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {

    return '';

  }

  return new Intl.DateTimeFormat('de-CH', {

    day: '2-digit',

    month: '2-digit',

    year: 'numeric',

    timeZone: 'Europe/Zurich'

  }).format(date);

}


// ============================================
// BUCHUNGSFREIGABE DER DOKUMENTE PRÜFEN
// ============================================

export function legalDocumentsAllowBooking(

  documents: LegalDocumentsResult

): boolean {

  return (

    documents.success === true &&

    documents.documents_complete === true &&

    documents.production_ready === true &&

    documents.test_mode === false &&

    documents.agb !== null &&

    documents.privacy !== null &&

    documents.agb.is_test === false &&

    documents.privacy.is_test === false

  );

}


import 'server-only';

import { createClient } from '@supabase/supabase-js';


// ============================================
// RUNA NATURA
// RECHTLICHE DOKUMENTVERWALTUNG
// ============================================


// ============================================
// DOKUMENTTYPEN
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
// BASIS-DOKUMENT
// ============================================

export interface LegalDocumentBase {

  document_id: string;

  document_type: LegalDocumentType;

  title: string;

  version: string;

  published_at: string;

  url: string;

  version_url: string;

  is_test: boolean;

  sections: LegalDocumentSection[];

}


// ============================================
// AKTUELLES DOKUMENT
// ============================================

export interface LegalDocument
  extends LegalDocumentBase {

  activated_at: string;

}


// ============================================
// ARCHIVIERTES DOKUMENT
// ============================================

export interface ArchivedLegalDocument
  extends LegalDocumentBase {

  is_current: boolean;

}


// ============================================
// AKTUELLE DOKUMENTE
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
// ARCHIVABRUF
// ============================================

export interface ArchivedLegalDocumentResult {

  success: boolean;

  found: boolean;

  document: ArchivedLegalDocument | null;

}


// ============================================
// SICHERE STANDARDWERTE
// ============================================

function unavailableDocuments():
  LegalDocumentsResult {

  return {

    success: false,

    documents_complete: false,

    test_mode: false,

    production_ready: false,

    agb: null,

    privacy: null

  };

}


function unavailableArchivedDocument():
  ArchivedLegalDocumentResult {

  return {

    success: false,

    found: false,

    document: null

  };

}


function archivedDocumentNotFound():
  ArchivedLegalDocumentResult {

  return {

    success: true,

    found: false,

    document: null

  };

}


// ============================================
// ALLGEMEINE VALIDIERUNG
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


function isUuid(

  value: unknown

): value is string {

  return (

    typeof value === 'string' &&

    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      .test(value)

  );

}


function isValidDate(

  value: unknown

): value is string {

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
// DOKUMENTTYP VALIDIEREN
// ============================================

export function isLegalDocumentType(

  value: unknown

): value is LegalDocumentType {

  return (

    value === 'agb' ||

    value === 'datenschutz'

  );

}


// ============================================
// DOKUMENTVERSION VALIDIEREN
// ============================================

export function isValidLegalDocumentVersion(

  value: unknown

): value is string {

  return (

    typeof value === 'string' &&

    value.length >= 1 &&

    value.length <= 100 &&

    value === value.trim() &&

    /^[A-Za-z0-9][A-Za-z0-9._-]*$/

      .test(value)

  );

}


// ============================================
// VERSIONIERTE URL ERSTELLEN
// ============================================

export function getLegalDocumentVersionUrl(

  documentType: LegalDocumentType,

  version: string

): string {

  if (!isLegalDocumentType(documentType)) {

    throw new Error(

      'Invalid legal document type'

    );

  }

  if (!isValidLegalDocumentVersion(version)) {

    throw new Error(

      'Invalid legal document version'

    );

  }

  return (

    `/rechtliches/${documentType}/` +

    encodeURIComponent(version)

  );

}


// ============================================
// NORMALEN DOKUMENTLINK ERSTELLEN
// ============================================

export function getLegalDocumentUrl(

  documentType: LegalDocumentType

): string {

  if (!isLegalDocumentType(documentType)) {

    throw new Error(

      'Invalid legal document type'

    );

  }

  return documentType === 'agb'

    ? '/agb'

    : '/datenschutz';

}


// ============================================
// DOKUMENTTITEL
// ============================================

export function getLegalDocumentTitle(

  documentType: LegalDocumentType

): string {

  return documentType === 'agb'

    ? 'Allgemeine Geschäftsbedingungen'

    : 'Datenschutzerklärung';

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

        cleanText(section.section_type) ||

        'text'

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
// GEMEINSAME DOKUMENTVALIDIERUNG
// ============================================

function parseDocumentBase(

  value: unknown,

  expectedType: LegalDocumentType

): LegalDocumentBase | null {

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

    !isValidLegalDocumentVersion(

      value.version

    )

  ) {

    return null;

  }


  // Veröffentlichungsdatum prüfen

  if (!isValidDate(value.published_at)) {

    return null;

  }


  // Zukünftige Veröffentlichungen ablehnen

  if (

    Date.parse(value.published_at) >

    Date.now()

  ) {

    return null;

  }


  // Testdokument eindeutig erkennen

  if (typeof value.is_test !== 'boolean') {

    return null;

  }


  const isTestVersion =

    value.version.startsWith('TEST-');


  if (value.is_test !== isTestVersion) {

    return null;

  }


  // Dokumentinhalt prüfen

  const sections = parseSections(

    value.sections

  );


  if (!sections) {

    return null;

  }


  // Dokumentinformationen zurückgeben

  return {

    document_id: value.document_id,

    document_type: expectedType,

    title: value.title,

    version: value.version,

    published_at: value.published_at,

    url: getLegalDocumentUrl(

      expectedType

    ),

    version_url: getLegalDocumentVersionUrl(

      expectedType,

      value.version

    ),

    is_test: value.is_test,

    sections

  };

}


// ============================================
// AKTUELLES DOKUMENT VALIDIEREN
// ============================================

function parseDocument(

  value: unknown,

  expectedType: LegalDocumentType

): LegalDocument | null {

  if (!isRecord(value)) {

    return null;

  }


  const document = parseDocumentBase(

    value,

    expectedType

  );


  if (!document) {

    return null;

  }


  // Aktivierungsdatum prüfen

  if (!isValidDate(value.activated_at)) {

    return null;

  }


  if (

    Date.parse(value.activated_at) >

    Date.now()

  ) {

    return null;

  }


  return {

    ...document,

    activated_at: value.activated_at

  };

}


// ============================================
// ARCHIVIERTES DOKUMENT VALIDIEREN
// ============================================

function parseArchivedDocument(

  value: unknown,

  expectedType: LegalDocumentType,

  expectedVersion: string

): ArchivedLegalDocument | null {

  if (!isRecord(value)) {

    return null;

  }


  const document = parseDocumentBase(

    value,

    expectedType

  );


  if (!document) {

    return null;

  }


  // Exakt angeforderte Version prüfen

  if (document.version !== expectedVersion) {

    return null;

  }


  // Aktuellen Dokumentstatus prüfen

  if (typeof value.is_current !== 'boolean') {

    return null;

  }


  return {

    ...document,

    is_current: value.is_current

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

        {

          code: error.code

        }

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
// EINZELNE ARCHIVIERTE VERSION LADEN
// ============================================

export async function getLegalDocumentVersion(

  documentType: LegalDocumentType,

  version: string

): Promise<ArchivedLegalDocumentResult> {


  // ==========================================
  // 01: EINGABEN VALIDIEREN
  // ==========================================

  if (!isLegalDocumentType(documentType)) {

    return archivedDocumentNotFound();

  }


  if (!isValidLegalDocumentVersion(version)) {

    return archivedDocumentNotFound();

  }


  try {

    // ========================================
    // 02: SUPABASE VERBINDUNG
    // ========================================

    const supabase =

      createLegalDocumentsClient();


    // ========================================
    // 03: ARCHIVIERTE VERSION ABRUFEN
    // ========================================

    const { data, error } = await supabase.rpc(

      'get_legal_document_version',

      {

        p_document_type: documentType,

        p_version: version

      }

    );


    // ========================================
    // 04: DATENBANKFEHLER
    // ========================================

    if (error) {

      console.error(

        '[RUNA NATURA] Archived document RPC failed',

        {

          code: error.code

        }

      );

      return unavailableArchivedDocument();

    }


    // ========================================
    // 05: API-ANTWORT PRÜFEN
    // ========================================

    if (!isRecord(data)) {

      return unavailableArchivedDocument();

    }


    if (data.success !== true) {

      return unavailableArchivedDocument();

    }


    // ========================================
    // 06: DOKUMENT NICHT GEFUNDEN
    // ========================================

    if (data.found === false) {

      return archivedDocumentNotFound();

    }


    if (data.found !== true) {

      return unavailableArchivedDocument();

    }


    // ========================================
    // 07: DOKUMENT VALIDIEREN
    // ========================================

    const document = parseArchivedDocument(

      data.document,

      documentType,

      version

    );


    if (!document) {

      console.error(

        '[RUNA NATURA] Invalid archived legal document'

      );

      return unavailableArchivedDocument();

    }


    // ========================================
    // 08: DOKUMENT ZURÜCKGEBEN
    // ========================================

    return {

      success: true,

      found: true,

      document

    };


  } catch (error) {

    console.error(

      '[RUNA NATURA] Archived document unavailable',

      {

        type: error instanceof Error

          ? error.name

          : 'UnknownError'

      }

    );


    return unavailableArchivedDocument();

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
// DOKUMENTSTATUS FORMATIEREN
// ============================================

export function formatLegalDocumentStatus(

  document: ArchivedLegalDocument

): string {

  if (document.is_test) {

    return document.is_current

      ? 'Aktuelle Testversion'

      : 'Archivierte Testversion';

  }


  return document.is_current

    ? 'Aktuell veröffentlichte Version'

    : 'Archivierte Version';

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

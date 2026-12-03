import 'server-only';

import { createClient } from './supabase/server';

import {
  getLegalDocumentVersionUrl,
  isValidLegalDocumentVersion,
  type LegalDocumentType
} from './legal-documents';


// ============================================
// RUNA NATURA
// GESCHÜTZTE RECHTLICHE DOKUMENTVERWALTUNG
// ============================================


// ============================================
// DOKUMENTTYPEN
// ============================================

const DOCUMENT_TYPES: LegalDocumentType[] = [
  'agb',
  'datenschutz'
];

export type BookingSecurityMode =
  | 'disabled'
  | 'test'
  | 'production';


// ============================================
// ADMINISTRATOR
// ============================================

export interface LegalAdminUser {

  id: string;

  email: string | null;

}


// ============================================
// CMS-SEITE
// ============================================

export interface LegalAdminPage {

  id: string;

  slug: LegalDocumentType;

  title: string;

  status: string;

}


// ============================================
// DOKUMENTVERSION
// ============================================

export interface LegalAdminVersion {

  id: string;

  document_type: LegalDocumentType;

  version: string;

  title: string;

  published_at: string;

  published_by: string | null;

  is_current: boolean;

  is_test: boolean;

  version_url: string;

}


// ============================================
// AKTIVE DOKUMENTVERSION
// ============================================

export interface LegalAdminCurrent {

  version_id: string;

  activated_at: string;

  activated_by: string | null;

}


// ============================================
// DOKUMENTÜBERSICHT
// ============================================

export interface LegalAdminDocument {

  document_type: LegalDocumentType;

  title: string;

  public_url: string;

  page: LegalAdminPage | null;

  current: LegalAdminCurrent | null;

  active_version: LegalAdminVersion | null;

  versions: LegalAdminVersion[];

  version_count: number;

  cms_published_at: string | null;

  cms_synchronised: boolean;

  is_test: boolean;

}


// ============================================
// GESAMTERGEBNIS
// ============================================

export interface LegalAdminDashboard {

  success: boolean;

  authorised: boolean;

  user: LegalAdminUser | null;

  documents: LegalAdminDocument[];

  booking_mode: BookingSecurityMode | null;

  booking_api_enabled: boolean;

  documents_complete: boolean;

  test_mode: boolean;

  production_ready: boolean;

  error: string | null;

}


// ============================================
// HILFSFUNKTIONEN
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

    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )

  );

}


function isValidDate(
  value: unknown
): value is string {

  return (

    typeof value === 'string'

    && Number.isFinite(
      Date.parse(value)
    )

  );

}


function isBookingMode(
  value: unknown
): value is BookingSecurityMode {

  return (

    value === 'disabled'

    || value === 'test'

    || value === 'production'

  );

}


function getDocumentTitle(
  documentType: LegalDocumentType
): string {

  return documentType === 'agb'

    ? 'Allgemeine Geschäftsbedingungen'

    : 'Datenschutzerklärung';

}


function getPublicUrl(
  documentType: LegalDocumentType
): string {

  return documentType === 'agb'

    ? '/agb'

    : '/datenschutz';

}


// ============================================
// FEHLERERGEBNIS
// ============================================

function unavailableDashboard(

  message: string,

  authorised = false,

  user: LegalAdminUser | null = null

): LegalAdminDashboard {

  return {

    success: false,

    authorised,

    user,

    documents: [],

    booking_mode: null,

    booking_api_enabled:

      process.env.BOOKING_ENABLED === 'true',

    documents_complete: false,

    test_mode: false,

    production_ready: false,

    error: message

  };

}


// ============================================
// CMS-SEITE VALIDIEREN
// ============================================

function parsePage(

  value: unknown,

  documentType: LegalDocumentType

): LegalAdminPage | null {

  if (!isRecord(value)) {

    return null;

  }

  if (

    !isUuid(value.id)

    || value.slug !== documentType

    || typeof value.title !== 'string'

    || typeof value.status !== 'string'

  ) {

    return null;

  }

  return {

    id: value.id,

    slug: documentType,

    title: value.title,

    status: value.status

  };

}


// ============================================
// AKTIVE VERSION VALIDIEREN
// ============================================

function parseCurrent(

  value: unknown,

  documentType: LegalDocumentType

): LegalAdminCurrent | null {

  if (!isRecord(value)) {

    return null;

  }

  if (

    value.document_type !== documentType

    || !isUuid(value.version_id)

    || !isValidDate(value.activated_at)

  ) {

    return null;

  }

  return {

    version_id: value.version_id,

    activated_at: value.activated_at,

    activated_by:

      isUuid(value.activated_by)

        ? value.activated_by

        : null

  };

}


// ============================================
// ARCHIVVERSION VALIDIEREN
// ============================================

function parseVersion(

  value: unknown,

  documentType: LegalDocumentType,

  currentId: string | null

): LegalAdminVersion | null {

  if (!isRecord(value)) {

    return null;

  }

  if (

    !isUuid(value.id)

    || value.document_type !== documentType

    || typeof value.version !== 'string'

    || !isValidLegalDocumentVersion(
      value.version
    )

    || typeof value.title !== 'string'

    || !value.title.trim()

    || !isValidDate(value.published_at)

  ) {

    return null;

  }

  return {

    id: value.id,

    document_type: documentType,

    version: value.version,

    title: value.title,

    published_at: value.published_at,

    published_by:

      isUuid(value.published_by)

        ? value.published_by

        : null,

    is_current:

      value.id === currentId,

    is_test:

      value.version.startsWith('TEST-'),

    version_url:

      getLegalDocumentVersionUrl(

        documentType,

        value.version

      )

  };

}


// ============================================
// JSON-INHALTE VERGLEICHEN
// ============================================

function normaliseJson(
  value: unknown
): unknown {

  if (Array.isArray(value)) {

    return value.map(normaliseJson);

  }

  if (isRecord(value)) {

    return Object.fromEntries(

      Object.keys(value)

        .sort()

        .map(key => [

          key,

          normaliseJson(value[key])

        ])

    );

  }

  return value;

}


function jsonEqual(

  first: unknown,

  second: unknown

): boolean {

  return (

    JSON.stringify(
      normaliseJson(first)
    )

    ===

    JSON.stringify(
      normaliseJson(second)
    )

  );

}


// ============================================
// ADMINISTRATORBERECHTIGUNG
// ============================================

export async function getLegalAdminUser():
  Promise<LegalAdminUser | null> {

  try {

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

      error: adminError

    } = await supabase.rpc('is_admin');


    if (

      adminError

      || isAdmin !== true

    ) {

      return null;

    }


    return {

      id: user.id,

      email: user.email ?? null

    };

  } catch {

    return null;

  }

}


// ============================================
// GESCHÜTZTE DOKUMENTÜBERSICHT LADEN
// ============================================

export async function getLegalAdminDashboard():
  Promise<LegalAdminDashboard> {

  let adminUser: LegalAdminUser | null = null;

  try {

    // ========================================
    // 1. BENUTZER ÜBERPRÜFEN
    // ========================================

    const supabase = await createClient();

    const {

      data: { user },

      error: userError

    } = await supabase.auth.getUser();


    if (userError || !user) {

      return unavailableDashboard(

        'Bitte melde dich zuerst an.'

      );

    }


    // ========================================
    // 2. ADMINISTRATORRECHTE ÜBERPRÜFEN
    // ========================================

    const {

      data: isAdmin,

      error: adminError

    } = await supabase.rpc('is_admin');


    if (adminError || isAdmin !== true) {

      return unavailableDashboard(

        'Du hast keine Berechtigung für diesen Bereich.'

      );

    }


    adminUser = {

      id: user.id,

      email: user.email ?? null

    };


    // ========================================
    // 3. GESCHÜTZTE DATEN LADEN
    // ========================================

    const [

      pagesResult,

      currentResult,

      versionsResult,

      publishedResult,

      securityResult,

      legalResult

    ] = await Promise.all([

      supabase

        .from('cms_pages')

        .select('id, slug, title, status')

        .in('slug', DOCUMENT_TYPES),


      supabase

        .from('legal_document_current')

        .select(

          'document_type, version_id, activated_at, activated_by'

        )

        .in('document_type', DOCUMENT_TYPES),


      supabase

        .from('legal_document_versions')

        .select(

          'id, document_type, version, title, published_at, published_by'

        )

        .in('document_type', DOCUMENT_TYPES)

        .order('published_at', {

          ascending: false

        })

        .order('id', {

          ascending: false

        })

        .limit(100),


      supabase

        .from('cms_published_pages')

        .select(

          'page_id, slug, snapshot, published_at'

        )

        .in('slug', DOCUMENT_TYPES),


      supabase

        .from('booking_security_settings')

        .select('booking_mode')

        .eq('id', 1)

        .single(),


      supabase.rpc(

        'get_current_legal_documents'

      )

    ]);


    // ========================================
    // 4. FEHLER KONTROLLIEREN
    // ========================================

    if (

      pagesResult.error

      || currentResult.error

      || versionsResult.error

      || publishedResult.error

      || securityResult.error

      || legalResult.error

    ) {

      console.error(

        '[RUNA NATURA] Rechtliche Admin-Daten konnten nicht geladen werden.'

      );

      return unavailableDashboard(

        'Die rechtlichen Dokumente konnten nicht geladen werden.',

        true,

        adminUser

      );

    }


    const bookingMode =

      securityResult.data?.booking_mode;


    if (!isBookingMode(bookingMode)) {

      return unavailableDashboard(

        'Der Buchungssicherheitsstatus ist nicht verfügbar.',

        true,

        adminUser

      );

    }


    const legalData: unknown =

      legalResult.data;


    if (

      !isRecord(legalData)

      || legalData.success !== true

    ) {

      return unavailableDashboard(

        'Die aktuellen rechtlichen Dokumente sind nicht verfügbar.',

        true,

        adminUser

      );

    }


    // ========================================
    // 5. DOKUMENTÜBERSICHT ERSTELLEN
    // ========================================

    const documents: LegalAdminDocument[] = [];


    for (const documentType of DOCUMENT_TYPES) {

      const rawPage =

        pagesResult.data?.find(

          item => item.slug === documentType

        );


      const page = parsePage(

        rawPage,

        documentType

      );


      const rawCurrent =

        currentResult.data?.find(

          item => item.document_type === documentType

        );


      const current = parseCurrent(

        rawCurrent,

        documentType

      );


      const versions: LegalAdminVersion[] = [];


      for (

        const rawVersion

        of versionsResult.data ?? []

      ) {

        if (

          rawVersion.document_type

          !== documentType

        ) {

          continue;

        }


        const version = parseVersion(

          rawVersion,

          documentType,

          current?.version_id ?? null

        );


        if (version) {

          versions.push(version);

        }

      }


      // ======================================
      // 6. AKTIVE VERSION SEPARAT LADEN
      // ======================================

      let activeVersion: LegalAdminVersion | null = null;

      let activeContent: unknown = null;


      if (current) {

        const {

          data: activeData,

          error: activeError

        } = await supabase

          .from('legal_document_versions')

          .select(

            'id, document_type, version, title, published_at, published_by, content'

          )

          .eq('id', current.version_id)

          .eq('document_type', documentType)

          .single();


        if (activeError || !activeData) {

          return unavailableDashboard(

            'Eine aktive Dokumentversion konnte nicht geladen werden.',

            true,

            adminUser

          );

        }


        activeVersion = parseVersion(

          activeData,

          documentType,

          current.version_id

        );


        if (!activeVersion) {

          return unavailableDashboard(

            'Eine aktive Dokumentversion enthält ungültige Daten.',

            true,

            adminUser

          );

        }


        activeContent = activeData.content;


        if (

          !versions.some(

            item => item.id === activeVersion?.id

          )

        ) {

          versions.unshift(activeVersion);

        }

      }


      // ======================================
      // 7. VERSIONSANZAHL ERMITTELN
      // ======================================

      const {

        count: versionCount,

        error: countError

      } = await supabase

        .from('legal_document_versions')

        .select('id', {

          count: 'exact',

          head: true

        })

        .eq('document_type', documentType);


      if (countError || versionCount === null) {

        return unavailableDashboard(

          'Die Versionsanzahl konnte nicht ermittelt werden.',

          true,

          adminUser

        );

      }


      // ======================================
      // 8. CMS-SYNCHRONISATION KONTROLLIEREN
      // ======================================

      const published =

        publishedResult.data?.find(

          item => item.slug === documentType

        );


      const cmsPublishedAt =

        isValidDate(published?.published_at)

          ? published.published_at

          : null;


      const cmsSynchronised =

        Boolean(

          page

          && published

          && published.page_id === page.id

          && activeVersion

          && activeContent !== null

          && cmsPublishedAt

          && Date.parse(cmsPublishedAt)

             === Date.parse(activeVersion.published_at)

          && jsonEqual(

            published.snapshot,

            activeContent

          )

        );


      // ======================================
      // 9. DOKUMENT ZUSAMMENSTELLEN
      // ======================================

      documents.push({

        document_type: documentType,

        title: getDocumentTitle(documentType),

        public_url: getPublicUrl(documentType),

        page,

        current,

        active_version: activeVersion,

        versions,

        version_count: versionCount,

        cms_published_at: cmsPublishedAt,

        cms_synchronised: cmsSynchronised,

        is_test: activeVersion?.is_test ?? false

      });

    }


    // ========================================
    // 10. ÖFFENTLICHE VERSIONEN ABGLEICHEN
    // ========================================

    const documentsMatch = documents.every(

      document => {

        const key =

          document.document_type === 'agb'

            ? 'agb'

            : 'privacy';


        const publicDocument = legalData[key];


        return (

          isRecord(publicDocument)

          && document.active_version !== null

          && publicDocument.document_id

             === document.active_version.id

          && publicDocument.version

             === document.active_version.version

        );

      }

    );


    const documentsComplete =

      legalData.documents_complete === true

      && documents.length === 2

      && documentsMatch

      && documents.every(

        document =>

          document.page !== null

          && document.current !== null

          && document.active_version !== null

          && document.cms_synchronised

      );


    const testMode =

      legalData.test_mode === true

      || documents.some(

        document => document.is_test

      );


    const productionReady =

      documentsComplete

      && !testMode

      && legalData.test_mode === false

      && legalData.production_ready === true;


    // ========================================
    // 11. ERGEBNIS ZURÜCKGEBEN
    // ========================================

    return {

      success: true,

      authorised: true,

      user: adminUser,

      documents,

      booking_mode: bookingMode,

      booking_api_enabled:

        process.env.BOOKING_ENABLED === 'true',

      documents_complete: documentsComplete,

      test_mode: testMode,

      production_ready: productionReady,

      error: null

    };


  } catch {

    console.error(

      '[RUNA NATURA] Unerwarteter Fehler in der rechtlichen Dokumentverwaltung.'

    );


    return unavailableDashboard(

      'Die Dokumentverwaltung steht momentan nicht zur Verfügung.',

      adminUser !== null,

      adminUser

    );

  }

}


// ============================================
// EINZELNES DOKUMENT LADEN
// ============================================

export async function getLegalAdminDocument(

  documentType: LegalDocumentType

): Promise<LegalAdminDocument | null> {

  if (

    documentType !== 'agb'

    && documentType !== 'datenschutz'

  ) {

    return null;

  }


  const dashboard =

    await getLegalAdminDashboard();


  if (

    !dashboard.success

    || !dashboard.authorised

  ) {

    return null;

  }


  return dashboard.documents.find(

    document =>

      document.document_type === documentType

  ) ?? null;

}


const HISTORY_PAGE_SIZE = 20;

type LegalVersionHistoryResult =
  | { status: 'ok'; versions: LegalAdminVersion[]; hasNextPage: boolean }
  | { status: 'unauthorised' | 'unavailable' };

export async function getLegalVersionHistory(
  documentType: LegalDocumentType,
  page: number
): Promise<LegalVersionHistoryResult> {
  if (!await getLegalAdminUser()) {
    return { status: 'unauthorised' };
  }

  try {
    const supabase = await createClient();
    const start = (page - 1) * HISTORY_PAGE_SIZE;
    const [current, history] = await Promise.all([
      supabase
        .from('legal_document_current')
        .select('version_id')
        .eq('document_type', documentType)
        .maybeSingle(),
      supabase
        .from('legal_document_versions')
        .select('id, document_type, version, title, published_at, published_by')
        .eq('document_type', documentType)
        .order('published_at', { ascending: false })
        .order('id', { ascending: false })
        .range(start, start + HISTORY_PAGE_SIZE)
    ]);

    if (current.error || history.error) {
      return { status: 'unavailable' };
    }

    const versions = history.data.slice(0, HISTORY_PAGE_SIZE).map(
      version => parseVersion(version, documentType, current.data?.version_id ?? null)
    );
    if (versions.some(version => version === null)) {
      return { status: 'unavailable' };
    }

    return {
      status: 'ok',
      versions: versions.filter(version => version !== null),
      hasNextPage: history.data.length > HISTORY_PAGE_SIZE
    };
  } catch {
    return { status: 'unavailable' };
  }
}

// ============================================
// DATUM FORMATIEREN
// ============================================

export function formatLegalAdminDate(

  value: string | null

): string {

  if (!isValidDate(value)) {

    return 'Nicht erfasst';

  }


  return new Intl.DateTimeFormat(

    'de-CH',

    {

      day: '2-digit',

      month: '2-digit',

      year: 'numeric',

      hour: '2-digit',

      minute: '2-digit',

      hourCycle: 'h23',

      timeZone: 'Europe/Zurich'

    }

  ).format(new Date(value));

}


// ============================================
// BUCHUNGSMODUS FORMATIEREN
// ============================================

export function formatBookingSecurityMode(

  mode: BookingSecurityMode | null

): string {

  switch (mode) {

    case 'disabled':

      return 'Deaktiviert';

    case 'test':

      return 'Testbetrieb';

    case 'production':

      return 'Produktivbetrieb';

    default:

      return 'Nicht verfügbar';

  }

}

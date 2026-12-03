import Link from 'next/link';
import type { Metadata } from 'next';

import {
  getLegalAdminDashboard,
  formatLegalAdminDate,
  formatBookingSecurityMode,
  type LegalAdminDocument
} from '../../../lib/admin-legal-documents';

import '../admin.css';


// ============================================
// RUNA NATURA
// RECHTLICHE DOKUMENTVERWALTUNG
// ============================================

export const dynamic = 'force-dynamic';

export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Rechtliche Dokumente | RUNA NATURA',
  robots: {
    index: false,
    follow: false
  }
};


// ============================================
// GEMEINSAME GESTALTUNG
// ============================================

const colors = {
  green: '#293C20',
  olive: '#536B32',
  cream: '#F6F4E7',
  sage: '#B6C0A1',
  lightGreen: '#E5E9D8',
  brown: '#98603C',
  white: '#FFFFFF',
  warning: '#FFF4DE',
  warningText: '#80551E',
  error: '#FCECE8',
  errorText: '#8A3930'
};


// ============================================
// STATUSANZEIGE
// ============================================

function StatusLabel({
  text,
  tone = 'neutral'
}: {
  text: string;
  tone?: 'success' | 'warning' | 'error' | 'neutral';
}) {

  const palette = {

    success: {
      background: colors.lightGreen,
      color: colors.green
    },

    warning: {
      background: colors.warning,
      color: colors.warningText
    },

    error: {
      background: colors.error,
      color: colors.errorText
    },

    neutral: {
      background: colors.cream,
      color: colors.olive
    }

  };

  return (

    <span
      style={{
        display: 'inline-block',
        padding: '7px 12px',
        borderRadius: '20px',
        fontSize: '12px',
        fontWeight: 700,
        overflowWrap: 'anywhere',
        ...palette[tone]
      }}
    >
      {text}
    </span>

  );

}


// ============================================
// INFORMATIONSELEMENT
// ============================================

function InfoItem({
  label,
  value
}: {
  label: string;
  value: string;
}) {

  return (

    <div
      style={{
        minWidth: 0,
        display: 'grid',
        gap: '7px'
      }}
    >

      <span
        style={{
          color: colors.olive,
          fontSize: '12px'
        }}
      >
        {label}
      </span>

      <strong
        style={{
          fontSize: '14px',
          lineHeight: 1.6,
          overflowWrap: 'anywhere'
        }}
      >
        {value}
      </strong>

    </div>

  );

}


// ============================================
// AKTIVER LINK
// ============================================

function DocumentLink({
  href,
  label,
  external = false
}: {
  href: string;
  label: string;
  external?: boolean;
}) {

  return (

    <Link
      href={href}
      target={external ? '_blank' : undefined}
      rel={
        external
          ? 'noopener noreferrer'
          : undefined
      }
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
        padding: '13px 15px',
        minHeight: '46px',
        border: `1px solid ${colors.sage}`,
        borderRadius: '12px',
        color: colors.green,
        background: colors.white,
        textDecoration: 'none',
        fontSize: '13px',
        lineHeight: 1.5
      }}
    >

      {label}

      {external && (

        <span
          aria-hidden="true"
          style={{ marginLeft: '7px' }}
        >
          ↗
        </span>

      )}

    </Link>

  );

}


// ============================================
// NOCH NICHT VERFÜGBARE FUNKTION
// ============================================

function PendingButton({
  label
}: {
  label: string;
}) {

  return (

    <button
      type="button"
      disabled
      title="Diese Funktion wird in einem der nächsten Entwicklungsschritte freigeschaltet."
      style={{
        display: 'block',
        width: '100%',
        minHeight: '46px',
        padding: '13px 15px',
        border: `1px solid ${colors.sage}`,
        borderRadius: '12px',
        background: colors.cream,
        color: '#59624F',
        fontFamily: 'inherit',
        fontSize: '13px',
        lineHeight: 1.5,
        cursor: 'not-allowed',
        textAlign: 'center'
      }}
    >

      {label}

      <span
        style={{
          display: 'block',
          marginTop: '5px',
          fontSize: '10px'
        }}
      >
        In Vorbereitung
      </span>

    </button>

  );

}


// ============================================
// DOKUMENTKARTE
// ============================================

function DocumentCard({
  document
}: {
  document: LegalAdminDocument;
}) {

  const activeVersion =
    document.active_version;

  const pageStatus =

    document.page?.status === 'published'

      ? 'Veröffentlicht'

      : document.page?.status === 'draft'

        ? 'Entwurf'

        : document.page?.status === 'archived'

          ? 'Archiviert'

          : 'Nicht verfügbar';


  return (

    <article
      style={{
        minWidth: 0,
        background: colors.white,
        border: `1px solid ${colors.sage}`,
        borderRadius: '20px',
        padding: 'clamp(18px, 3vw, 28px)',
        display: 'flex',
        flexDirection: 'column',
        gap: '22px',
        boxShadow: '0 5px 20px rgba(41,60,32,0.04)'
      }}
    >

      {/* DOKUMENTKOPF */}

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '15px'
        }}
      >

        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px',
            minWidth: 0
          }}
        >

          <span
            aria-hidden="true"
            style={{
              fontSize: '30px'
            }}
          >
            {document.document_type === 'agb'
              ? '📄'
              : '🔐'}
          </span>

          <div style={{ minWidth: 0 }}>

            <h2
              style={{
                margin: '0 0 8px',
                color: colors.green,
                fontSize: '21px',
                lineHeight: 1.5,
                overflowWrap: 'anywhere'
              }}
            >
              {document.title}
            </h2>

            <span
              style={{
                fontSize: '12px',
                color: colors.olive
              }}
            >
              {document.public_url}
            </span>

          </div>

        </div>

        <StatusLabel
          text={
            !activeVersion

              ? 'Keine aktive Version'

              : document.is_test

                ? 'Testversion'

                : 'Aktive Version'
          }
          tone={
            !activeVersion

              ? 'error'

              : document.is_test

                ? 'warning'

                : 'success'
          }
        />

      </div>


      {/* DOKUMENTVERSION */}

      <div
        style={{
          background: colors.cream,
          padding: '18px',
          borderRadius: '14px',
          display: 'grid',
          gap: '10px'
        }}
      >

        <span
          style={{
            fontSize: '12px',
            color: colors.olive
          }}
        >
          Aktive Dokumentversion
        </span>

        <strong
          style={{
            fontSize: '18px',
            color: colors.green,
            overflowWrap: 'anywhere'
          }}
        >
          {activeVersion?.version
            ?? 'Nicht verfügbar'}
        </strong>

        <span
          style={{
            fontSize: '13px',
            lineHeight: 1.6
          }}
        >
          {activeVersion?.title
            ?? 'Noch keine aktive Dokumentversion vorhanden.'}
        </span>

      </div>


      {/* DOKUMENTINFORMATIONEN */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 155px), 1fr))',
          gap: '20px'
        }}
      >

        <InfoItem
          label="Veröffentlicht am"
          value={
            formatLegalAdminDate(
              activeVersion?.published_at ?? null
            )
          }
        />

        <InfoItem
          label="Aktiviert am"
          value={
            formatLegalAdminDate(
              document.current?.activated_at ?? null
            )
          }
        />

        <InfoItem
          label="CMS-Status"
          value={pageStatus}
        />

        <InfoItem
          label="Archivierte Versionen"
          value={String(document.version_count)}
        />

        <InfoItem
          label="Veröffentlichende Person"
          value={
            activeVersion?.published_by

              ? 'Benutzer-ID erfasst'

              : 'Nicht erfasst'
          }
        />

        <InfoItem
          label="Aktivierende Person"
          value={
            document.current?.activated_by

              ? 'Benutzer-ID erfasst'

              : 'Nicht erfasst'
          }
        />

      </div>


      {/* SYNCHRONISATIONSSTATUS */}

      <div
        style={{
          padding: '15px',
          borderRadius: '12px',
          background: document.cms_synchronised

            ? colors.lightGreen

            : colors.error,

          color: document.cms_synchronised

            ? colors.green

            : colors.errorText,

          fontSize: '13px',
          lineHeight: 1.7
        }}
      >

        <strong>

          {document.cms_synchronised

            ? '✓ CMS und Archiv synchronisiert'

            : '⚠ Abweichung oder fehlende Dokumentdaten'}

        </strong>

        <div>

          {document.cms_synchronised

            ? 'Die veröffentlichten CMS-Daten stimmen mit der aktiven Archivversion überein.'

            : 'Der veröffentlichte Dokumentstand muss überprüft werden.'}

        </div>

      </div>


      {/* ÖFFENTLICHE DOKUMENTE */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
          gap: '12px'
        }}
      >

        <DocumentLink
          href={document.public_url}
          label="Webseite ansehen"
          external
        />

        {activeVersion ? (

          <DocumentLink
            href={activeVersion.version_url}
            label="Archivversion ansehen"
            external
          />

        ) : (

          <StatusLabel
            text="Keine Archivversion verfügbar"
            tone="warning"
          />

        )}

      </div>


      {/* ZUKÜNFTIGE VERWALTUNGSFUNKTIONEN */}

      <div
        style={{
          borderTop: `1px solid ${colors.sage}`,
          paddingTop: '20px',
          display: 'grid',
          gap: '12px'
        }}
      >

        <strong
          style={{
            fontSize: '14px'
          }}
        >
          Dokument verwalten
        </strong>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit, minmax(min(100%, 145px), 1fr))',
            gap: '12px'
          }}
        >

          <PendingButton
            label="✎ Bearbeiten"
          />

          <PendingButton
            label="Vorschau"
          />

          <PendingButton
            label="Versionshistorie"
          />

        </div>

        <PendingButton
          label="Neue Version veröffentlichen"
        />

      </div>

    </article>

  );

}


// ============================================
// ADMINÜBERSICHT
// ============================================

export default async function LegalAdminPage() {

  const dashboard =
    await getLegalAdminDashboard();


  // ==========================================
  // ZUGRIFFSSCHUTZ
  // ==========================================

  if (!dashboard.authorised) {

    return (

      <section
        style={{
          maxWidth: '700px',
          margin: '40px auto',
          padding: '30px',
          background: colors.cream,
          border: `1px solid ${colors.sage}`,
          borderRadius: '20px',
          color: colors.green,
          textAlign: 'center'
        }}
      >

        <h1>Zugriff nicht möglich</h1>

        <p
          style={{
            lineHeight: 1.8
          }}
        >
          {dashboard.error
            ?? 'Dieser Bereich ist nur für Administratoren verfügbar.'}
        </p>

        <DocumentLink
          href="/admin"
          label="Zur Adminübersicht"
        />

      </section>

    );

  }


  // ==========================================
  // FEHLER BEIM LADEN DER DOKUMENTE
  // ==========================================

  if (!dashboard.success) {

    return (

      <section
        style={{
          maxWidth: '800px',
          margin: '40px auto',
          padding: '30px',
          background: colors.cream,
          border: `1px solid ${colors.sage}`,
          borderRadius: '20px',
          color: colors.green
        }}
      >

        <h1>Rechtliche Dokumente</h1>

        <div
          role="alert"
          style={{
            padding: '20px',
            margin: '20px 0',
            background: colors.error,
            color: colors.errorText,
            borderRadius: '12px',
            lineHeight: 1.8
          }}
        >

          {dashboard.error
            ?? 'Die Dokumente konnten nicht geladen werden.'}

        </div>

        <div
          style={{
            display: 'grid',
            gap: '12px'
          }}
        >

          <DocumentLink
            href="/admin/rechtliches"
            label="Erneut versuchen"
          />

          <DocumentLink
            href="/admin"
            label="Zur Adminübersicht"
          />

        </div>

      </section>

    );

  }


  // ==========================================
  // SICHERHEITSSTATUS
  // ==========================================

  const bookingsDisabled =

    dashboard.booking_mode === 'disabled'

    && !dashboard.booking_api_enabled;


  const synchronisedDocuments =

    dashboard.documents.filter(

      document => document.cms_synchronised

    ).length;


  const versionCount =

    dashboard.documents.reduce(

      (total, document) =>

        total + document.version_count,

      0

    );


  // ==========================================
  // SEITENINHALT
  // ==========================================

  return (

    <main
      style={{
        maxWidth: '1250px',
        margin: '30px auto',
        padding: 'clamp(16px, 3vw, 32px)',
        background: colors.cream,
        color: colors.green,
        border: `1px solid ${colors.sage}`,
        borderRadius: '22px',
        display: 'grid',
        gap: '28px',
        minWidth: 0
      }}
    >

      {/* NAVIGATION */}

      <nav
        aria-label="Adminnavigation"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '10px',
          fontSize: '13px'
        }}
      >

        <Link
          href="/admin"
          style={{
            color: colors.olive,
            textDecoration: 'underline'
          }}
        >
          Adminübersicht
        </Link>

        <span aria-hidden="true">›</span>

        <span aria-current="page">
          Rechtliche Dokumente
        </span>

      </nav>


      {/* SEITENKOPF */}

      <header
        style={{
          display: 'grid',
          gap: '12px'
        }}
      >

        <span
          style={{
            fontSize: '12px',
            letterSpacing: '2px',
            color: colors.brown
          }}
        >
          RUNA NATURA · VERWALTUNG
        </span>

        <h1
          style={{
            fontSize: 'clamp(25px, 4vw, 36px)',
            margin: 0,
            lineHeight: 1.4,
            color: colors.green
          }}
        >
          Rechtliche Dokumente
        </h1>

        <p
          style={{
            margin: 0,
            fontSize: '15px',
            lineHeight: 1.9,
            maxWidth: '800px'
          }}
        >
          Verwalte deine Allgemeinen Geschäftsbedingungen
          und deine Datenschutzerklärung an einem
          zentralen Ort.
        </p>

        <p
          style={{
            fontSize: '13px',
            lineHeight: 1.7,
            margin: 0,
            color: colors.olive
          }}
        >
          Hier findest du die aktiven Dokumentversionen,
          Veröffentlichungsinformationen und den
          aktuellen Sicherheitsstatus.
        </p>

      </header>


      {/* DOKUMENTENSCHUTZ */}

      <section
        aria-label="Dokumentenstatus"
        style={{
          background: dashboard.documents_complete

            ? colors.lightGreen

            : colors.warning,

          padding: '22px',
          borderRadius: '16px',
          display: 'grid',
          gap: '10px',
          lineHeight: 1.8
        }}
      >

        <strong
          style={{
            fontSize: '16px'
          }}
        >

          {dashboard.documents_complete

            ? '🛡️ Aktuelle Dokumente vollständig'

            : '⚠ Dokumente müssen überprüft werden'}

        </strong>

        <span
          style={{
            fontSize: '13px'
          }}
        >

          {dashboard.documents_complete

            ? 'Beide aktiven Dokumentversionen sind vorhanden und mit dem veröffentlichten CMS-Stand synchronisiert.'

            : 'Mindestens ein Dokument fehlt oder weist eine Abweichung auf.'}

        </span>

      </section>


      {/* TESTMODUS */}

      {dashboard.test_mode && (

        <section
          role="status"
          style={{
            background: colors.warning,
            color: colors.warningText,
            borderRadius: '14px',
            padding: '20px',
            fontSize: '13px',
            lineHeight: 1.8
          }}
        >

          <strong>
            ⚠ Rechtliche Testversionen aktiv
          </strong>

          <p
            style={{
              margin: '8px 0 0'
            }}
          >
            Die aktuell verwendeten Dokumentversionen
            dienen der Entwicklung und den Funktionstests.
            Sie sind noch nicht für den produktiven
            Buchungsbetrieb freigegeben.
          </p>

        </section>

      )}


      {/* KENNZAHLEN */}

      <section
        aria-label="Dokumentenübersicht"
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
          gap: '15px'
        }}
      >

        {[

          {
            label: 'Rechtliche Dokumente',
            value: String(dashboard.documents.length)
          },

          {
            label: 'Archivierte Versionen',
            value: String(versionCount)
          },

          {
            label: 'Synchronisierte Dokumente',
            value: `${synchronisedDocuments} / 2`
          },

          {
            label: 'Buchungsmodus',
            value: formatBookingSecurityMode(
              dashboard.booking_mode
            )
          }

        ].map(item => (

          <div
            key={item.label}
            style={{
              padding: '20px',
              borderRadius: '15px',
              background: colors.white,
              border: `1px solid ${colors.sage}`,
              display: 'grid',
              gap: '10px',
              minWidth: 0
            }}
          >

            <span
              style={{
                fontSize: '12px',
                color: colors.olive
              }}
            >
              {item.label}
            </span>

            <strong
              style={{
                fontSize: '23px',
                overflowWrap: 'anywhere'
              }}
            >
              {item.value}
            </strong>

          </div>

        ))}

      </section>


      {/* DOKUMENTKARTEN */}

      <section
        aria-label="Rechtliche Dokumente"
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 390px), 1fr))',
          gap: '22px',
          alignItems: 'stretch'
        }}
      >

        {dashboard.documents.map(document => (

          <DocumentCard
            key={document.document_type}
            document={document}
          />

        ))}

      </section>


      {/* BUCHUNGSSICHERHEIT */}

      <section
        style={{
          background: colors.white,
          border: `1px solid ${colors.sage}`,
          borderRadius: '18px',
          padding: '24px',
          display: 'grid',
          gap: '20px'
        }}
      >

        <h2
          style={{
            margin: 0,
            fontSize: '20px'
          }}
        >
          🔒 Buchungssicherheit
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns:
              'repeat(auto-fit, minmax(min(100%, 180px), 1fr))',
            gap: '18px'
          }}
        >

          <InfoItem
            label="Datenbank-Buchungsmodus"
            value={
              formatBookingSecurityMode(
                dashboard.booking_mode
              )
            }
          />

          <InfoItem
            label="Buchungs-API konfiguriert"
            value={
              dashboard.booking_api_enabled

                ? 'Aktiviert'

                : 'Deaktiviert'
            }
          />

          <InfoItem
            label="Rechtliche Dokumente"
            value={
              dashboard.documents_complete

                ? 'Vollständig'

                : 'Unvollständig'
            }
          />

          <InfoItem
            label="Rechtlicher Produktionsstatus"
            value={
              dashboard.production_ready

                ? 'Bereit'

                : 'Nicht freigegeben'
            }
          />

        </div>

        <div
          role="status"
          style={{
            padding: '15px',
            borderRadius: '12px',
            background: bookingsDisabled

              ? colors.lightGreen

              : colors.warning,

            color: bookingsDisabled

              ? colors.green

              : colors.warningText,

            fontSize: '13px',
            lineHeight: 1.8
          }}
        >

          {bookingsDisabled

            ? '✓ Online-Buchungen sind in der Datenbank und in der API-Konfiguration deaktiviert.'

            : '⚠ Die Buchungseinstellungen müssen überprüft werden. Mindestens eine Einstellung ist nicht deaktiviert.'}

        </div>

        <p
          style={{
            fontSize: '12px',
            lineHeight: 1.8,
            margin: 0,
            color: colors.olive
          }}
        >
          Diese Übersicht zeigt den aktuellen
          Konfigurations- und Dokumentstatus an.
          Sie verändert keine Buchungseinstellungen
          und erteilt keine Produktionsfreigabe.
        </p>

      </section>


      {/* INFORMATION ZUR WEITERENTWICKLUNG */}

      <section
        style={{
          padding: '20px',
          borderRadius: '14px',
          border: `1px dashed ${colors.sage}`,
          fontSize: '13px',
          lineHeight: 1.8
        }}
      >

        <strong>
          Dokumentverwaltung im Aufbau
        </strong>

        <p
          style={{
            margin: '8px 0 0'
          }}
        >
          Die Funktionen zum Bearbeiten, Speichern,
          Anzeigen von Entwürfen und Veröffentlichen
          neuer Dokumentversionen werden in den
          nächsten Entwicklungsschritten ergänzt.
        </p>

      </section>


      {/* SEITENENDE */}

      <footer
        style={{
          borderTop: `1px solid ${colors.sage}`,
          paddingTop: '22px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '15px'
        }}
      >

        <span
          style={{
            fontSize: '12px',
            color: colors.olive
          }}
        >
          RUNA NATURA – Zurück zu dir.
        </span>

        <DocumentLink
          href="/admin"
          label="Zurück zur Adminübersicht"
        />

      </footer>

    </main>

  );

}

import Link from 'next/link';
import type { Metadata } from 'next';

import {
  getLegalAdminDashboard,
  formatLegalAdminDate,
  formatBookingSecurityMode,
  type LegalAdminDocument
} from '../../../lib/admin-legal-documents';

import styles from './page.module.css';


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
// STATUSANZEIGE
// ============================================

type StatusTone =
  | 'success'
  | 'warning'
  | 'error'
  | 'neutral';


function StatusLabel({
  text,
  tone = 'neutral'
}: {
  text: string;
  tone?: StatusTone;
}) {

  return (
    <span
      className={
        `${styles.statusLabel} ${styles[tone]}`
      }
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

    <div className={styles.infoItem}>

      <span className={styles.infoLabel}>
        {label}
      </span>

      <strong className={styles.infoValue}>
        {value}
      </strong>

    </div>

  );

}


// ============================================
// DOKUMENTSYMBOL
// ============================================

function DocumentIcon({
  type
}: {
  type: 'agb' | 'datenschutz';
}) {

  return (

    <span
      className={styles.documentIcon}
      aria-hidden="true"
    >

      {type === 'agb' ? (

        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8M8 17h8" />
        </svg>

      ) : (

        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect
            x="4"
            y="11"
            width="16"
            height="11"
            rx="2"
          />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          <path d="M12 15v3" />
        </svg>

      )}

    </span>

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
      className={styles.actionLink}
      target={external ? '_blank' : undefined}
      rel={
        external
          ? 'noopener noreferrer'
          : undefined
      }
      aria-label={
        external
          ? `${label} (öffnet in einem neuen Tab)`
          : undefined
      }
    >

      {label}

      {external && (

        <span
          className={styles.externalArrow}
          aria-hidden="true"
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
      className={styles.pendingButton}
      title="Diese Funktion wird in einem der nächsten Entwicklungsschritte freigeschaltet."
    >

      <span>{label}</span>

      <span className={styles.pendingText}>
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

    <article className={styles.documentCard}>

      {/* DOKUMENTKOPF */}

      <div className={styles.documentHeader}>

        <div className={styles.documentHeading}>

          <DocumentIcon
            type={document.document_type}
          />

          <div className={styles.documentTitle}>

            <h2>{document.title}</h2>

            <span className={styles.documentPath}>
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


      {/* AKTIVE VERSION */}

      <div className={styles.versionBox}>

        <span className={styles.versionLabel}>
          Aktive Dokumentversion
        </span>

        <strong className={styles.versionNumber}>
          {activeVersion?.version
            ?? 'Nicht verfügbar'}
        </strong>

        <span className={styles.versionTitle}>
          {activeVersion?.title
            ?? 'Noch keine aktive Dokumentversion vorhanden.'}
        </span>

      </div>


      {/* DOKUMENTINFORMATIONEN */}

      <div className={styles.infoGrid}>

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


      {/* SYNCHRONISATION */}

      <div
        className={
          `${styles.notice} ${
            document.cms_synchronised
              ? styles.success
              : styles.error
          }`
        }
      >

        <strong>
          {document.cms_synchronised
            ? '✓ CMS und Archiv synchronisiert'
            : 'Abweichung oder fehlende Dokumentdaten'}
        </strong>

        <p>
          {document.cms_synchronised
            ? 'Die veröffentlichten CMS-Daten stimmen mit der aktiven Archivversion überein.'
            : 'Der veröffentlichte Dokumentstand muss überprüft werden.'}
        </p>

      </div>


      {/* ÖFFENTLICHE DOKUMENTE */}

      <div className={styles.actionsGrid}>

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


      {/* DOKUMENTVERWALTUNG */}

      <div className={styles.manageSection}>

        <strong className={styles.manageTitle}>
          Dokument verwalten
        </strong>

        <div className={styles.manageGrid}>

          <DocumentLink
            href={`/admin/rechtliches/${document.document_type}`}
            label="Entwurf bearbeiten"
          />

          <DocumentLink
            href={`/admin/rechtliches/${document.document_type}?vorschau=1`}
            label="Entwurf ansehen"
          />

          <DocumentLink
            href={`/admin/rechtliches/${document.document_type}/historie`}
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

      <section className={styles.messagePage}>

        <h1>Zugriff nicht möglich</h1>

        <p>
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
  // FEHLERBEHANDLUNG
  // ==========================================

  if (!dashboard.success) {

    return (

      <section className={styles.messagePage}>

        <h1>Rechtliche Dokumente</h1>

        <div
          role="alert"
          className={
            `${styles.notice} ${styles.error}`
          }
        >

          {dashboard.error
            ?? 'Die Dokumente konnten nicht geladen werden.'}

        </div>

        <div className={styles.actionsGrid}>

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


  const statistics = [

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

  ];


  // ==========================================
  // SEITENINHALT
  // ==========================================

  return (

    <main className={styles.dashboard}>

      {/* NAVIGATION */}

      <nav
        className={styles.breadcrumb}
        aria-label="Adminnavigation"
      >

        <Link href="/admin">
          Adminübersicht
        </Link>

        <span aria-hidden="true">›</span>

        <span aria-current="page">
          Rechtliche Dokumente
        </span>

      </nav>


      {/* SEITENKOPF */}

      <header className={styles.pageHeader}>

        <span className={styles.eyebrow}>
          RUNA NATURA · VERWALTUNG
        </span>

        <h1>Rechtliche Dokumente</h1>

        <p className={styles.intro}>
          Verwalte deine Allgemeinen Geschäftsbedingungen
          und deine Datenschutzerklärung an einem
          zentralen Ort.
        </p>

        <p className={styles.description}>
          Hier findest du die aktiven Dokumentversionen,
          Veröffentlichungsinformationen und den
          aktuellen Sicherheitsstatus.
        </p>

      </header>


      {/* DOKUMENTENSCHUTZ */}

      <section
        aria-label="Dokumentenstatus"
        className={
          `${styles.notice} ${
            dashboard.documents_complete
              ? styles.success
              : styles.warning
          }`
        }
      >

        <strong>
          {dashboard.documents_complete
            ? '✓ Aktuelle Dokumente vollständig'
            : 'Dokumente müssen überprüft werden'}
        </strong>

        <p>
          {dashboard.documents_complete
            ? 'Beide aktiven Dokumentversionen sind vorhanden und mit dem veröffentlichten CMS-Stand synchronisiert.'
            : 'Mindestens ein Dokument fehlt oder weist eine Abweichung auf.'}
        </p>

      </section>


      {/* TESTMODUS */}

      {dashboard.test_mode && (

        <section
          role="status"
          className={
            `${styles.notice} ${styles.warning}`
          }
        >

          <strong>
            Rechtliche Testversionen aktiv
          </strong>

          <p>
            Die aktuell verwendeten Dokumentversionen
            dienen der Entwicklung und den Funktionstests.
            Sie sind noch nicht für den produktiven
            Buchungsbetrieb freigegeben.
          </p>

        </section>

      )}


      {/* KENNZAHLEN */}

      <section
        className={styles.statsGrid}
        aria-label="Dokumentenübersicht"
      >

        {statistics.map(item => (

          <div
            key={item.label}
            className={styles.statCard}
          >

            <span className={styles.statLabel}>
              {item.label}
            </span>

            <strong className={styles.statValue}>
              {item.value}
            </strong>

          </div>

        ))}

      </section>


      {/* DOKUMENTKARTEN */}

      <section
        className={styles.documentsGrid}
        aria-label="Rechtliche Dokumente"
      >

        {dashboard.documents.map(document => (

          <DocumentCard
            key={document.document_type}
            document={document}
          />

        ))}

      </section>


      {/* BUCHUNGSSICHERHEIT */}

      <section className={styles.securityPanel}>

        <h2>Buchungssicherheit</h2>

        <div className={styles.securityGrid}>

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
          className={
            `${styles.notice} ${
              bookingsDisabled
                ? styles.success
                : styles.warning
            }`
          }
        >

          {bookingsDisabled

            ? '✓ Online-Buchungen sind in der Datenbank und in der API-Konfiguration deaktiviert.'

            : 'Die Buchungseinstellungen müssen überprüft werden. Mindestens eine Einstellung ist nicht deaktiviert.'}

        </div>

        <p className={styles.securityNote}>
          Diese Übersicht zeigt den aktuellen
          Konfigurations- und Dokumentstatus an.
          Sie verändert keine Buchungseinstellungen
          und erteilt keine Produktionsfreigabe.
        </p>

      </section>


      {/* WEITERENTWICKLUNG */}

      <section className={styles.developmentNote}>

        <strong>
          Dokumentverwaltung im Aufbau
        </strong>

        <p>
          Die Funktionen zum Bearbeiten, Speichern,
          Anzeigen von Entwürfen und Veröffentlichen
          neuer Dokumentversionen werden in den
          nächsten Entwicklungsschritten ergänzt.
        </p>

      </section>


      {/* SEITENENDE */}

      <footer className={styles.pageFooter}>

        <span className={styles.footerText}>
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

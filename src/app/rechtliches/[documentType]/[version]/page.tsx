
import Link from 'next/link';
import PrivacyRequestEntry, { hasPrivacyRequestLink, PrivacyRequestText } from '../../../../components/PrivacyRequestEntry';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import {
  getLegalDocumentVersion,
  getLegalDocumentTitle,
  getLegalDocumentUrl,
  isLegalDocumentType,
  isValidLegalDocumentVersion,
  formatLegalDocumentDate,
  formatLegalDocumentStatus
} from '../../../../lib/legal-documents';

import styles from './page.module.css';


// ============================================
// RUNA NATURA
// VERSIONIERTE RECHTLICHE DOKUMENTE
// ============================================

export const dynamic = 'force-dynamic';

export const revalidate = 0;


// ============================================
// SEITENPARAMETER
// ============================================

interface PageProps {
  params: Promise<{
    documentType: string;
    version: string;
  }>;
}


// ============================================
// DYNAMISCHE METADATEN
// ============================================

export async function generateMetadata({
  params
}: PageProps): Promise<Metadata> {

  const { documentType, version } =
    await params;

  if (
    !isLegalDocumentType(documentType) ||
    !isValidLegalDocumentVersion(version)
  ) {
    return {
      title: 'Dokument nicht gefunden | RUNA NATURA',
      robots: {
        index: false,
        follow: false
      }
    };
  }

  const title =
    getLegalDocumentTitle(documentType);

  return {
    title: `${title} – ${version} | RUNA NATURA`,

    description:
      `Archivierte Version ${version} – ${title} von RUNA NATURA.`,

    robots: {
      index: false,
      follow: true
    }
  };

}


// ============================================
// DOKUMENT NICHT VERFÜGBAR
// ============================================

function DocumentUnavailable() {

  return (

    <main className={styles.page}>

      <section className={styles.unavailable}>

        <span className={styles.eyebrow}>
          RUNA NATURA
        </span>

        <h1>
          Dokument momentan nicht verfügbar
        </h1>

        <p>
          Das gewünschte rechtliche Dokument
          konnte momentan nicht geladen werden.
          Bitte versuche es später erneut.
        </p>

        <div className={styles.actions}>

          <Link
            href="/"
            className={styles.primaryLink}
          >
            Zur Startseite
          </Link>

          <Link
            href="/kontakt"
            className={styles.secondaryLink}
          >
            Kontakt aufnehmen
          </Link>

        </div>

      </section>

    </main>

  );

}


// ============================================
// VERSIONIERTE DOKUMENTSEITE
// ============================================

export default async function LegalDocumentPage({
  params
}: PageProps) {

  const { documentType, version } =
    await params;


  // ==========================================
  // 01: PARAMETER VALIDIEREN
  // ==========================================

  if (
    !isLegalDocumentType(documentType) ||
    !isValidLegalDocumentVersion(version)
  ) {
    notFound();
  }


  // ==========================================
  // 02: ARCHIVIERTE VERSION LADEN
  // ==========================================

  const result = await getLegalDocumentVersion(
    documentType,
    version
  );


  // ==========================================
  // 03: FEHLERBEHANDLUNG
  // ==========================================

  if (!result.success) {
    return <DocumentUnavailable />;
  }

  if (!result.found || !result.document) {
    notFound();
  }


  // ==========================================
  // 04: DOKUMENTINFORMATIONEN
  // ==========================================

  const document = result.document;

  const documentTitle =
    getLegalDocumentTitle(documentType);

  const documentStatus =
    formatLegalDocumentStatus(document);

  const publishedDate =
    formatLegalDocumentDate(
      document.published_at
    );

  const normalDocumentUrl =
    getLegalDocumentUrl(documentType);


  // ==========================================
  // 05: DOKUMENTSEITE ANZEIGEN
  // ==========================================

  return (

    <main className={styles.page}>

      {/* Navigation */}

      <nav
        className={styles.breadcrumb}
        aria-label="Seitennavigation"
      >

        <Link href="/">
          Startseite
        </Link>

        <span aria-hidden="true">
          /
        </span>

        <Link href={normalDocumentUrl}>
          {documentTitle}
        </Link>

        <span aria-hidden="true">
          /
        </span>

        <span aria-current="page">
          Dokumentversion
        </span>

      </nav>


      {/* Dokumentüberschrift */}

      <header className={styles.hero}>

        <span className={styles.eyebrow}>
          RUNA NATURA
        </span>

        <p className={styles.claim}>
          Zurück zu dir.
        </p>

        <div
          className={styles.heroLine}
          aria-hidden="true"
        />

        <h1>
          {documentTitle}
        </h1>

        <p className={styles.heroDescription}>
          Rechtliche Informationen
          und archivierte Dokumentversionen.
        </p>

        <span className={styles.versionBadge}>
          Version: {document.version}
        </span>

      </header>


      {documentType === 'datenschutz' && !document.is_test && !document.sections.some(section => hasPrivacyRequestLink(section.content)) && (
        <PrivacyRequestEntry />
      )}

      {/* Testdokument */}

      {document.is_test && (

        <aside
          className={styles.testNotice}
          role="note"
        >

          <span
            className={styles.noticeIcon}
            aria-hidden="true"
          >
            !
          </span>

          <div>

            <strong>
              Testdokument
            </strong>

            <p>
              Diese Dokumentversion dient
              ausschliesslich der Vorbereitung
              und Überprüfung des Buchungssystems.
              Sie ist nicht für verbindliche
              Online-Buchungen freigegeben.
            </p>

          </div>

        </aside>

      )}


      {/* Ältere Dokumentversion */}

      {!document.is_current && (

        <aside
          className={styles.archiveNotice}
          role="note"
        >

          <strong>
            Archivierte Dokumentversion
          </strong>

          <p>
            Dieses Dokument ist momentan
            nicht die aktive Version im
            rechtlichen Dokumentarchiv.
            Der archivierte Inhalt bleibt
            unverändert abrufbar.
          </p>

        </aside>

      )}


      {/* Dokumentinformationen */}

      <section
        className={styles.infoCard}
        aria-labelledby="document-information"
      >

        <h2 id="document-information">
          Dokumentinformationen
        </h2>

        <dl className={styles.infoList}>

          <div className={styles.infoRow}>

            <dt>Dokument</dt>

            <dd>{document.title}</dd>

          </div>

          <div className={styles.infoRow}>

            <dt>Version</dt>

            <dd>{document.version}</dd>

          </div>

          <div className={styles.infoRow}>

            <dt>Veröffentlicht am</dt>

            <dd>{publishedDate}</dd>

          </div>

          <div className={styles.infoRow}>

            <dt>Dokumentstatus</dt>

            <dd>{documentStatus}</dd>

          </div>

        </dl>

      </section>


      {/* Archivierter Dokumentinhalt */}

      <article
        className={styles.document}
        aria-labelledby="document-content"
      >

        <div className={styles.documentHeader}>

          <span className={styles.eyebrow}>
            Archivierter Originalinhalt
          </span>

          <h2 id="document-content">
            {document.title}
          </h2>

          <div className={styles.documentLine} />

        </div>


        {document.sections.map(
          (section, index) => (

            <section
              key={`${document.document_id}-${index}`}
              className={styles.documentSection}
            >

              {section.title && (

                <h3 className={styles.sectionTitle}>
                  {section.title}
                </h3>

              )}

              {section.subtitle && (

                <p className={styles.sectionSubtitle}>
                  {section.subtitle}
                </p>

              )}

              {section.content && (

                <div className={styles.sectionContent}>
                  {documentType === 'datenschutz' && !document.is_test
                    ? <PrivacyRequestText content={section.content} /> : section.content}
                </div>

              )}

            </section>

          )
        )}


        {/* Dokumentende */}

        <footer className={styles.documentFooter}>

          <div className={styles.archiveLabel}>

            <span aria-hidden="true">
              ✓
            </span>

            Archivierte Dokumentversion

          </div>

          <p>
            Der angezeigte Inhalt stammt
            aus dem rechtlichen Dokumentarchiv
            von RUNA NATURA.
          </p>

          <p>
            Dokumentversion: {document.version}
          </p>

        </footer>

      </article>


      {/* Druckhinweis */}

      <section className={styles.printHint}>

        <h2>
          Dokument speichern oder ausdrucken
        </h2>

        <p>
          Du kannst diese Dokumentversion
          über die Druckfunktion deines
          Browsers ausdrucken oder als
          PDF-Datei speichern.
        </p>

        <p>
          Windows: <kbd>Strg</kbd> + <kbd>P</kbd>
          {' · '}
          Mac: <kbd>Cmd</kbd> + <kbd>P</kbd>
        </p>

      </section>


      {/* Weitere Navigation */}

      <section className={styles.bottomNavigation}>

        <div className={styles.actions}>

          <Link
            href={normalDocumentUrl}
            className={styles.primaryLink}
          >
            Zur allgemeinen Dokumentseite
          </Link>

          <Link
            href="/angebote"
            className={styles.secondaryLink}
          >
            Zu unseren Angeboten
          </Link>

        </div>

        <p>
          Hast du Fragen zu diesem Dokument?
          {' '}
          <Link href="/kontakt">
            Kontaktiere uns gerne.
          </Link>
        </p>

      </section>

    </main>

  );

}

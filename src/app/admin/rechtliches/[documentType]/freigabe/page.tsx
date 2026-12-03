import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { getLegalDocumentDraft } from '../../../../../lib/admin-legal-drafts';
import { isLegalDocumentType } from '../../../../../lib/legal-documents';
import { createClient } from '../../../../../lib/supabase/server';
import PublicationForm from './PublicationForm';
import styles from '../editor.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Testversion veröffentlichen | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function LegalPublicationPage({ params }: {
  params: Promise<{ documentType: string }>;
}) {
  const { documentType } = await params;
  if (!isLegalDocumentType(documentType)) notFound();

  const result = await getLegalDocumentDraft(documentType);
  const editorHref = `/admin/rechtliches/${documentType}`;

  if (!result.success) {
    return (
      <section className={styles.messagePage}>
        <h1>Vorschau nicht verfügbar</h1>
        <p>{result.error}</p>
        <Link href="/admin/rechtliches">Rechtliche Dokumente</Link>
      </section>
    );
  }

  const { draft } = result;
  const visibleSections = draft.sections.filter(section => section.visible);
  const hasVisibleText = visibleSections.some(section => section.content.trim().length > 0);
  const supabase = await createClient();
  const { data: security, error: securityError } = await supabase
    .from('booking_security_settings')
    .select('booking_mode')
    .eq('id', 1)
    .maybeSingle();
  const canRelease = process.env.BOOKING_ENABLED !== 'true'
    && !securityError && security?.booking_mode === 'disabled';

  return (
    <section className={styles.editorPage}>
      <nav className={styles.breadcrumb} aria-label="Brotkrumennavigation">
        <Link href="/admin/rechtliches">Rechtliche Dokumente</Link>
        <span aria-hidden="true">/</span>
        <Link href={editorHref}>Entwurf</Link>
      </nav>

      <h1>Freigabe der Testversion</h1>
      <p>Nach deiner Bestätigung wird dieser Entwurf auf dem Render-Teststand aktiv. Frühere Fassungen bleiben in der Versionshistorie.</p>

      <section className={styles.preview} aria-labelledby="publication-document-title">
        <div className={styles.previewHeader}>
          <p>Vorschau des gespeicherten Entwurfs</p>
          <h2 id="publication-document-title">{draft.title}</h2>
        </div>
        {visibleSections.map(section => (
          <div className={styles.previewSection} key={section.id}>
            {section.title && <h3>{section.title}</h3>}
            {section.subtitle && <p className={styles.previewSubtitle}>{section.subtitle}</p>}
            {section.content && <p>{section.content}</p>}
          </div>
        ))}
      </section>

      {canRelease && hasVisibleText ? (
        <PublicationForm
          key={draft.revision_token}
          documentType={documentType}
          revisionToken={draft.revision_token}
        />
      ) : (
        <div className={styles.notice}>
          <p>{
            !canRelease
              ? 'Die Testfreigabe ist nur bei deaktivierten Online-Buchungen verfügbar.'
              : 'Das Dokument braucht mindestens einen sichtbaren Abschnitt mit Text.'
          }</p>
          <Link href={editorHref}>Entwurf bearbeiten</Link>
        </div>
      )}
    </section>
  );
}

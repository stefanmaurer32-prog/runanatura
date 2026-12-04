import type { Metadata } from 'next';
import Link from 'next/link';
import { emailTestQueuePath } from '../../../lib/email-test-queue';
import { probeLogPath } from '../../../lib/email-transport-probe-labels';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { segments, type EmailPurpose, type EmailSegment } from '../../../lib/email-template';
import styles from '../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Verwaltung | RUNA NATURA', robots: { index: false, follow: false } };

type Row = { id: string; segment: EmailSegment; purpose: EmailPurpose; title: string | null; has_release: string | null };

export default async function EmailAdminPage({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const [{ ansicht }, { supabase }] = await Promise.all([searchParams, requireAdminSectionUser()]);
  const trash = ansicht === 'papierkorb';
  const query = supabase.from('runa_email_templates')
    .select('id,segment,purpose,title:draft->>title,has_release:released->>title');
  if (trash) query.not('trashed_at', 'is', null);
  else query.is('trashed_at', null);
  const { data, error } = await query;
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) => (a.title ?? '').localeCompare(b.title ?? '', 'de-CH'));

  return (
    <section className={styles.members}>
      <Link href="/admin">Zur Administration</Link>
      <h1>E-Mail-Verwaltung &amp; Automatisierungen</h1>
      <p className={styles.notice}>Automatischer Versand ist deaktiviert. Freigegebene Vorlagen bleiben zur Vorbereitung im Adminbereich.</p>
      <nav className={styles.materialActions} aria-label="Vorlagenansichten">
        <Link href="/admin/e-mail" aria-current={!trash ? 'page' : undefined}>Vorlagen</Link>
        <Link href="/admin/e-mail?ansicht=papierkorb" aria-current={trash ? 'page' : undefined}>Papierkorb</Link>
        <Link href="/admin/e-mail/neu">Vorlage erstellen</Link>
        <Link href="/admin/e-mail/platzhalter">Platzhalter</Link>
        <Link href="/admin/e-mail/regeln">Versandregeln vorbereiten</Link>
        <Link href={emailTestQueuePath}>Testwarteschlange</Link>
        <Link href={probeLogPath}>Versandprotokoll</Link>
      </nav>
      {error ? <p role="alert">Die Vorlagen konnten gerade nicht geladen werden.</p> : rows.length === 0 ? (
        <p>{trash ? 'Der Papierkorb ist leer.' : 'Es sind noch keine Vorlagen vorhanden.'}</p>
      ) : Object.entries(segments).map(([segment, label]) => {
        const items = rows.filter(row => row.segment === segment);
        return items.length > 0 && (
          <section key={segment} className={styles.view}>
            <h2>{label}</h2>
            <ul>
              {items.map(row => <li key={row.id}>
                <Link href={`/admin/e-mail/${row.id}`}>{row.title}</Link>
                {' · '}{row.purpose === 'marketing' ? 'Marketing' : 'Transaktional'}
                {!trash && <>{' · '}{row.has_release ? 'Freigegeben' : 'Entwurf'}</>}
              </li>)}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

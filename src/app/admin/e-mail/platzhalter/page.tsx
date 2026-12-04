import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { loadEmailPlaceholders } from '../../../../lib/email-placeholder-data';
import { emailPlaceholderSources } from '../../../../lib/email-placeholders';
import styles from '../../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Platzhalter | RUNA NATURA', robots: { index: false, follow: false } };

export default async function PlaceholderAdminPage({ searchParams }: { searchParams: Promise<{ ansicht?: string }> }) {
  const [{ ansicht }, { supabase }] = await Promise.all([searchParams, requireAdminSectionUser()]);
  const archived = ansicht === 'archiv';
  const entries = await loadEmailPlaceholders(supabase, archived).catch(() => null);
  const items = entries?.filter(item => item.archived === archived);
  return (
    <section className={styles.members}>
      <Link href="/admin/e-mail">Zur E-Mail-Verwaltung</Link>
      <h1>E-Mail-Platzhalter</h1>
      <nav className={styles.materialActions} aria-label="Platzhalteransichten">
        <Link href="/admin/e-mail/platzhalter" aria-current={!archived ? 'page' : undefined}>Verfügbare Platzhalter</Link>
        <Link href="/admin/e-mail/platzhalter?ansicht=archiv" aria-current={archived ? 'page' : undefined}>Ausgeblendet</Link>
        <Link href="/admin/e-mail/platzhalter/neu">Platzhalter anlegen</Link>
      </nav>
      {!items ? <p role="alert">Die Platzhalter konnten gerade nicht geladen werden.</p> : items.length === 0
        ? <p>{archived ? 'Es sind keine Platzhalter ausgeblendet.' : 'Es sind noch keine Platzhalter vorhanden.'}</p>
        : <ul className={styles.materialCards}>
            {items.map(item => <li className={styles.card} key={item.id}>
              <h2><Link href={`/admin/e-mail/platzhalter/${item.id}`}>{item.label}</Link></h2>
              <code>{`{{${item.key}}}`}</code>
              <p>{item.source === 'fixed' ? item.kind === 'link' ? 'Fester Link' : 'Fester Text' : emailPlaceholderSources[item.source].label}</p>
              {item.description && <p>{item.description}</p>}
            </li>)}
          </ul>}
    </section>
  );
}

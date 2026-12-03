import Link from 'next/link';

import { formatLegalAdminDate, type LegalAdminVersion } from '../../../../../lib/admin-legal-documents';
import styles from './history.module.css';

export default function LegalVersionHistory({
  title,
  versions,
  page,
  hasNextPage,
  href
}: {
  title: string;
  versions: LegalAdminVersion[];
  page: number;
  hasNextPage: boolean;
  href: string;
}) {
  return (
    <section className={styles.history}>
      <Link href="/admin/rechtliches">Rechtliche Dokumente</Link>
      <h1>Versionshistorie</h1>
      <p>{title}</p>
      {versions.length === 0 ? (
        <p>{page === 1 ? 'Es sind noch keine Versionen vorhanden.' : 'Diese Seite enthält keine Versionen.'}</p>
      ) : (
        <ul className={styles.versions}>
          {versions.map(version => (
            <li key={version.id}>
              <h2>{version.version}</h2>
              <p>{version.title}</p>
              <p className={styles.status}>
                <strong>{version.is_current ? 'Aktiv' : 'Archiviert'}</strong>
                {version.is_test && <span>Testversion</span>}
              </p>
              <dl className={styles.metadata}>
                <div>
                  <dt>Veröffentlicht am</dt>
                  <dd>
                    <time dateTime={version.published_at}>{formatLegalAdminDate(version.published_at)}</time>
                  </dd>
                </div>
                <div>
                  <dt>Veröffentlicht durch (Benutzer-ID)</dt>
                  <dd>{version.published_by ?? 'Nicht erfasst'}</dd>
                </div>
              </dl>
              <Link href={version.version_url} aria-label={`Version ${version.version} ansehen`}>
                Version ansehen
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || hasNextPage) && (
        <nav className={styles.pagination} aria-label="Seiten der Versionshistorie">
          {page > 1 && <Link href={page === 2 ? href : `${href}?seite=${page - 1}`}>Zurück</Link>}
          <span>Seite {page}</span>
          {hasNextPage && <Link href={`${href}?seite=${page + 1}`}>Weiter</Link>}
        </nav>
      )}
    </section>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { getLegalVersionHistory } from '../../../../../lib/admin-legal-documents';
import { getLegalDocumentTitle, isLegalDocumentType } from '../../../../../lib/legal-documents';
import LegalVersionHistory from './LegalVersionHistory';
import styles from './history.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Versionshistorie | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function LegalVersionHistoryPage({
  params,
  searchParams
}: {
  params: Promise<{ documentType: string }>;
  searchParams: Promise<{ seite?: string | string[] }>;
}) {
  const [{ documentType }, { seite }] = await Promise.all([params, searchParams]);
  if (!isLegalDocumentType(documentType)) notFound();

  const href = `/admin/rechtliches/${documentType}/historie`;
  if (seite !== undefined && (typeof seite !== 'string' || !/^[1-9]\d{0,7}$/.test(seite))) {
    redirect(href);
  }

  const page = Number(seite ?? 1);
  const result = await getLegalVersionHistory(documentType, page);
  const title = getLegalDocumentTitle(documentType);

  if (result.status !== 'ok') {
    return (
      <section className={styles.history}>
        <Link href="/admin/rechtliches">Rechtliche Dokumente</Link>
        <h1>Versionshistorie</h1>
        <p>
          {result.status === 'unauthorised'
            ? 'Dieser Bereich ist nur für Administratorinnen und Administratoren zugänglich.'
            : 'Die Versionshistorie konnte nicht geladen werden.'}
        </p>
        {result.status === 'unavailable' && <Link href={href}>Erneut versuchen</Link>}
      </section>
    );
  }

  return (
    <LegalVersionHistory
      title={title}
      versions={result.versions}
      page={page}
      hasNextPage={result.hasNextPage}
      href={href}
    />
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { getMemberAuthOrigin } from '../../../lib/runa-registration';
import styles from '../members.module.css';
import { requestPasswordReset } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Passwort vergessen | RUNA NATURA', robots: { index: false, follow: false } };

export default async function ForgotPasswordPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const { status } = await searchParams;
  return (
    <section className={styles.members}>
      <Link href="/mitglieder/anmelden">Zur Anmeldung</Link>
      <section className={styles.profile}>
        <h1>Passwort vergessen</h1>
        {getMemberAuthOrigin() ? (
          status === 'gesendet' ? (
            <p role="status">Wenn für diese Adresse ein Konto besteht, erhältst du einen Link. Öffne ihn im gleichen Browser.</p>
          ) : (
            <form action={requestPasswordReset}>
              <label>E-Mail-Adresse<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
              {status === 'ungueltig' && <p role="alert">Prüfe deine E-Mail-Adresse.</p>}
              <button type="submit" className={styles.primary}>Link anfordern</button>
            </form>
          )
        ) : <p>Das Zurücksetzen per E-Mail ist derzeit nicht verfügbar.</p>}
      </section>
    </section>
  );
}

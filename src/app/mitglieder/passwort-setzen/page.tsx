import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { getMemberAuthOrigin, recoveryCookie } from '../../../lib/runa-registration';
import { createClient } from '../../../lib/supabase/server';
import styles from '../members.module.css';
import { setMemberPassword } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Neues Passwort | RUNA NATURA', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function ResetPasswordPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const [{ status }, jar] = await Promise.all([searchParams, cookies()]);
  const origin = getMemberAuthOrigin();
  const auth = origin && jar.has(recoveryCookie) ? await createClient() : null;
  const user = auth ? (await auth.auth.getUser()).data.user : null;
  const ready = user && jar.get(recoveryCookie)?.value === user.id;

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/anmelden">Zur Anmeldung</Link>
      <section className={styles.profile}>
        <h1>Neues Passwort setzen</h1>
        {ready ? (
          <form action={setMemberPassword}>
            <label>Neues Passwort<input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
            <label>Passwort wiederholen<input name="passwordConfirmation" type="password" required minLength={12} maxLength={72} autoComplete="new-password" /></label>
            {status === 'ungueltig' && <p role="alert">Prüfe die beiden Passwörter und verwende mindestens 12 Zeichen.</p>}
            {status === 'fehler' && <p role="alert">Das Passwort konnte gerade nicht geändert werden. Versuche es mit einem anderen Passwort.</p>}
            <button type="submit" className={styles.primary}>Neues Passwort speichern</button>
          </form>
        ) : <p><Link href="/mitglieder/passwort-vergessen">Neuen Link zum Zurücksetzen anfordern</Link></p>}
      </section>
    </section>
  );
}

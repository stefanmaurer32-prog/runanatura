import type { Metadata } from 'next';
import Link from 'next/link';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../../lib/runa-registration';
import styles from '../members.module.css';
import PasswordLogin from '../../../components/PasswordLogin';

export const metadata: Metadata = { title: 'Mitgliederanmeldung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberLogin({
  searchParams
}: {
  searchParams: Promise<{ weiter?: string | string[]; status?: string | string[] }>;
}) {
  const { weiter, status } = await searchParams;
  const authReady = Boolean(getMemberAuthOrigin());
  const registrationReady = authReady && Boolean(await getRegistrationDocuments());
  const message = status === 'link' ? 'Der Link konnte in diesem Browser nicht verwendet werden. Falls du die E-Mail-Adresse bereits bestätigt hast, versuche dich anzumelden.'
    : status === 'passwort' ? 'Dein Passwort wurde geändert. Melde dich mit dem neuen Passwort an.'
    : status === 'zugang' ? 'Die E-Mail-Adresse ist bestätigt. Falls der Zugang noch fehlt, wende dich an Runa Natura.' : null;

  return (
    <>
      {message && <p className={styles.notice} role="status">{message}</p>}
      <PasswordLogin title="Mitgliederbereich" destination={weiter === 'einladung' ? '/mitglieder/einladung' : '/mitglieder'} />
      <nav className={`${styles.members} ${styles.materialActions}`} aria-label="Weitere Möglichkeiten zur Anmeldung">
        {registrationReady && <Link href="/mitglieder/registrieren">Kostenlos registrieren</Link>}
        {authReady && <Link href="/mitglieder/passwort-vergessen">Passwort vergessen</Link>}
        <Link href="/mitglieder/einladung">Einladungscode einlösen</Link>
      </nav>
    </>
  );
}

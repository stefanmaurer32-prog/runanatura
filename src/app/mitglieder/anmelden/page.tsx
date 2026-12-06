import { getGoogleMemberAuthOrigin } from '../../../lib/runa-google-signin';
import { startGoogleMemberSignIn } from './google-actions';
import { MemberNavigation } from '../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../../lib/runa-registration';
import styles from '../members.module.css';
import { compassTransferPath, readCompassTransfer } from '../../../lib/compass-transfer';
import { discardCompassResult } from '../../natur-kompass/transfer-actions';
import PasswordLogin from '../../../components/PasswordLogin';
import { memberCourseLessonHref } from '../../../lib/course-links';
import { isLessonId } from '../../../lib/course-curriculum';
import { getRunaMember } from '../../../lib/runa-member';
import { isMaterialSlug } from '../../../lib/runa-courses';
import { sessionChangeAccountHref } from '../../../lib/session-change';

export const metadata: Metadata = { title: 'Mitgliederanmeldung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberLogin({
  searchParams
}: {
  searchParams: Promise<{ weiter?: string | string[]; status?: string | string[]; antwort?: string | string[]; kurs?: string | string[]; lektion?: string | string[] }>;
}) {
  const { weiter, status, antwort, kurs, lektion } = await searchParams;
  const courseDestination = weiter === 'lernangebot' && isMaterialSlug(kurs)
    ? isLessonId(lektion) ? memberCourseLessonHref(kurs, lektion) : `/mitglieder/kursmaterial/${kurs}` as const
    : null;
  if (courseDestination && await getRunaMember().catch(() => null)) redirect(courseDestination);

  const authReady = Boolean(getMemberAuthOrigin());
  const pending = await readCompassTransfer();
  const registrationReady = authReady && Boolean(await getRegistrationDocuments());
  const destination = weiter === 'terminwechsel' ? sessionChangeAccountHref(isLessonId(antwort) ? antwort : undefined)
    : courseDestination ?? (weiter === 'einladung' ? '/mitglieder/einladung'
      : pending || weiter === 'kompass' ? compassTransferPath : '/mitglieder');
  const message = status === 'link' ? 'Der Link konnte in diesem Browser nicht verwendet werden. Falls du die E-Mail-Adresse bereits bestätigt hast, versuche dich anzumelden.'
    : status === 'passwort' ? 'Dein Passwort wurde geändert. Melde dich mit dem neuen Passwort an.'
    : status === 'google' ? 'Die Anmeldung mit Google konnte nicht abgeschlossen werden.'
    : status === 'google-zugang' ? 'Für diese Google-Adresse ist kein Kundenkonto freigeschaltet. Verwende die E-Mail-Adresse deines Kundenkontos.'
    : status === 'zugang' ? 'Die E-Mail-Adresse ist bestätigt. Falls der Zugang noch fehlt, wende dich an Runa Natura.' : null;

  return (
    <>
      {message && <p className={styles.notice} role="status">{message}</p>}
      {pending && <section className={styles.members}>
        <p role="status" className={styles.notice}>Deine Kompass-Auswertung ist in diesem Browser vorgemerkt.</p>
        <form action={discardCompassResult}><button className={styles.secondary}>Vormerkung entfernen</button></form>
      </section>}
      <PasswordLogin title="Mitgliederbereich" destination={destination}
        introduction={courseDestination ? (isLessonId(lektion) ? 'Melde dich an, um die verlinkte Lektion zu öffnen.'
          : 'Melde dich an, um das Lernangebot zu öffnen.') : undefined} />
      {getGoogleMemberAuthOrigin() && <form action={startGoogleMemberSignIn} className={styles.members}>
        <button type="submit" className={styles.secondary}>Mit Google anmelden</button>
      </form>}
      <MemberNavigation className={`${styles.members} ${styles.materialActions}`} aria-label="Weitere Möglichkeiten zur Anmeldung">
        {registrationReady && <Link href="/mitglieder/registrieren">Kostenlos registrieren</Link>}
        {authReady && <Link href="/mitglieder/passwort-vergessen">Passwort vergessen</Link>}
        <Link href="/mitglieder/einladung">Einladungscode einlösen</Link>
      </MemberNavigation>
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { createClient } from '../../../lib/supabase/server';
import { memberLogout } from '../actions';
import styles from '../members.module.css';
import RedeemInvitation from './RedeemInvitation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Einladung einlösen | RUNA NATURA',
  robots: { index: false, follow: false },
  referrer: 'no-referrer'
};

export default async function MemberInvitationPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <section className={styles.members}>
      <Link href="/">Zur Website</Link>
      <h1>Einladung einlösen</h1>
      {user ? (
        <p>Du bist als {user.email} angemeldet. Gib den Einladungscode für diese Adresse ein.</p>
      ) : (
        <p>Gib deinen Einladungscode ein und wähle ein Passwort mit mindestens 12 Zeichen. Dein Konto verwendet die E-Mail-Adresse, für die du eingeladen wurdest.</p>
      )}
      <RedeemInvitation signedIn={Boolean(user)} />
      {user ? (
        <form className={styles.materialActions} action={memberLogout}>
          <button type="submit" className={styles.secondary}>Abmelden</button>
        </form>
      ) : (
        <p>Du hast bereits ein Konto? <Link href="/mitglieder/anmelden?weiter=einladung">Anmelden und Code einlösen</Link></p>
      )}
    </section>
  );
}

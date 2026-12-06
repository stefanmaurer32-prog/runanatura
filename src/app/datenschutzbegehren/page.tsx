import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../mitglieder/members.module.css';
import GuestPrivacyForm from './GuestPrivacyForm';

export const metadata: Metadata = { title: 'Datenschutzbegehren | RUNA NATURA' };

export default function GuestPrivacyPage() {
  return <section className={styles.members}>
    <Link href="/datenschutz">Zur Datenschutzerklärung</Link>
    <h1>Datenschutzbegehren</h1>
    <section className={styles.profile}>
      <p>Du kannst dein Begehren ohne Konto einreichen. Wähle die passende Art des Begehrens und gib eine E-Mail-Adresse an, unter der wir dich erreichen. Bitte gib hier keine Ausweisnummern oder Kopien von Identitätsnachweisen ein.</p>
      <GuestPrivacyForm />
    </section>
  </section>;
}

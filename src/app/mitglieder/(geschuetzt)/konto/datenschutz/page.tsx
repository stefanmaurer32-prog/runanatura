import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import PrivacyRequestForm from './PrivacyRequestForm';

export const metadata: Metadata = { title: 'Datenschutzbegehren | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberPrivacyRequestPage() {
  const { role } = await requireRunaMember();
  if (role !== 'member') redirect('/mitglieder/konto');

  return <section className={styles.members}>
    <Link href="/mitglieder/konto">Mein Konto</Link>
    <h1>Datenschutzbegehren</h1>
    <section className={styles.profile}>
      <p>Dein Begehren wird über die bestätigte E-Mail-Adresse deinem Konto zugeordnet.</p>
      <PrivacyRequestForm />
    </section>
  </section>;
}

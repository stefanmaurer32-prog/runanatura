import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getRunaMember } from '../../../lib/runa-member';
import { getMemberAuthOrigin, getRegistrationDocuments } from '../../../lib/runa-registration';
import styles from '../members.module.css';
import RegistrationForm from './RegistrationForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Kostenlose Registrierung | RUNA NATURA',
  robots: { index: false, follow: false },
  referrer: 'no-referrer'
};

export default async function MemberRegistration({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const origin = getMemberAuthOrigin();
  const [docs, { status }, member] = await Promise.all([
    origin ? getRegistrationDocuments() : null, searchParams, origin ? getRunaMember() : null
  ]);
  if (member) redirect('/mitglieder');

  const link = (doc: NonNullable<typeof docs>['terms']) => ({ id: doc.document_id, url: doc.version_url, version: doc.version });

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/anmelden">Zur Anmeldung</Link>
      <section className={styles.profile}>
        <h1>Kostenlos registrieren</h1>
        {docs ? (
          status === 'bestaetigen' ? (
            <p role="status">Prüfe dein E-Mail-Postfach. Wenn die Registrierung möglich war, erhältst du einen Bestätigungslink. Öffne ihn im gleichen Browser oder melde dich danach mit deinem Passwort an.</p>
          ) : (
            <RegistrationForm terms={link(docs.terms)} privacy={link(docs.privacy)} />
          )
        ) : <p>Der Mitgliederzugang ist derzeit per Einladung verfügbar.</p>}
        <p><Link href="/mitglieder/einladung">Ich habe einen Einladungscode</Link></p>
      </section>
    </section>
  );
}

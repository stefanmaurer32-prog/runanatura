import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import { requestAccountDeletion } from './deletion-actions';
import { saveProfile } from './actions';
import { profileFields, profileToday } from './profile-fields';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mein Konto | RUNA NATURA',
  robots: { index: false, follow: false }
};

const messages = new Map([
  ['gespeichert', 'Deine Angaben wurden gespeichert.'],
  ['ungueltig', 'Überprüfe die eingegebenen Angaben.'],
  ['fehler', 'Deine Angaben konnten nicht gespeichert werden.']
]);

export default async function MemberAccountPage({ searchParams }: {
  searchParams: Promise<{ meldung?: string | string[]; loeschung?: string }>;
}) {
  const { supabase, user, role } = await requireRunaMember();
  const [{ meldung, loeschung }, { data: profile, error }, closure] = await Promise.all([
    searchParams,
    supabase.from('profiles').select('first_name,last_name,phone,street,postal_code,city,country,birth_date')
      .eq('id', user.id).maybeSingle(),
    role === 'member' ? supabase.rpc('runa_own_account_closure_status') : null
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <Link href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</Link>
      <h1>Mein Konto</h1>
      <MemberNavigation aria-label="Konto und Mitgliedschaften">
        <Link href="/mitglieder/mitgliedschaften" className={memberNavigationItem}>Mitgliedschaftspakete</Link>
        <Link href="/mitglieder/bestellungen">Meine Bestellanfragen</Link>
        <Link href="/mitglieder/kontosicherheit">Kontosicherheit</Link>
        <Link href="/mitglieder/natur-kompass">Kompass</Link>
        <Link href="/mitglieder/kursmaterial">Lernwelt</Link>
      </MemberNavigation>
      <section className={styles.profile} aria-labelledby="member-profile-heading">
        <h2 id="member-profile-heading">Persönliche Angaben</h2>
        <p>Anmelde-E-Mail <strong>{user.email}</strong></p>
        {message && <p role={meldung === 'gespeichert' ? 'status' : 'alert'} className={styles.notice}>{message}</p>}
        {error || !profile ? <p role="alert">Dein Profil konnte nicht geladen werden.</p> : (
          <form action={saveProfile}>
            {profileFields.map(field => (
              <label key={field.name}>
                <span>{field.label}</span>
                <input type={field.name === 'phone' ? 'tel' : 'text'} name={field.name} maxLength={field.max}
                  autoComplete={field.autoComplete} defaultValue={profile[field.name] ?? ''} />
              </label>
            ))}
            <label>
              <span>Geburtstag (freiwillig)</span>
              <input type="date" name="birth_date" autoComplete="bday" min="0001-01-01" max={profileToday()}
                defaultValue={profile.birth_date ?? ''} />
            </label>
            <button type="submit" className={styles.primary}>Angaben speichern</button>
          </form>
        )}
      </section>
      <section className={styles.profile} aria-labelledby="member-privacy-heading">
        <h2 id="member-privacy-heading">Datenschutzbegehren</h2>
        <p>Hier kannst du Auskunft zu deinen Daten beantragen oder eine Berichtigung oder Löschung verlangen.</p>
        <Link className={memberNavigationItem}
          href={role === 'member' ? '/mitglieder/konto/datenschutz' : '/datenschutzbegehren'}>
          Datenschutzbegehren einreichen
        </Link>
      </section>
      <section className={styles.profile} aria-labelledby="member-invitations-heading">
        <h2 id="member-invitations-heading">Einladungen</h2>
        <Link href="/mitglieder/einladung">Einladungscode einlösen</Link>
      </section>
      {role === 'member' && <section className={styles.profile} aria-labelledby="member-deletion-heading">
        <h2 id="member-deletion-heading">Konto löschen</h2>
        <p>Hier kannst du die Löschung deines Kontos beantragen. Runa Natura prüft den Antrag und klärt, welche Daten weiterhin aufbewahrt werden müssen.</p>
        {closure?.error ? <p role="alert">Der Status deines Löschungsantrags konnte nicht geladen werden.</p>
          : closure?.data ? <p role="status" className={styles.notice}>
            {loeschung === 'erfasst' ? 'Dein Löschungsantrag wurde erfasst.' : 'Für dein Konto ist ein Löschungsantrag offen.'}
            {' '}Vorgang <strong>{closure.data.reference}</strong> · {closure.data.status === 'in_review' ? 'In Bearbeitung' : 'Eingegangen'}
          </p> : <>
            {loeschung === 'fehler' && <p role="alert">Der Antrag konnte nicht erfasst werden. Versuche es erneut.</p>}
            {loeschung === 'bestaetigen' && <p role="alert">Bestätige zuerst, dass du die Löschung beantragen möchtest.</p>}
            <form action={requestAccountDeletion}>
              <label>
                <span>Ich möchte die Löschung meines Kontos beantragen.</span>
                <input type="checkbox" name="confirm" value="yes" required />
              </label>
              <button type="submit" className={styles.primary}>Kontolöschung beantragen</button>
            </form>
          </>}
      </section>}
    </section>
  );
}

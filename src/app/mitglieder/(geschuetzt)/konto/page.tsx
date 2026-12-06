import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import { requestAccountDeletion } from './deletion-actions';
import { saveProfile } from './actions';
import { profileFields } from './profile-fields';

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
  searchParams: Promise<{ meldung?: string | string[]; loeschung?: string; vorgang?: string }>;
}) {
  const { supabase, user, role } = await requireRunaMember();
  const [{ meldung, loeschung, vorgang }, { data: profile, error }] = await Promise.all([
    searchParams,
    supabase.from('profiles').select('first_name,last_name,phone,street,postal_code,city,country')
      .eq('id', user.id).maybeSingle()
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <Link href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</Link>
      <h1>Mein Konto</h1>
      <MemberNavigation aria-label="Konto und Mitgliedschaften">
        <Link href="/mitglieder/mitgliedschaften" className={memberNavigationItem}>Mitgliedschaftspakete</Link>
        <Link href="/mitglieder/bestellungen">Meine Bestellanfragen</Link>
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
            <button type="submit" className={styles.primary}>Angaben speichern</button>
          </form>
        )}
      </section>
      <section className={styles.profile} aria-labelledby="member-invitations-heading">
        <h2 id="member-invitations-heading">Einladungen</h2>
        <Link href="/mitglieder/einladung">Einladungscode einlösen</Link>
      </section>
      {role === 'member' && <section className={styles.profile} aria-labelledby="member-deletion-heading">
        <h2 id="member-deletion-heading">Konto löschen</h2>
        <p>Hier kannst du die Löschung deines Kontos beantragen. Runa Natura prüft den Antrag und klärt, welche Daten weiterhin aufbewahrt werden müssen.</p>
        {loeschung === 'erfasst' && <p role="status" className={styles.notice}>
          Dein Löschungsantrag wurde erfasst{typeof vorgang === 'string' && /^[0-9]{1,19}$/.test(vorgang) ? ` (Vorgang ${vorgang})` : ''}.
        </p>}
        {loeschung === 'fehler' && <p role="alert">Der Antrag konnte nicht erfasst werden. Versuche es erneut.</p>}
        {loeschung === 'bestaetigen' && <p role="alert">Bestätige zuerst, dass du die Löschung beantragen möchtest.</p>}
        <form action={requestAccountDeletion}>
          <label>
            <span>Ich möchte die Löschung meines Kontos beantragen.</span>
            <input type="checkbox" name="confirm" value="yes" required />
          </label>
          <button type="submit" className={styles.primary}>Kontolöschung beantragen</button>
        </form>
      </section>}
    </section>
  );
}

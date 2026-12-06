import { MemberNavigation, memberNavigationItem } from '../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';

import { requireRunaMember } from '../../../lib/runa-member';
import { developmentPlanPath } from '../../../lib/runa-development-plan';
import { compassTransferPath,readCompassTransfer } from '../../../lib/compass-transfer';
import { memberLogout } from '../actions';
import styles from '../members.module.css';

export const metadata: Metadata = { title: 'Mitgliederbereich | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const { supabase, user } = await requireRunaMember();
  const [{ status },{ data:profile },pendingCompass]=await Promise.all([
    searchParams,supabase.from('profiles').select('first_name').eq('id',user.id).maybeSingle(),readCompassTransfer()
  ]);

  return (
    <section className={styles.members}>
      <h1>Mitgliederbereich</h1>
      {status === 'willkommen' && <p role="status" className={styles.notice}>Dein Zugang ist bereit. Willkommen bei Runa Natura.</p>}
      {profile?.first_name && <p>Willkommen, {profile.first_name}.</p>}
      <p><a href="/mitglieder/konto" className={memberNavigationItem}>Mein Konto</a></p>
      <div className={styles.cards}>
        <section className={styles.card}>
          <h2>Runa Natur Kompass</h2>
          <p>Fragen und Impulse zu dem, was dir gerade guttun könnte.</p>
          <MemberNavigation aria-label="Kompass und Entwicklung">
            <a href="/mitglieder/natur-kompass">Natur-Kompass starten</a>
            <a href="/mitglieder/kompass-ergebnisse">Meine Auswertungen</a>
            <a href={developmentPlanPath}>Mein Entwicklungsplan</a>
            <a href="/mitglieder/entwicklung">Meine Entwicklung</a>
            {pendingCompass&&<a href={compassTransferPath}>Vorgemerkte Auswertung übernehmen</a>}
          </MemberNavigation>
        </section>
        <section className={styles.card}>
          <h2>Audiothek</h2>
          <p>Geführte Meditationen und Hörimpulse.</p>
          <a href="/mitglieder/audiothek" className={memberNavigationItem}>Audiothek öffnen</a>
        </section>
        <section className={styles.card}>
          <h2>Runa Lernwelt</h2>
          <p>Bearbeite Lektionen und Praxisübungen in deinem Tempo.</p>
          <a href="/mitglieder/kursmaterial" className={memberNavigationItem}>Runa Lernwelt öffnen</a>
        </section>
        <section className={styles.card}>
          <h2>Community</h2>
          <p>Tausche dich in Themengruppen aus und teile deine Beobachtungen.</p>
          <a href="/mitglieder/community" className={memberNavigationItem}>Community öffnen</a>
        </section>
        <section className={styles.card}>
          <h2>Meine Buchungen</h2>
          <p>Termine und den Status deiner Buchungen ansehen.</p>
          <a href="/mitglieder/buchungen" className={memberNavigationItem}>Meine Buchungen ansehen</a>
        </section>
      </div>
      <form action={memberLogout} className={styles.materialActions}>
        <button type="submit" className={styles.secondary}>Abmelden</button>
      </form>
    </section>
  );
}

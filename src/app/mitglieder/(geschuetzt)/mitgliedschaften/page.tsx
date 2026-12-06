import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { assignmentIsCurrent, getMembershipPackages, packagePrice } from '../../../../lib/runa-memberships';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mitgliedschaftspakete | RUNA NATURA', robots: { index: false, follow: false } };

const expiryDate = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich'
});

export default async function MemberPackagesPage() {
  const member = await requireRunaMember();
  const data = await getMembershipPackages(member, member.user.id).catch(() => null);
  const now = Date.now();
  const offers = data?.packages.flatMap(item => {
    const assignment = data.assignments.find(row => row.package_id === item.id && assignmentIsCurrent(row, now));
    return item.listed || assignment ? [{ item, assignment }] : [];
  }) ?? [];

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/konto" className={memberNavigationItem}>Zu meinem Konto</Link>
      <h1>Mitgliedschaftspakete</h1>
      {!data ? <p role="alert">Die Pakete konnten nicht geladen werden.</p>
        : offers.length === 0 ? <p>Es sind derzeit keine Pakete verfügbar.</p> : (
          <ul className={styles.materialCards}>
            {offers.map(({ item, assignment }) => (
              <li key={item.id} className={styles.card}>
                <div className={styles.materialHeader}>
                  <h2>{item.name}</h2>
                  {assignment && <span className={styles.materialStatus}>Freigeschaltet</span>}
                </div>
                {item.description && <p>{item.description}</p>}
                {!assignment && <p>{packagePrice(item)}</p>}
                {assignment?.expires_at && <p>Gültig bis {expiryDate.format(new Date(assignment.expires_at))} Uhr</p>}
                {assignment ? (
                  <MemberNavigation aria-label="Inhalte der Mitgliedschaft">
                    <Link href="/mitglieder/audiothek">Zur Audiothek</Link>
                    <Link href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Runa Lernwelt</Link>
                    {item.listed && item.price_rappen > 0 && assignment.expires_at && (
                      <Link href={`/mitglieder/bestellungen/anfragen?art=package&angebot=${item.id}`}>Verlängerung anfragen</Link>
                    )}
                  </MemberNavigation>
                ) : item.price_rappen > 0 ? (
                  <Link href={`/mitglieder/bestellungen/anfragen?art=package&angebot=${item.id}`}>Paket anfragen</Link>
                ) : <Link href="/kontakt">Paket anfragen</Link>}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

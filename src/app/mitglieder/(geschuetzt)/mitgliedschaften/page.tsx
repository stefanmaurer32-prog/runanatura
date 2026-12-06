import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { assignmentIsCurrent, getMembershipPackages } from '../../../../lib/runa-memberships';
import { hasOneTimeOffer, isFreePackage, subscriptionOffers } from '../../../../lib/membership-pricing';
import { money, percentage } from '../../../../lib/membership-price-format';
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
    return item.listed || assignment ? [{ item, assignment, pricing: subscriptionOffers(item) }] : [];
  }) ?? [];

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/konto" className={memberNavigationItem}>Zu meinem Konto</Link>
      <h1>Mitgliedschaftspakete</h1>
      {!data ? <p role="alert">Die Pakete konnten nicht geladen werden.</p>
        : offers.length === 0 ? <p>Es sind derzeit keine Pakete verfügbar.</p> : (
          <ul className={styles.materialCards}>
            {offers.map(({ item, assignment, pricing }) => (
              <li key={item.id} className={styles.card}>
                <div className={styles.materialHeader}>
                  <h2>{item.name}</h2>
                  {assignment && <span className={styles.materialStatus}>Freigeschaltet</span>}
                </div>
                {item.description && <p>{item.description}</p>}
                {assignment?.expires_at && <p>Gültig bis {expiryDate.format(new Date(assignment.expires_at))} Uhr</p>}
                {assignment && <MemberNavigation aria-label="Inhalte der Mitgliedschaft">
                  <Link href="/mitglieder/audiothek">Zur Audiothek</Link>
                  <Link href="/mitglieder/kursmaterial">Zur Runa Lernwelt</Link>
                </MemberNavigation>}
                {item.listed && (!assignment || assignment.expires_at) && <>
                  {pricing.length > 0 && <ul className={styles.membershipPrices} aria-label={`Abonnements für ${item.name}`}>
                    {pricing.map(offer => <li key={offer.period} className={styles.membershipPrice} data-recommended={offer.recommended}>
                      <h3>{offer.label}</h3>
                      {offer.recommended && <span className={styles.materialStatus}>Empfohlen</span>}
                      <strong>{money(offer.price)}</strong>
                      <p>{money(offer.effectiveMonthly)} pro Monat</p>
                      {offer.savings > 0 && <p className={styles.membershipSavings}>{money(offer.savings)} sparen ({percentage(offer.savingsPercent)})</p>}
                      <Link className={memberNavigationItem}
                        href={`/mitglieder/bestellungen/anfragen?art=package&angebot=${item.id}&periode=${offer.period}`}>
                        {offer.label} {assignment ? 'verlängern' : 'anfragen'}
                      </Link>
                    </li>)}
                  </ul>}
                  {hasOneTimeOffer(item) && <p>
                    <Link className={memberNavigationItem} href={`/mitglieder/bestellungen/anfragen?art=package&angebot=${item.id}&periode=einmalig`}>
                      Einmalig {money(item.price_rappen)} anfragen
                    </Link>
                  </p>}
                  {isFreePackage(item) && !assignment && <p><Link className={memberNavigationItem} href="/kontakt">Kostenloses Paket anfragen</Link></p>}
                </>}
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

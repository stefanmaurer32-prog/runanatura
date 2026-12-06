import { MemberNavigation, memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isAudioId, isAudioUuid } from '../../../../../lib/runa-audio';
import { isMaterialSlug } from '../../../../../lib/runa-courses';
import { getDigitalOffers, orderKindLabel, orderPrice, readOrderKind } from '../../../../../lib/runa-digital-orders';
import { money } from '../../../../../lib/membership-price-format';
import { periodLabels } from '../../../../../lib/membership-pricing';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { requestOrder } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Angebot anfragen | RUNA NATURA', robots: { index: false, follow: false } };

export default async function RequestOfferPage({ searchParams }: {
  searchParams: Promise<{ art?: string | string[]; angebot?: string | string[]; meldung?: string | string[]; periode?: string | string[] }>;
}) {
  const member = await requireRunaMember();
  const { art, angebot, meldung, periode } = await searchParams;
  const kind = readOrderKind(art);
  if (!kind || typeof angebot !== 'string' || !(kind === 'package' ? isAudioUuid(angebot) : kind === 'course' ? isMaterialSlug(angebot) : isAudioId(angebot))) notFound();

  const offers = await getDigitalOffers(member, kind, angebot);
  const offer = kind === 'package'
    ? offers.find(item => item.billing_period === periode) ?? (periode === undefined && offers.length === 1 ? offers[0] : null)
    : offers[0];
  return (
    <section className={styles.members}>
      <Link href="/mitglieder/bestellungen" className={memberNavigationItem}>Zu meinen Bestellanfragen</Link>
      <h1>Angebot anfragen</h1>
      {meldung === 'preis' && <p className={styles.notice} role="status">Das Angebot hat sich geändert. Prüfe den aktuellen Preis oder wähle eine andere Abrechnungsperiode.</p>}
      {kind === 'package' && offers.length > 0 && (!offer || offers.length > 1) && <MemberNavigation aria-label="Abrechnungsperiode">
        {offers.map(option => option.billing_period && <Link key={option.billing_period}
          aria-current={option === offer ? 'page' : undefined}
          href={`?art=package&angebot=${angebot}&periode=${option.billing_period}`}>
          {periodLabels[option.billing_period]} · {money(option.price_rappen)}
        </Link>)}
      </MemberNavigation>}
      {!offer ? <p>{offers.length ? 'Wähle eine verfügbare Abrechnungsperiode.' : 'Dieses Angebot ist derzeit nicht verfügbar.'}</p> : (
        <section className={styles.profile}>
          <h2>{offer.item_title}</h2>
          <p>{orderKindLabel(kind)} · {orderPrice(offer)}</p>
          <p>Deine Anfrage ist unverbindlich. Runa Natura klärt die Zahlung separat und gibt den Zugang danach frei.</p>
          <form action={requestOrder.bind(null, crypto.randomUUID(), kind, angebot, offer.price_rappen, offer.billing_period)}>
            <button type="submit" className={styles.primary}>Unverbindlich anfragen</button>
          </form>
        </section>
      )}
    </section>
  );
}

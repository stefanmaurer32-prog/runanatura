import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isAudioId, isAudioUuid } from '../../../../../lib/runa-audio';
import { isMaterialSlug } from '../../../../../lib/runa-courses';
import { getDigitalOffer, orderKindLabel, orderPrice, readOrderKind } from '../../../../../lib/runa-digital-orders';
import { requireRunaMember } from '../../../../../lib/runa-member';
import styles from '../../../members.module.css';
import { requestOrder } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Angebot anfragen | RUNA NATURA', robots: { index: false, follow: false } };

export default async function RequestOfferPage({ searchParams }: {
  searchParams: Promise<{ art?: string | string[]; angebot?: string | string[]; meldung?: string | string[] }>;
}) {
  const member = await requireRunaMember();
  const { art, angebot, meldung } = await searchParams;
  const kind = readOrderKind(art);
  if (!kind || typeof angebot !== 'string' || !(kind === 'package' ? isAudioUuid(angebot) : kind === 'course' ? isMaterialSlug(angebot) : isAudioId(angebot))) notFound();

  const offer = await getDigitalOffer(member, kind, angebot);
  return (
    <section className={styles.members}>
      <Link href="/mitglieder/bestellungen" className={memberNavigationItem}>Zu meinen Bestellanfragen</Link>
      <h1>Angebot anfragen</h1>
      {!offer ? <p>Dieses Angebot ist derzeit nicht verfügbar.</p> : (
        <section className={styles.profile}>
          <h2>{offer.item_title}</h2>
          <p>{orderKindLabel(kind)} · {orderPrice(offer)}</p>
          {meldung === 'preis' && <p className={styles.notice} role="status">Der hinterlegte Preis hat sich geändert. Prüfe das aktuelle Angebot.</p>}
          <p>Deine Anfrage ist unverbindlich. Runa Natura klärt die Zahlung separat und gibt den Zugang danach frei.</p>
          <form action={requestOrder.bind(null, crypto.randomUUID(), kind, angebot, offer.price_rappen, offer.billing_period)}>
            <button type="submit" className={styles.primary}>Unverbindlich anfragen</button>
          </form>
        </section>
      )}
    </section>
  );
}

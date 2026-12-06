import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { listDigitalOrders, orderContentPath, orderKindLabel, orderPrice, orderStateLabel, readOrdersPage } from '../../../../lib/runa-digital-orders';
import { requireRunaMember } from '../../../../lib/runa-member';
import styles from '../../members.module.css';
import { cancelOrder } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Meine Bestellanfragen | RUNA NATURA', robots: { index: false, follow: false } };

const messages = new Map([
  ['requested', 'Deine Anfrage wurde gespeichert.'],
  ['existing', 'Für dieses Angebot liegt bereits eine Anfrage vor.'],
  ['available', 'Du hast bereits Zugang zu diesem Angebot.'],
  ['unavailable', 'Das Angebot ist derzeit nicht verfügbar.'],
  ['cancelled', 'Deine Anfrage wurde zurückgezogen.'],
  ['fehler', 'Die Änderung konnte gerade nicht bestätigt werden.']
]);

const requestedDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeZone: 'Europe/Zurich' });

export default async function MemberOrders({ searchParams }: {
  searchParams: Promise<{ meldung?: string | string[]; seite?: string | string[] }>;
}) {
  const member = await requireRunaMember();
  const { meldung, seite } = await searchParams;
  const page = readOrdersPage(seite);
  const data = await listDigitalOrders(member, { page, userId: member.user.id }).catch(() => null);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;
  return (
    <section className={styles.members}>
      <Link href="/mitglieder/konto" className={memberNavigationItem}>Zu meinem Konto</Link>
      <h1>Meine Bestellanfragen</h1>
      {message && <p className={styles.notice} role="status">{message}</p>}
      {!data ? <p role="alert">Deine Anfragen konnten nicht geladen werden.</p>
        : data.rows.length === 0 ? <p>Hier sind keine Bestellanfragen vorhanden.</p> : (
          <ul className={styles.materialCards}>
            {data.rows.map(item => (
              <li className={styles.card} key={item.id}>
                <div className={styles.materialHeader}><h2>{item.item_title}</h2><span className={styles.materialStatus}>{orderStateLabel[item.state]}</span></div>
                <p>{orderKindLabel(item.item_kind)} · {orderPrice(item)} · {requestedDate.format(new Date(item.requested_at))}</p>
                {item.state === 'requested' && <form action={cancelOrder.bind(null,item.id)}>
                  <button type="submit" className={styles.secondary}>Anfrage zurückziehen</button>
                </form>}
                {item.state === 'completed' && <Link href={orderContentPath(item)}>Zum freigeschalteten Inhalt</Link>}
              </li>
            ))}
          </ul>
        )}
      {data && (page > 1 || page < data.pages) && <MemberNavigation aria-label="Seiten">
        {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
        {page < data.pages && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
      </MemberNavigation>}
    </section>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../lib/runa-audio';
import { listDigitalOrders, orderKindLabel, orderPrice, orderStateLabel, readOrdersPage } from '../../../lib/runa-digital-orders';
import styles from '../../mitglieder/members.module.css';
import { manageOrder } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Bestellanfragen | RUNA NATURA', robots: { index: false, follow: false } };

const messages = new Map([
  ['completed', 'Die Zahlung wurde erfasst und der Zugang freigeschaltet.'],
  ['cancelled', 'Die Anfrage wurde geschlossen.'],
  ['conflict', 'Diese Anfrage wurde bereits bearbeitet.'],
  ['bestaetigung', 'Erfasse die Zahlungsreferenz und bestätige den Zahlungseingang.'],
  ['offer-unavailable', 'Das Angebot ist derzeit nicht verfügbar. Prüfe es vor der Freischaltung.'],
  ['member-unavailable', 'Das Mitgliedskonto ist derzeit nicht für eine Freischaltung verfügbar.'],
  ['fehler', 'Die Änderung konnte nicht bestätigt werden.']
]);

const requestedDate = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich' });

export default async function AdminOrders({ searchParams }: {
  searchParams: Promise<{ ansicht?: string | string[]; meldung?: string | string[]; seite?: string | string[] }>;
}) {
  const admin = await requireAudioAdmin();
  const { ansicht, meldung, seite } = await searchParams;
  const view = ansicht === 'alle' ? 'alle' : 'offen';
  const page = readOrdersPage(seite);
  const data = await listDigitalOrders(admin, { state: view === 'offen' ? 'requested' : undefined, page }).catch(() => null);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;
  const pageHref = (n: number) => `?ansicht=${view}&seite=${n}`;
  return (
    <section className={styles.members}>
      <Link href="/admin">Administration</Link>
      <h1>Bestellanfragen</h1>
      <p>Bestätige den Zahlungseingang erst, wenn die Zahlung eingetroffen ist.</p>
      <p><Link href="/admin/bestellungen/auswertung">Bestellauswertung öffnen</Link></p>
      {message && <p className={styles.notice} role="status">{message}</p>}
      <nav className={styles.audioAdminTabs} aria-label="Bestellansicht">
        <Link aria-current={view === 'offen' ? 'page' : undefined} href="?ansicht=offen">Offene Anfragen</Link>
        <Link aria-current={view === 'alle' ? 'page' : undefined} href="?ansicht=alle">Alle Anfragen</Link>
      </nav>
      {!data ? <p role="alert">Die Anfragen konnten nicht geladen werden.</p>
        : data.rows.length === 0 ? <p>Es gibt in dieser Ansicht keine Anfragen.</p> : (
          <ul className={styles.materialCards}>
            {data.rows.map(item => (
              <li className={styles.card} key={item.id} id={`bestellung-${item.id}`}>
                <div className={styles.materialHeader}>
                  <h2>{item.item_title}</h2><span className={styles.materialStatus}>{orderStateLabel[item.state]}</span>
                </div>
                <p>{orderKindLabel(item.item_kind)} · {orderPrice(item)} · {requestedDate.format(new Date(item.requested_at))}</p>
                <p>{item.customer_email}</p>
                <p><Link href={`/admin/bestellungen/vorschau/${item.id}?ansicht=${view}&seite=${page}`}>E-Mail-Vorschau</Link></p>
                {item.state === 'requested' ? (
                  <details className={styles.savedPreview}>
                    <summary>Anfrage bearbeiten</summary>
                    <div className={styles.profile}>
                      <form action={manageOrder.bind(null, item.id)}>
                        <label>Zahlungsreferenz<input name="reference" maxLength={120} required /></label>
                        <label className={styles.memberConsent}>
                          <input type="checkbox" name="paid" required />
                          <span>Der angezeigte Betrag ist eingegangen.</span>
                        </label>
                        <button name="operation" value="complete" type="submit" className={styles.primary}>Zahlung erfassen und Zugang freischalten</button>
                      </form>
                      <form action={manageOrder.bind(null,item.id)}>
                        <button name="operation" value="cancel" type="submit" className={styles.secondary}>Anfrage schliessen</button>
                      </form>
                    </div>
                  </details>
                ) : item.payment_reference && <p>Zahlungsreferenz {item.payment_reference}</p>}
              </li>
            ))}
          </ul>
        )}
      {data && (page > 1 || page < data.pages) && <nav className={styles.materialActions} aria-label="Seiten">
        {page > 1 && <Link href={pageHref(page - 1)}>Vorherige Seite</Link>}
        {page < data.pages && <Link href={pageHref(page + 1)}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}

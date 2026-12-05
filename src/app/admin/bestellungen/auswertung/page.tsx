import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../../lib/runa-audio';
import { getDigitalOrderSales, readDigitalOrderSalesPeriod } from '../../../../lib/runa-digital-order-sales';
import styles from '../../../mitglieder/members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Bestellauswertung | RUNA NATURA',
  robots: { index: false, follow: false }
};

const money = new Intl.NumberFormat('de-CH', { style: 'currency', currency: 'CHF' });
const formatAmount = (rappen: number) => money.format(rappen / 100);

export default async function AdminOrderSalesPage({ searchParams }: {
  searchParams: Promise<{ von?: string | string[]; bis?: string | string[] }>;
}) {
  const admin = await requireAudioAdmin();
  const { von, bis } = await searchParams;
  const { fields, period, today } = readDigitalOrderSalesPeriod(von, bis);
  const summary = period ? await getDigitalOrderSales(admin, period).catch(() => null) : null;

  return <section className={styles.members}>
    <Link href="/admin/bestellungen">Zurück zu den Bestellanfragen</Link>
    <h1>Bestellauswertung</h1>
    <p>Die Auswertung zählt Anfragen nach dem Datum, an dem der Zahlungseingang bestätigt wurde. Die Tage gelten in Schweizer Zeit.</p>
    <section className={styles.profile} aria-label="Zeitraum auswählen">
      <form method="get" action="/admin/bestellungen/auswertung">
        <div className={styles.materialActions}>
          <label>Von<input type="date" name="von" min="1900-01-01" max={today} defaultValue={fields.from} required /></label>
          <label>Bis<input type="date" name="bis" min="1900-01-01" max={today} defaultValue={fields.to} required /></label>
        </div>
        <div className={styles.materialActions}>
          <button className={styles.secondary} type="submit">Auswerten</button>
          {(von !== undefined || bis !== undefined) && <Link href="/admin/bestellungen/auswertung">Letzte 30 Tage</Link>}
        </div>
      </form>
    </section>
    {!period ? <p role="alert">Wähle ein gültiges Start- und Enddatum bis heute.</p>
      : !summary ? <p role="alert">Die Bestellauswertung konnte gerade nicht geladen werden.</p>
      : <section className={styles.view} aria-labelledby="order-sales-summary">
        <h2 id="order-sales-summary">Erfasste Zahlungseingänge</h2>
        {summary.total.count === 0 ? <p>In diesem Zeitraum sind keine Zahlungseingänge bestätigt.</p> : (
          <table className={styles.courseTable}>
            <thead><tr><th scope="col">Angebotsart</th><th scope="col">Anzahl</th><th scope="col">Betrag</th></tr></thead>
            <tbody>
              {summary.rows.map(row => <tr key={row.kind}>
                <th scope="row">{row.label}</th><td>{row.count}</td><td>{formatAmount(row.amountRappen)}</td>
              </tr>)}
            </tbody>
            <tfoot><tr><th scope="row">Gesamt</th><td>{summary.total.count}</td><td>{formatAmount(summary.total.amountRappen)}</td></tr></tfoot>
          </table>
        )}
      </section>}
  </section>;
}

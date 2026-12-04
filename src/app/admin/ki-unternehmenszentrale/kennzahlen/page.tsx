import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { businessOverviewPath, businessPeriod, businessPeriods, readBusinessActivity, readBusinessOverview } from '../../../../lib/ai-hub/business-overview';
import { hubPath } from '../../../../lib/ai-hub/config';
import { businessAnalystPath } from '../../../../lib/ai-hub/business-analyst';
import { formatSwissInteger } from '../../../../lib/format-swiss-integer';
import styles from '../../../mitglieder/members.module.css';
import hub from '../hub.module.css';
import local from './kennzahlen.module.css';
import BusinessActivity from './BusinessActivity';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kennzahlen | RUNA NATURA', robots: { index: false, follow: false }, referrer: 'no-referrer' };

const chf = new Intl.NumberFormat('de-CH',{style:'currency',currency:'CHF'});
const timestamp = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});
const monthLabel = new Intl.DateTimeFormat('de-CH',{month:'short',year:'numeric',timeZone:'UTC'});
const monthName = (start: string) => monthLabel.format(new Date(start+'T00:00:00Z'));
const amount = (rappen: number) => chf.format(rappen/100);
const count = formatSwissInteger;

export default async function BusinessOverviewPage({searchParams}: {searchParams:Promise<{monate?:string|string[]}>}) {
  const admin = await requireAdminSectionUser();
  const {monate} = await searchParams;
  const period = businessPeriod(monate);
  const [overview,activity] = await Promise.all([
    readBusinessOverview(admin,period).catch(()=>null),
    readBusinessActivity(admin,period).catch(()=>null)
  ]);
  const current = overview?.months.at(-1);
  const highest = Math.max(0,...(overview?.months.map(month=>month.confirmed_rappen) ?? []));

  return <section className={`${styles.members} ${hub.hub}`}>
    <Link href={hubPath}>Zur KI-Unternehmenszentrale</Link>
    <h1>Kennzahlen</h1>
    <Link href={businessAnalystPath}>Zur Kennzahlenanalyse</Link>
    {overview && <p className={local.timestamp}>Stand <time dateTime={overview.snapshot_at}>{timestamp.format(new Date(overview.snapshot_at))}</time> · Schweizer Zeit</p>}
    <nav className={local.periods} aria-label="Zeitraum für den Monatsverlauf">
      {businessPeriods.map(value=><Link href={businessOverviewPath+'?monate='+value} aria-current={value===period?'page':undefined} key={value}>
        {value} Monate
      </Link>)}
    </nav>
    {!overview || !current ? <p role="alert">Die Kennzahlen konnten gerade nicht geladen werden. Lade die Seite erneut.</p> : <>
      <div className={local.cards}>
        <section className={styles.card} aria-labelledby="orders-title">
          <h2 id="orders-title">Digitale Bestellungen</h2>
          <p className={local.value}>{amount(current.confirmed_rappen)}</p>
          <p>Im laufenden Monat als bezahlt bestätigt</p>
          <p><strong>{count(current.confirmed_orders)}</strong> bestätigte Bestellungen · <strong>{count(overview.open_orders)}</strong> offene Anfragen gesamt</p>
          <Link href="/admin/bestellungen">Bestellanfragen ansehen</Link>
        </section>
        <section className={styles.card} aria-labelledby="bookings-title">
          <h2 id="bookings-title">Buchungen</h2>
          <p className={local.value}>{count(current.received_bookings)}</p>
          <p>Im laufenden Monat erfasst</p>
          <p>Nächste 30 Tage · <strong>{count(overview.upcoming_sessions)}</strong> geplante Termine · <strong>{count(overview.upcoming_bookings)}</strong> bestätigte Buchungen</p>
          <Link href="/admin/buchungen">Kalender öffnen</Link>
        </section>
        <section className={styles.card} aria-labelledby="members-title">
          <h2 id="members-title">Mitglieder</h2>
          <p className={local.value}>{count(overview.member_accounts)}</p>
          <p>Bestätigte Mitgliederkonten</p>
          <p>Davon <strong>{count(overview.package_members)}</strong> mit mindestens einem aktuell gültigen Paket</p>
          <Link href="/admin/mitgliedschaften">Mitgliedschaftspakete ansehen</Link>
        </section>
        <section className={styles.card} aria-labelledby="models-title">
          <h2 id="models-title">KI-Modellaufrufe</h2>
          <p className={local.value}>{count(current.model_calls)}</p>
          <p>Im laufenden Monat protokolliert</p>
          <p>Davon <strong>{count(overview.failed_model_calls)}</strong> fehlgeschlagen</p>
          <Link href={hubPath+'#verlauf'}>Aktivitätsprotokoll ansehen</Link>
        </section>
      </div>
      <section className={styles.view} aria-labelledby="trend-title">
        <h2 id="trend-title">Monatsverlauf</h2>
        <p>Der aktuelle Monat umfasst die Werte bis zum angezeigten Zeitpunkt.</p>
        <h3>Bestätigte digitale Zahlungen</h3>
        {highest > 0 ? <ul className={local.bars} aria-label="Bestätigte digitale Zahlungen pro Monat">
          {overview.months.map(month=><li key={month.month}>
            <time dateTime={month.month}>{monthName(month.month)}</time>
            <span className={local.track} aria-hidden="true"><span style={{width:(month.confirmed_rappen/highest*100)+'%'}}/></span>
            <span>{amount(month.confirmed_rappen)}</span>
          </li>)}
        </ul> : <p>In diesem Zeitraum gibt es keine als bezahlt bestätigten digitalen Bestellungen.</p>}
        <div className={local.tableWrap} tabIndex={0} role="region" aria-label="Monatliche Kennzahlen als Tabelle">
          <table className={local.table}>
            <thead><tr><th scope="col">Monat</th><th scope="col">Bestellanfragen</th><th scope="col">Bestätigte Bestellungen</th>
              <th scope="col">Bestätigter Betrag</th><th scope="col">Buchungen</th><th scope="col">Modellaufrufe</th></tr></thead>
            <tbody>{overview.months.map(month=><tr key={month.month}>
              <th scope="row"><time dateTime={month.month}>{monthName(month.month)}</time></th>
              <td>{count(month.order_requests)}</td><td>{count(month.confirmed_orders)}</td><td>{amount(month.confirmed_rappen)}</td>
              <td>{count(month.received_bookings)}</td><td>{count(month.model_calls)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className={local.method}>Der bestätigte Betrag summiert digitale Bestellungen, die als bezahlt bestätigt wurden, nach Bestätigungsdatum. Buchungen werden nach Erfassungsdatum gezählt. Testbuchungen sind von den Buchungskennzahlen ausgeschlossen.</p>
      </section>
    </>}
    <BusinessActivity activity={activity}/>
  </section>;
}

import Link from 'next/link';
import type { BusinessActivity as Activity } from '../../../../lib/ai-hub/business-overview';
import { formatSwissInteger as count } from '../../../../lib/format-swiss-integer';
import styles from '../../../mitglieder/members.module.css';
import local from './kennzahlen.module.css';

const timestamp = new Intl.DateTimeFormat('de-CH',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Zurich'});
const monthLabel = new Intl.DateTimeFormat('de-CH',{month:'short',year:'numeric',timeZone:'UTC'});

export default function BusinessActivity({activity}: {activity: Activity|null}) {
  return <section className={styles.view} aria-labelledby="activity-title">
    <h2 id="activity-title">Lernwelt, Audiothek, Community und Workshops</h2>
    {!activity ? <p role="alert">Die Kennzahlen für Lernwelt, Audiothek, Community und Workshops konnten gerade nicht geladen werden.</p> : <>
      <p className={local.timestamp}>Stand <time dateTime={activity.snapshot_at}>{timestamp.format(new Date(activity.snapshot_at))}</time> · Schweizer Zeit</p>
      <div className={local.cards}>
        <section className={styles.card} aria-labelledby="learning-title">
          <h3 id="learning-title">Runa Lernwelt</h3>
          <p><strong>{count(activity.published_courses)}</strong> veröffentlichte Kurse</p>
          <p><strong>{count(activity.published_workbooks)}</strong> veröffentlichte Arbeitsbücher</p>
          <p><strong>{count(activity.published_learning_materials)}</strong> veröffentlichte Lernmaterialien</p>
          <p><strong>{count(activity.members_with_progress)}</strong> Mitglieder mit gespeichertem Fortschritt in einer aktuell veröffentlichten Fassung</p>
          <Link href="/admin/kursmaterial">Lernwelt verwalten</Link>
        </section>
        <section className={styles.card} aria-labelledby="audio-title">
          <h3 id="audio-title">Audiothek</h3>
          <p><strong>{count(activity.published_audio)}</strong> veröffentlichte Meditationen</p>
          <p><strong>{count(activity.scheduled_audio)}</strong> geplante Veröffentlichungen</p>
          <Link href="/admin/audio">Meditationen verwalten</Link>
        </section>
      </div>
      <h3>Community-Aktivität</h3>
      <p>Aktuell sichtbare Beiträge und Antworten nach Erstellungsmonat. Der laufende Monat ist ein Zwischenstand.</p>
      <div className={local.tableWrap} tabIndex={0} role="region" aria-label="Monatliche Community-Aktivität als Tabelle">
        <table className={local.table}>
          <thead><tr><th scope="col">Monat</th><th scope="col">Beiträge</th><th scope="col">Antworten</th></tr></thead>
          <tbody>{activity.months.map(month=><tr key={month.month}>
            <th scope="row"><time dateTime={month.month}>{monthLabel.format(new Date(month.month+'T00:00:00Z'))}</time></th>
            <td>{count(month.community_posts)}</td><td>{count(month.community_replies)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p><Link href="/admin/community">Community verwalten</Link></p>
      <h3>Workshop-Teilnahmen</h3>
      <p>Buchungen mit bestätigter Teilnahme nach Abschlussmonat des Workshops.</p>
      <div className={local.tableWrap} tabIndex={0} role="region" aria-label="Monatliche Workshop-Teilnahmen als Tabelle">
        <table className={local.table}>
          <thead><tr><th scope="col">Monat</th><th scope="col">Bestätigte Buchungen</th></tr></thead>
          <tbody>{activity.months.map(month=><tr key={month.month}>
            <th scope="row"><time dateTime={month.month}>{monthLabel.format(new Date(month.month+'T00:00:00Z'))}</time></th>
            <td>{count(month.confirmed_workshop_bookings)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p><Link href="/admin/buchungen">Workshop-Teilnahmen verwalten</Link></p>
    </>}
  </section>;
}

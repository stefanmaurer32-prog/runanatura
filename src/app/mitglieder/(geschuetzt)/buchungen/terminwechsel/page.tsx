import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { getRunaMember } from '../../../../../lib/runa-member';
import { sessionChangeAccountPath, sessionChangeStates, type MemberSessionChange } from '../../../../../lib/session-change';
import { formatCalendarTimestamp } from '../../../../../lib/zurich-calendar';
import styles from '../../../members.module.css';
import { answerCourseChange } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Terminänderungen | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['accepted', 'Du hast den neuen Termin bestätigt.'],
  ['requested', 'Dein Wunschtermin ist erfasst. Sobald Runa Natura ihn bestätigt, siehst du die Umbuchung in deinem Konto.'],
  ['changed', 'Die Buchung oder der Termin haben sich geändert. Prüfe bitte den aktuellen Stand.'],
  ['ineligible', 'Für diese Buchung ist aktuell keine Rückmeldung möglich.'],
  ['option_unavailable', 'Dieser Alternativtermin hat für deine Buchung nicht mehr genügend freie Plätze.'],
  ['invalid', 'Wähle einen Alternativtermin oder bestätige den neuen Termin.'],
  ['unavailable', 'Deine Rückmeldung konnte gerade nicht gespeichert werden.']
]);

export default async function MemberSessionChangesPage({ searchParams }: {
  searchParams: Promise<{ antwort?: string; meldung?: string }>;
}) {
  const [{ antwort, meldung }, member] = await Promise.all([searchParams, getRunaMember()]);
  if (antwort !== undefined && !isLessonId(antwort)) notFound();
  if (!member) redirect(`/mitglieder/anmelden?weiter=terminwechsel${antwort ? `&antwort=${antwort}` : ''}`);
  const { data, error } = await member.supabase.rpc('runa_read_member_session_changes', { p_response: antwort ?? null });
  const items = !error && Array.isArray(data) ? data as MemberSessionChange[] : null;
  if (antwort && items?.length === 0) notFound();
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <Link href="/mitglieder/buchungen" className={memberNavigationItem}>Zu meinen Buchungen</Link>
      <h1>Terminänderungen</h1>
      {antwort && <p><Link href={sessionChangeAccountPath} className={memberNavigationItem}>Alle Terminänderungen</Link></p>}
      {notice && <p className={styles.notice} role={meldung === 'accepted' || meldung === 'requested' ? 'status' : 'alert'}>{notice}</p>}
      {!items ? <p role="alert">Die Terminänderungen konnten gerade nicht geladen werden.</p>
        : items.length === 0 ? <p>Für deine Buchungen sind keine Terminverschiebungen erfasst.</p>
        : <ul className={styles.materialCards}>
          {items.map(item => <li className={styles.card} key={item.id}>
            <h2>{item.title}</h2>
            <p>Buchung {item.booking_number} · {sessionChangeStates[item.state]}</p>
            <p>Bisher {formatCalendarTimestamp(item.previous_start)} · neu {formatCalendarTimestamp(item.new_start)}{item.location && ` · ${item.location}`}</p>
            {item.option_start && <p>{item.state === 'transferred' ? 'Neuer gebuchter Termin' : 'Gewählter Wunschtermin'} · {formatCalendarTimestamp(item.option_start)}</p>}
            {item.can_respond && <form action={answerCourseChange.bind(null, item.id, item.revision)}>
              {item.options.length > 0 ? (
                <p><label>Alternativtermin <select name="option" defaultValue="">
                  <option value="">Bitte wählen</option>
                  {item.options.map(option => <option value={option.id} key={option.id}>
                    {formatCalendarTimestamp(option.starts_at)}{option.location && ` · ${option.location}`}
                  </option>)}
                </select></label></p>
              ) : <p>Aktuell sind keine weiteren Termine mit genügend freien Plätzen verfügbar.</p>}
              <div className={styles.materialActions}>
                <button className={styles.secondary} name="action" value="accept">Neuen Termin bestätigen</button>
                {item.options.length > 0 && <button className={styles.secondary} name="action" value="alternative">Alternativtermin auswählen</button>}
              </div>
            </form>}
          </li>)}
        </ul>}
    </section>
  );
}

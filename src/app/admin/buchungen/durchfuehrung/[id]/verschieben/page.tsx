import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { sessionChangeEmailQueuePath } from '../../../../../../lib/email-test-queue';
import { sessionChangeStates, type AdminSessionChange } from '../../../../../../lib/session-change';
import { formatCalendarTimestamp } from '../../../../../../lib/zurich-calendar';
import styles from '../../../../admin-sections.module.css';
import { moveCourseSession, transferCourseBooking } from '../../actions';
import { checkSessionChangeEmailTests } from '../../../../e-mail/testwarteschlange/actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Termin verschieben | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['saved', 'Der Termin wurde verschoben. Die Rückmeldungen sind jetzt im Kundenkonto verfügbar.'],
  ['transferred', 'Die Buchung wurde auf den gewählten Alternativtermin umgebucht.'],
  ['changed', 'Termin oder Rückmeldung haben sich geändert. Prüfe den aktuellen Stand.'],
  ['conflict', 'Für dieses Angebot ist zu diesem Zeitpunkt bereits ein Termin geplant.'],
  ['invalid', 'Wähle ein gültiges künftiges Datum mit Uhrzeit und bestätige die Terminverschiebung.'],
  ['ineligible', 'Der Vorgang ist für diesen Termin oder diese Buchung nicht mehr verfügbar.'],
  ['option_unavailable', 'Der Alternativtermin ist nicht mehr verfügbar oder hat zu wenige freie Plätze.'],
  ['unavailable', 'Die Änderung konnte gerade nicht gespeichert werden.']
]);

export default async function MoveCoursePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meldung?: string; seite?: string }>;
}) {
  const [{ id }, { meldung, seite }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('runa_read_admin_session_change', { p_session: id, p_offset: (page - 1) * 24 });
  const item = error ? null : data as AdminSessionChange | null;
  if (!error && !item) notFound();
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return (
    <section className={styles.page}>
      <Link href={`/admin/buchungen/durchfuehrung/${id}`}>Zurück zum Durchführungsentscheid</Link>
      <h1>Termin verschieben</h1>
      {notice && <p role={meldung === 'saved' || meldung === 'transferred' ? 'status' : 'alert'}>{notice}</p>}
      {item ? <>
        <div className={styles.card}>
          <h2>{item.title}</h2>
          <p>Aktuell geplant am {formatCalendarTimestamp(item.starts_at)} · Ende {formatCalendarTimestamp(item.ends_at)}</p>
          {item.can_move ? <form action={moveCourseSession.bind(null, id, item.version)}>
            <p><label>Neuer Beginn in Schweizer Zeit <input type="datetime-local" name="startsAt" required /></label></p>
            <p>Die Dauer und die zeitlichen Abstände der Buchungsfristen werden übernommen.</p>
            <p><label><input type="checkbox" required name="confirm" /> Ich möchte diesen Termin verschieben.</label></p>
            <div className={styles.attendanceActions}><button type="submit">Termin verschieben</button></div>
          </form> : <p>Für einen bevorstehenden, geplanten Termin ist eine Verschiebung möglich.</p>}
        </div>
        {item.change && <div className={`${styles.card} ${styles.week}`}>
          <h2>Rückmeldungen zur letzten Verschiebung</h2>
          <p>Vorher {formatCalendarTimestamp(item.change.previous_start)} · neu {formatCalendarTimestamp(item.change.new_start)}</p>
          {!item.change.current && <p role="status">Der Termin wurde seit dieser Verschiebung nochmals geändert.</p>}
          {item.responses.length > 0 && <div className={styles.attendanceActions}>
            <form action={checkSessionChangeEmailTests.bind(null, id, page)}>
              <button type="submit">E-Mails dieser Seite im Test prüfen</button>
            </form>
            <Link href={sessionChangeEmailQueuePath}>Terminverschiebungen in der Testwarteschlange</Link>
          </div>}
          {item.responses.length === 0 ? <p>Für diese Verschiebung sind hier keine bestätigten Buchungen erfasst.</p> : (
            <ul className={styles.bookingList}>
              {item.responses.slice(0, 24).map(response => <li key={response.id}>
                <strong>Buchung {response.booking_number}</strong>
                <p>{sessionChangeStates[response.state]}{response.option_start && ` · ${formatCalendarTimestamp(response.option_start)}`}</p>
                {!response.has_account && <p>Für diese Buchung ist eine persönliche Rückmeldung vorgesehen.</p>}
                <div className={styles.attendanceActions}>
                  <Link href={`/admin/buchungen/durchfuehrung/${id}/verschieben/${response.id}`}>E-Mail-Vorschau öffnen</Link>
                  {item.change?.current && response.state === 'alternative_requested' && (
                    <form action={transferCourseBooking.bind(null, id, response.id, response.revision)}>
                      <button type="submit">Alternativtermin übernehmen</button>
                    </form>
                  )}
                </div>
              </li>)}
            </ul>
          )}
          {(page > 1 || item.responses.length > 24) && <nav className={styles.weekLinks} aria-label="Buchungsseiten">
            {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
            {item.responses.length > 24 && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
          </nav>}
        </div>}
      </> : <p role="alert">Der Termin konnte gerade nicht geladen werden.</p>}
    </section>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../lib/zurich-calendar';
import styles from '../admin-sections.module.css';
import { setWorkshopAttendance } from './actions';

export const metadata: Metadata = { title: 'Kalender & Buchungen | RUNA NATURA', robots: { index: false, follow: false } };

const sessionStatuses = new Map([['scheduled', 'Geplant'], ['draft', 'Entwurf'], ['cancelled', 'Abgesagt'], ['completed', 'Abgeschlossen']]);
const bookingStatuses = new Map([['confirmed', 'Bestätigt'], ['waitlisted', 'Warteliste'], ['cancelled', 'Storniert'], ['pending', 'Offen'], ['reserved', 'Reserviert'], ['completed','Abgeschlossen'], ['no_show','Nicht teilgenommen']]);

const notices = new Map([
  ['confirmed','Die Workshop-Teilnahme wurde bestätigt.'],
  ['removed','Die Teilnahmebestätigung wurde zurückgenommen.'],
  ['changed','Der Eintrag wurde inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['ineligible','Für diese Buchung kann aktuell keine Workshop-Teilnahme bestätigt werden.'],
  ['invalid','Die Teilnahmebestätigung konnte nicht verarbeitet werden.'],
  ['unavailable','Die Teilnahmebestätigung konnte gerade nicht gespeichert werden.']
]);
type Attendance = {booking_id:string;eligible:boolean;confirmed:boolean;present:boolean;revision:number};

type AdminUser = Awaited<ReturnType<typeof requireAdminSectionUser>>;

async function readCalendar({ supabase }: AdminUser, week: ReturnType<typeof getCalendarWeek>) {
  const { data: sessions, count, error } = await supabase.from('offer_sessions')
    .select('id,offer_id,starts_at,ends_at,location,status', { count: 'exact' })
    .lt('starts_at', week.to).gt('ends_at', week.from).order('starts_at').order('id');
  if (error) throw error;
  if (!sessions.length) return {days:[],truncated:false,attendanceError:false};

  const [offers, bookings] = await Promise.all([
    supabase.from('offers').select('id,title').in('id', [...new Set(sessions.map(session => session.offer_id))]),
    supabase.from('bookings').select('id,session_id,booking_number,first_name,last_name,participants,status,is_test_booking', { count: 'exact' })
      .in('session_id', sessions.map(session => session.id)).order('booking_number')
  ]);
  if (offers.error || bookings.error) throw offers.error ?? bookings.error;

  const attendanceResult = bookings.data.length
    ? await supabase.rpc('runa_workshop_attendance_for_admin',{p_booking_ids:bookings.data.map(booking=>booking.id)})
    : null;
  const records = (attendanceResult?.data??[]) as Attendance[];
  const attendance = new Map(records.map(row=>[row.booking_id,row]));
  const names = new Map(offers.data.map(offer => [offer.id, offer.title]));
  const bySession = new Map<string, typeof bookings.data>();
  for (const booking of bookings.data) {
    const records = bySession.get(booking.session_id) ?? [];
    records.push(booking);
    bySession.set(booking.session_id, records);
  }

  const scheduled = sessions.map(session=>({
    ...session,title:names.get(session.offer_id),
    bookings:(bySession.get(session.id)??[]).map(booking=>({...booking,attendance:attendance.get(booking.id)}))
  }));
  const byDay = new Map<string, typeof scheduled>();
  for (const session of scheduled) {
    const date = calendarDateKey(session.starts_at);
    const day = date < week.monday ? week.monday : date;
    const records = byDay.get(day) ?? [];
    records.push(session);
    byDay.set(day, records);
  }
  return { days:[...byDay],truncated:(count??0)>sessions.length||(bookings.count??0)>bookings.data.length,attendanceError:!!attendanceResult?.error };
}

export default async function AdminBookingCalendar({ searchParams }: { searchParams: Promise<{ woche?: string | string[]; meldung?:string }> }) {
  const admin = await requireAdminSectionUser();
  const {woche,meldung} = await searchParams;
  const notice = typeof meldung==='string' ? notices.get(meldung) : undefined;
  const week = getCalendarWeek(woche);
  const calendar = await readCalendar(admin, week).catch(error => {
    console.error('[RUNA NATURA] Buchungskalender konnte nicht geladen werden', error);
    return null;
  });

  return (
    <section className={styles.page}>
      <h1>Kalender & Buchungen</h1>
      <p><Link href="/admin/buchungen/durchfuehrung">Kursdurchführung prüfen</Link></p>
      <nav className={styles.weekLinks} aria-label="Kalenderwoche auswählen">
        <Link href={`/admin/buchungen?woche=${week.previous}`}>Vorige Woche</Link>
        <Link href="/admin/buchungen">Diese Woche</Link>
        <Link href={`/admin/buchungen?woche=${week.next}`}>Nächste Woche</Link>
      </nav>
      <h2>{week.label}</h2>
      {notice&&<p role="status">{notice}</p>}
      <p>Online-Buchungen {process.env.BOOKING_ENABLED === 'true' ? 'aktiv' : 'deaktiviert'}</p>
      {calendar === null ? <p role="alert">Termine und Buchungen konnten nicht geladen werden.</p> : (
        <div className={styles.week}>
          {calendar.days.length === 0 && <p>Für diese Woche sind keine Termine eingetragen.</p>}
          {calendar.attendanceError && <p role="alert">Die Workshop-Teilnahmen konnten gerade nicht geladen werden.</p>}
          {calendar.truncated && <p role="status">Für diese Woche können nicht alle Einträge angezeigt werden.</p>}
          {calendar.days.map(([day, sessions]) => (
            <section className={styles.card} key={day} aria-labelledby={`calendar-${day}`}>
              <h2 id={`calendar-${day}`}>{formatCalendarDay(day)}</h2>
              {sessions.map(session => (
                <article className={styles.session} key={session.id} id={`termin-${session.id}`}>
                  <h3>{session.title ?? 'Termin'}</h3>
                  <p>{formatCalendarSessionTime(session.starts_at, session.ends_at)}{session.location ? ` · ${session.location}` : ''}</p>
                  <span className={styles.status}>{sessionStatuses.get(session.status) ?? session.status}</span>
                  {(session.status === 'scheduled' || session.status === 'cancelled') && (
                    <p><Link href={`/admin/buchungen/durchfuehrung/${session.id}/absage`}>Auswirkungen einer Absage prüfen</Link></p>
                  )}
                  {session.status === 'scheduled' && (
                    <p><Link href={`/admin/buchungen/warteliste/${session.id}`}>Nachrückvorschau öffnen</Link></p>
                  )}
                  {session.bookings.length > 0 && (session.status === 'scheduled' || session.status === 'cancelled') && (
                    <p><Link href={`/admin/buchungen/rueckerstattungen/${session.id}`}>Rückerstattungen prüfen</Link></p>
                  )}
                  {session.bookings.length === 0 ? <p>Keine Buchungen angezeigt.</p> : (
                    <ul className={styles.bookingList} aria-label="Buchungen">
                      {session.bookings.map(booking => (
                        <li key={booking.id} id={'buchung-'+booking.id}>
                          {[booking.first_name, booking.last_name].filter(Boolean).join(' ') || `Buchung ${booking.booking_number ?? ''}`.trim()}
                          {' · '}{booking.participants} {booking.participants === 1 ? 'Person' : 'Personen'}
                          {' · '}{bookingStatuses.get(booking.status) ?? booking.status}
                          {booking.is_test_booking && ' · Testbuchung'}
                          <div><Link href={`/admin/e-mail/vorschau/${booking.id}`}>E-Mail-Vorschau</Link></div>
                          {booking.attendance && <div className={styles.attendanceActions}>
                            {booking.attendance.confirmed
                              ? <span className={styles.status}>Workshop-Teilnahme bestätigt</span>
                              : booking.attendance.present && <span className={styles.status}>Termin oder Buchung geändert</span>}
                            {booking.attendance.eligible && !booking.attendance.confirmed && <form
                              action={setWorkshopAttendance.bind(null,booking.id,booking.attendance.revision,week.monday,true)}>
                              <button type="submit">Teilnahme bestätigen</button>
                            </form>}
                            {booking.attendance.present && <form
                              action={setWorkshopAttendance.bind(null,booking.id,booking.attendance.revision,week.monday,false)}>
                              <button type="submit">Bestätigung zurücknehmen</button>
                            </form>}
                          </div>}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

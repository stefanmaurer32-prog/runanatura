import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { courseRunDecisionLabels, courseRunDecisionStatus, type CourseRunDecision } from '../../../../../lib/course-run-decision';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, formatCalendarTimestamp } from '../../../../../lib/zurich-calendar';
import styles from '../../../admin-sections.module.css';
import { recordCourseRunDecision } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Durchführungsentscheid | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['saved', 'Der interne Entscheid wurde gespeichert.'],
  ['changed', 'Der Termin, die bestätigten Plätze oder der Entscheid haben sich inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['reason_required', 'Gib einen Grund für die Ausnahme oder die vorgeschlagene Absage an.'],
  ['ineligible', 'Für diesen Termin kann derzeit kein Entscheid erfasst oder zurückgenommen werden.'],
  ['invalid', 'Prüfe den Entscheid und den Grund. Der Grund darf höchstens 1000 Zeichen enthalten.'],
  ['unavailable', 'Der Entscheid konnte gerade nicht gespeichert werden.']
]);

const historyPageSize = 20;

export default async function CourseRunDecisionPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meldung?: string; seite?: string }>;
}) {
  const [{ id }, { meldung, seite }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('runa_course_run_decisions', {
    p_sessions: [id], p_history_offset: (page - 1) * historyPageSize
  });
  const item = Array.isArray(data) ? data[0] as CourseRunDecision | undefined : undefined;
  if (!error && !item) notFound();
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const day = item ? calendarDateKey(item.starts_at) : null;
  const history = item?.history ?? [];

  return (
    <section className={styles.page}>
      <Link href="/admin/buchungen/durchfuehrung">Zurück zur Kursdurchführungsprüfung</Link>
      <h1>Durchführungsentscheid</h1>
      {notice && <p role={meldung === 'saved' ? 'status' : 'alert'}>{notice}</p>}
      {!item || !day ? <p role="alert">Der Durchführungsentscheid konnte gerade nicht geladen werden.</p> : <>
        <div className={styles.card}>
          <h2>{item.title}</h2>
          <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(item.starts_at, item.ends_at)}</p>
          <p>{item.confirmed} bestätigt · Mindestzahl {item.minimum} · Kapazität {item.capacity}</p>
          <p className={styles.status}>{courseRunDecisionStatus(item)}</p>
          <p><Link href={`/admin/buchungen/durchfuehrung/${id}/absage`}>Auswirkungen einer Absage prüfen</Link></p>
          <p><Link href={`/admin/buchungen/durchfuehrung/${id}/verschieben`}>Termin verschieben</Link></p>
          {item.needs_review && <p>Der bisherige Entscheid passt nicht mehr zum aktuellen Termin, zur Mindestzahl, zur Kapazität oder zu den bestätigten Plätzen.</p>}
          {item.eligible ? (
            <form action={recordCourseRunDecision.bind(null, id, item.revision, item.check_version)}>
              <p>Der Entscheid wird im internen Verlauf gespeichert. Absagen, E-Mails und Rückerstattungen sind eigenständige Schritte.</p>
              <label htmlFor="course-decision-note">Interner Grund</label>
              <textarea className={styles.decisionNote} id="course-decision-note" name="note" rows={3} maxLength={1000}
                aria-describedby="course-decision-reason" />
              <p id="course-decision-reason">Bei einer Ausnahme von der Mindestzahl und bei einer vorgeschlagenen Absage ist ein Grund nötig.</p>
              <div className={styles.attendanceActions}>
                <button type="submit" name="decision" value="proceed">{item.confirmed < item.minimum ? 'Trotz weniger Anmeldungen durchführen' : 'Durchführung intern bestätigen'}</button>
                <button type="submit" name="decision" value="cancel_review">Absage zur Prüfung vormerken</button>
                {item.decision && item.decision !== 'withdraw' && <button type="submit" name="decision" value="withdraw">Entscheid zurücknehmen</button>}
              </div>
            </form>
          ) : <p>Für diesen Termin ist der Verlauf einsehbar.</p>}
        </div>
        <div className={`${styles.card} ${styles.week}`}>
          <h2>Entscheidungsverlauf</h2>
          {history.length === 0 ? <p>{page === 1 ? 'Noch keine Entscheide erfasst.' : 'Auf dieser Seite stehen keine weiteren Entscheide.'}</p> : (
            <ol className={styles.bookingList} aria-label="Entscheide, neueste zuerst">
              {history.slice(0, historyPageSize).map(entry => <li key={entry.revision}>
                <strong>{courseRunDecisionLabels[entry.decision]}</strong>
                <p>{formatCalendarTimestamp(entry.recorded_at)} erfasst · {entry.confirmed} bestätigt · Mindestzahl {entry.minimum}</p>
                <p>Termin am {formatCalendarTimestamp(entry.starts_at)}</p>
                {entry.note && <p>{entry.note}</p>}
              </li>)}
            </ol>
          )}
          {(page > 1 || history.length > historyPageSize) && <nav className={styles.weekLinks} aria-label="Seiten im Entscheidungsverlauf">
            {page > 1 && <Link href={`?seite=${page - 1}`}>Neuere Entscheide</Link>}
            {history.length > historyPageSize && <Link href={`?seite=${page + 1}`}>Ältere Entscheide</Link>}
          </nav>}
        </div>
      </>}
    </section>
  );
}

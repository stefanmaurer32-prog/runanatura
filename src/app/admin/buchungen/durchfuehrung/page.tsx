import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { courseRunDecisionStatus, type CourseRunDecision } from '../../../../lib/course-run-decision';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../lib/zurich-calendar';
import styles from '../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kursdurchführung | RUNA NATURA', robots: { index: false, follow: false } };

const phaseLabels = {
  capacity_conflict: 'Terminkapazität unter der Mindestzahl',
  decision_due: 'Entscheidung nötig',
  warning: 'Vorwarnung',
  monitoring: 'Mindestzahl noch offen',
  minimum_met: 'Mindestzahl erreicht'
};

type CourseRun = {
  session_id: string; offer_id: string; title: string; starts_at: string; ends_at: string;
  minimum: number; capacity: number; confirmed: number; warning_on: string; decision_on: string;
  phase: keyof typeof phaseLabels;
};

const pageSize = 24;

export default async function CourseRunPage({ searchParams }: { searchParams: Promise<{ seite?: string }> }) {
  const [{ supabase }, { seite }] = await Promise.all([requireAdminSectionUser(), searchParams]);
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('runa_course_run_review', { p_offset: (page - 1) * pageSize, p_limit: pageSize + 1 });
  const results = (data ?? []) as CourseRun[];
  const items = results.slice(0, pageSize);
  const { data: decisions, error: decisionsError } = !error && items.length > 0
    ? await supabase.rpc('runa_course_run_decisions', { p_sessions: items.map(item => item.session_id) })
    : { data: [], error: null };
  const recorded = new Map((Array.isArray(decisions) ? decisions as CourseRunDecision[] : []).map(decision => [decision.session_id, decision]));
  return (
    <section className={styles.page}>
      <Link href="/admin/buchungen">Zurück zu Kalender &amp; Buchungen</Link>
      <h1>Kursdurchführung prüfen</h1>
      <p>Hier siehst du kommende Termine mit eingeschalteter Durchführungsprüfung, geordnet nach Mindestteilnahme und Frist.</p>
      {decisionsError && <p role="alert">Die internen Entscheide konnten gerade nicht geladen werden.</p>}
      {error ? <p role="alert">Die kommenden Termine konnten gerade nicht geprüft werden.</p>
        : !items.length ? <p>{page === 1 ? 'Es sind keine kommenden Termine mit Durchführungsprüfung erfasst.' : 'Auf dieser Seite sind keine weiteren Termine vorhanden.'}</p>
        : <div className={styles.week}>
          {items.map(item => {
            const day = calendarDateKey(item.starts_at);
            const week = getCalendarWeek(day);
            const decision = recorded.get(item.session_id);
            const currentDecision = decision?.decision && decision.decision !== 'withdraw' && !decision.needs_review
              ? courseRunDecisionStatus(decision) : null;
            const soldOut = item.capacity > 0 && item.confirmed >= item.capacity;
            const needsDecision = item.phase === 'capacity_conflict' || decision?.needs_review || !currentDecision && item.phase === 'decision_due';
            const minimumOpen = !currentDecision && (item.phase === 'warning' || item.phase === 'monitoring');
            const tone = needsDecision ? styles.courseDecisionDue : soldOut ? styles.courseSoldOut : minimumOpen ? styles.courseMinimumOpen : '';
            return <article className={`${styles.card} ${tone}`} key={item.session_id}>
              <h2>{item.title}</h2>
              <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(item.starts_at, item.ends_at)}</p>
              <p className={styles.status}>{soldOut && !needsDecision ? 'Ausgebucht' : currentDecision ?? phaseLabels[item.phase]}</p>
              {soldOut && needsDecision && <p>Ausgebucht</p>}
              {soldOut && !needsDecision && currentDecision && <p>{currentDecision}</p>}
              {!currentDecision && decision?.decision && <p>{courseRunDecisionStatus(decision)}</p>}
              {currentDecision && item.phase === 'capacity_conflict' && <p>{phaseLabels[item.phase]}</p>}
              <p>{item.confirmed} bestätigt · Mindestzahl {item.minimum} · Kapazität {item.capacity}</p>
              <p>Vorwarnung ab {formatCalendarDay(item.warning_on)}</p>
              <p>Entscheidungsfrist am {formatCalendarDay(item.decision_on)}</p>
              <div className={styles.attendanceActions}>
                <Link href={`/admin/buchungen/durchfuehrung/${item.session_id}`}>Durchführungsentscheid öffnen</Link>
                <Link href={`/admin/buchungen/durchfuehrung/${item.session_id}/verschieben`}>Termin verschieben</Link>
                <Link href={`/admin/buchungen?woche=${week.monday}#termin-${item.session_id}`}>Termin und Buchungen</Link>
                <Link href={`/admin/angebote/${item.offer_id}#durchfuehrung`}>Durchführungsbedingungen bearbeiten</Link>
              </div>
            </article>;
          })}
        </div>}
      {!error && (page > 1 || results.length > pageSize) && <nav className={styles.weekLinks} aria-label="Seiten">
        {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
        {results.length > pageSize && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}

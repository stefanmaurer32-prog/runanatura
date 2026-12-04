import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { courseRunDecisionStatus, type CourseRunDecision } from '../../../../lib/course-run-decision';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../lib/zurich-calendar';
import styles from '../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kursdurchführung | RUNA NATURA', robots: { index: false, follow: false } };

const statusFilters = {
  all: 'Alle Termine',
  red: 'Entscheidungsbedarf',
  green: 'Ausgebucht',
  yellow: 'Mindestzahl noch offen',
  other: 'Andere Termine'
};
const sortOptions = {
  priority: 'Dringlichkeit',
  colour: 'Statusfarbe',
  date_asc: 'Nächster Termin zuerst',
  date_desc: 'Spätester Termin zuerst',
  deadline: 'Früheste Entscheidungsfrist',
  few_seats: 'Wenigste freie Plätze',
  many_seats: 'Meiste freie Plätze'
};
const phaseLabels = {
  capacity_conflict: 'Terminkapazität unter der Mindestzahl',
  decision_due: 'Entscheidung nötig',
  warning: 'Vorwarnung',
  monitoring: 'Mindestzahl noch offen',
  minimum_met: 'Mindestzahl erreicht'
};
const toneClasses = { red: styles.courseDecisionDue, green: styles.courseSoldOut, yellow: styles.courseMinimumOpen, other: '' };

type Filter = keyof typeof statusFilters;
type Sort = keyof typeof sortOptions;
type CourseRun = Pick<CourseRunDecision, 'decision' | 'needs_review'> & {
  session_id: string; offer_id: string; title: string; starts_at: string; ends_at: string;
  minimum: number; capacity: number; confirmed: number; free_places: number; warning_on: string; decision_on: string;
  phase: keyof typeof phaseLabels; tone: Exclude<Filter, 'all'>;
};
type CourseRunList = { counts: Record<Filter, number>; items: CourseRun[] };

const listPath = '/admin/buchungen/durchfuehrung';
const pageSize = 24;

function listHref(filter: Filter, sort: Sort, page = 1) {
  const params = new URLSearchParams();
  if (filter !== 'all') params.set('status', filter);
  if (sort !== 'priority') params.set('sortierung', sort);
  if (page > 1) params.set('seite', String(page));
  return params.size ? `${listPath}?${params}` : listPath;
}

export default async function CourseRunPage({ searchParams }: { searchParams: Promise<{ seite?: string; status?: string; sortierung?: string }> }) {
  const [{ supabase }, { seite, status, sortierung }] = await Promise.all([requireAdminSectionUser(), searchParams]);
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const filter = typeof status === 'string' && Object.hasOwn(statusFilters, status) ? status as Filter : 'all';
  const sort = typeof sortierung === 'string' && Object.hasOwn(sortOptions, sortierung) ? sortierung as Sort : 'priority';
  const { data, error } = await supabase.rpc('runa_course_run_list', {
    p_filter: filter, p_sort: sort, p_offset: (page - 1) * pageSize, p_limit: pageSize
  });
  const result = error ? null : data as CourseRunList | null;

  return (
    <section className={styles.page}>
      <Link href="/admin/buchungen">Zurück zu Kalender &amp; Buchungen</Link>
      <h1>Kursdurchführung prüfen</h1>
      <nav className={`${styles.weekLinks} ${styles.courseFilterLinks}`} aria-label="Termine nach Status filtern">
        {(Object.entries(statusFilters) as [Filter, string][]).map(([value, label]) => (
          <Link href={listHref(value, sort)} key={value} aria-current={filter === value ? 'page' : undefined}>
            {value !== 'all' && <span aria-hidden="true" className={styles.courseFilterDot} data-tone={value} />}
            <span>{label}{result && ` (${result.counts[value]})`}</span>
          </Link>
        ))}
      </nav>
      <form method="get" action={listPath} className={`${styles.attendanceActions} ${styles.courseSort}`} key={sort}>
        {filter !== 'all' && <input type="hidden" name="status" value={filter} />}
        <label htmlFor="course-run-sort">Sortieren nach</label>
        <select id="course-run-sort" name="sortierung" defaultValue={sort}>
          {Object.entries(sortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="submit">Sortierung anwenden</button>
      </form>
      {!result ? <p role="alert">Die kommenden Termine konnten gerade nicht geprüft werden.</p>
        : result.items.length === 0 ? <p>{page > 1 ? 'Auf dieser Seite sind keine weiteren Termine vorhanden.'
          : filter === 'all' ? 'Es sind keine kommenden Termine mit Durchführungsprüfung erfasst.' : 'Für diesen Status sind keine Termine vorhanden.'}</p>
        : <div className={styles.week}>
          {result.items.map(item => {
            const day = calendarDateKey(item.starts_at);
            const week = getCalendarWeek(day);
            const decisionLabel = item.decision ? courseRunDecisionStatus(item) : null;
            const currentDecision = item.decision && item.decision !== 'withdraw' && !item.needs_review ? decisionLabel : null;
            const headline = item.tone === 'green' ? 'Ausgebucht' : item.phase === 'capacity_conflict' ? phaseLabels.capacity_conflict
              : item.needs_review ? 'Entscheid erneut prüfen' : currentDecision ?? phaseLabels[item.phase];
            return <article className={`${styles.card} ${toneClasses[item.tone]}`} key={item.session_id}>
              <h2>{item.title}</h2>
              <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(item.starts_at, item.ends_at)}</p>
              <p className={styles.status}>{headline}</p>
              {item.free_places === 0 && item.tone !== 'green' && <p>Ausgebucht</p>}
              {decisionLabel && decisionLabel !== headline && <p>{decisionLabel}</p>}
              <p>{item.confirmed} bestätigt · Mindestzahl {item.minimum} · Kapazität {item.capacity} · Frei {item.free_places}</p>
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
      {result && (page > 1 || result.counts[filter] > page * pageSize) && <nav className={styles.weekLinks} aria-label="Seiten">
        {page > 1 && <Link href={listHref(filter, sort, page - 1)}>Vorherige Seite</Link>}
        {result.counts[filter] > page * pageSize && <Link href={listHref(filter, sort, page + 1)}>Nächste Seite</Link>}
      </nav>}
    </section>
  );
}

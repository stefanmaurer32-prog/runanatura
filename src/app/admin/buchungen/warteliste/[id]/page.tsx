import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { waitlistModes, waitlistOrders, waitlistReviewStates, type WaitlistPreview, type WaitlistReview } from '../../../../../lib/waitlist-settings';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, formatCalendarTimestamp, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../admin-sections.module.css';
import { recordWaitlistReview } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Nachrückvorschau | RUNA NATURA', robots: { index: false, follow: false } };

const results: Record<WaitlistPreview['result_code'], string> = {
  disabled: 'Die Warteliste ist für dieses Angebot deaktiviert.',
  inactive: 'Der Termin steht für das Nachrücken nicht zur Verfügung.',
  empty: 'Es stehen keine gültigen Anmeldungen auf der Warteliste.',
  full: 'Aktuell sind alle Plätze belegt oder reserviert.',
  group_too_large: 'Für die nächste Gruppe nach der gewählten Reihenfolge sind zu wenige Plätze frei.',
  ready: 'Eine Anmeldung könnte nachrücken.'
};

const notices = new Map([
  ['saved', 'Der interne Vermerk wurde gespeichert.'],
  ['changed', 'Der Vorschlag oder die Voraussetzungen haben sich geändert. Prüfe den aktuellen Stand.'],
  ['invalid', 'Der Vermerk enthält ungültige Angaben.'],
  ['ineligible', 'Dieser Prüfschritt ist aktuell nicht verfügbar.'],
  ['already_open', 'Für diese Anmeldung besteht bereits ein aktueller Vorschlag.'],
  ['unavailable', 'Der Vermerk konnte gerade nicht gespeichert werden.']
]);
const pageSize = 20;

export default async function WaitlistPreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ meldung?: string; seite?: string }>;
}) {
  const [{ id }, { meldung, seite }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('runa_read_waitlist_review', { p_session: id, p_offset: (page - 1) * pageSize });
  if (!error && !data) notFound();
  const review = data as WaitlistReview | null;
  const preview = review?.preview;
  const day = preview && calendarDateKey(preview.starts_at);
  const back = day ? `/admin/buchungen?woche=${getCalendarWeek(day).monday}#termin-${id}` : '/admin/buchungen';
  const candidate = preview?.candidate;
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  return (
    <section className={styles.page}>
      <Link href={back}>Zurück zu Kalender &amp; Buchungen</Link>
      <h1>Nachrückvorschau</h1>
      {notice && <p role={meldung === 'saved' ? 'status' : 'alert'}>{notice}</p>}
      {error || !preview || !day ? <p role="alert">Die Warteliste konnte gerade nicht geprüft werden.</p> : (
        <section className={styles.card}>
          <h2>{preview.title}</h2>
          <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(preview.starts_at, preview.ends_at)}</p>
          <p className={styles.status}>{results[preview.result_code]}</p>
          <dl>
            <dt>Plätze</dt>
            <dd>{preview.free_places} frei von {preview.capacity}</dd>
            <dt>Anmeldungen auf der Warteliste</dt>
            <dd>{preview.waiting_count}</dd>
            <dt>Geplante Platzvergabe</dt>
            <dd>{waitlistModes[preview.allocation_mode]} · {waitlistOrders[preview.queue_order]}</dd>
            {candidate && (preview.result_code === 'ready' || preview.result_code === 'group_too_large') && <>
              <dt>Nächste Anmeldung nach den Regeln</dt>
              <dd>Buchung {candidate.booking_number} · {candidate.participants} {candidate.participants === 1 ? 'Person' : 'Personen'}</dd>
            </>}
            {preview.result_code === 'ready' && <>
              <dt>Simuliertes Reservierungsende</dt>
              <dd>{formatCalendarTimestamp(preview.simulated_expiry)}</dd>
              <dt>Simulierte Erinnerung</dt>
              <dd>{preview.reminder_at ? formatCalendarTimestamp(preview.reminder_at)
                : preview.reminder_hours ? 'Die verbleibende Zeit ist zu kurz für die gewählte Erinnerung.' : 'Keine Erinnerung vorgesehen.'}</dd>
              {preview.pass_on_expiry && <><dt>Nach Ablauf</dt><dd>Weitergabe an die nächste passende Anmeldung vorgesehen.</dd></>}
            </>}
          </dl>
          <p>Die Vorschau berechnet die Platzvergabe. Buchungen und Reservierungen werden dabei nicht verändert.</p>
          <div className={styles.attendanceActions}>
            <Link href={`/admin/angebote/${preview.offer_id}/warteliste`}>Nachrückregeln bearbeiten</Link>
          </div>
        </section>
      )}
      {!error && review && <WaitlistReviewPanel review={review} page={page} />}
    </section>
  );
}

function WaitlistReviewPanel({ review, page }: { review: WaitlistReview; page: number }) {
  const { preview, version, revision, decision, stale, history } = review;
  const active = decision === 'proposed' || decision === 'confirmed';
  const ready = preview.result_code === 'ready';
  const canPropose = ready && (!active || stale);
  const canConfirm = ready && decision === 'proposed' && !stale;
  return (
    <div className={styles.week}>
      <section className={styles.card}>
        <h2>Nachrückvorschlag prüfen</h2>
        <p className={styles.status}>{stale ? 'Erneute Prüfung nötig' : decision ? waitlistReviewStates[decision] : 'Noch kein Vorschlag'}</p>
        <p>Die interne Prüfung dient als Vorbereitung. Platzvergabe und E-Mail-Versand bleiben deaktiviert.</p>
        {(canPropose || canConfirm || active) && <form action={recordWaitlistReview.bind(null, preview.id, revision, version)}>
          <label htmlFor="waitlist-review-note">Interne Notiz</label>
          <textarea id="waitlist-review-note" name="note" rows={3} maxLength={500} className={styles.decisionNote} />
          <div className={styles.attendanceActions}>
            {canPropose && <button name="decision" value="proposed">Vorschlag vormerken</button>}
            {canConfirm && <button name="decision" value="confirmed">Prüfung bestätigen</button>}
            {active && <button name="decision" value="withdrawn">Vorschlag zurückstellen</button>}
          </div>
        </form>}
      </section>
      <section className={styles.card}>
        <h2>Prüfverlauf</h2>
        {history.length ? <ol className={styles.bookingList} aria-label="Neueste Vermerke zuerst">
          {history.slice(0, pageSize).map(entry => <li key={entry.revision}>
            <strong>{waitlistReviewStates[entry.decision]}</strong>
            <p>{formatCalendarTimestamp(entry.recorded_at)} · Buchung {entry.booking_number} · {entry.participants} von {entry.free_places} freien Plätzen</p>
            <p>Kursbeginn · {formatCalendarTimestamp(entry.starts_at)}</p>
            {entry.note && <p>{entry.note}</p>}
          </li>)}
        </ol> : <p>{page === 1 ? 'Noch keine Vermerke vorhanden.' : 'Keine weiteren Vermerke vorhanden.'}</p>}
        {(page > 1 || history.length > pageSize) && <nav className={styles.weekLinks} aria-label="Seiten im Prüfverlauf">
          {page > 1 && <Link href={`?seite=${page - 1}`}>Neuere Vermerke</Link>}
          {history.length > pageSize && page < 99999 && <Link href={`?seite=${page + 1}`}>Ältere Vermerke</Link>}
        </nav>}
      </section>
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { formatBookingAmount, paymentMethods, paymentStatuses } from '../../../../../../lib/booking-payment-review';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { cancellationBookingStatuses } from '../../../../../../lib/course-cancellation';
import { courseRunDecisionStatus, type CourseRunDecision } from '../../../../../../lib/course-run-decision';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, formatCalendarTimestamp } from '../../../../../../lib/zurich-calendar';
import styles from '../../../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Absageprüfung | RUNA NATURA', robots: { index: false, follow: false } };

const pageSize = 24;
const sessionStatuses = new Map([['scheduled', 'Termin geplant'], ['cancelled', 'Termin abgesagt'],
  ['draft', 'Termin im Entwurf'], ['completed', 'Termin abgeschlossen']]);
type Review = {
  session: { id: string; title: string; status: string; starts_at: string; ends_at: string; cancelled_at: string | null; min_participants: number };
  totals: { bookings: number; contact_candidates: number; confirmed_participants: number; open_payments: number; review_refunds: number; recorded_refunds: number };
  bookings: { id: string; booking_number: string; participants: number; status: string; contact_candidate: boolean;
    payment_status: string; payment_method: string | null; total_price: number | null; currency: string | null }[];
};

export default async function CourseCancellationReviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ seite?: string }>;
}) {
  const [{ id }, { seite }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const [review, decisions] = await Promise.all([
    supabase.rpc('runa_course_cancellation_review', { p_session: id, p_offset: (page - 1) * pageSize, p_limit: pageSize }),
    supabase.rpc('runa_course_run_decisions', { p_sessions: [id] })
  ]);
  const result = review.error ? null : review.data as Review | null;
  if (!review.error && !result) notFound();
  const decision = !decisions.error && Array.isArray(decisions.data) ? decisions.data[0] as CourseRunDecision | undefined : undefined;

  return (
    <section className={styles.page}>
      <Link href={`/admin/buchungen/durchfuehrung/${id}`}>Zurück zum Durchführungsentscheid</Link>
      <h1>Auswirkungen einer Absage</h1>
      {!result ? <p role="alert">Die Absageprüfung konnte gerade nicht geladen werden.</p> : <>
        <div className={styles.card}>
          <h2>{result.session.title}</h2>
          <p>{formatCalendarDay(calendarDateKey(result.session.starts_at))} · {formatCalendarSessionTime(result.session.starts_at, result.session.ends_at)}</p>
          <p className={styles.status}>{sessionStatuses.get(result.session.status) ?? 'Terminstatus offen'}</p>
          {result.session.status === 'cancelled' && result.session.cancelled_at && <p>Absage erfasst am {formatCalendarTimestamp(result.session.cancelled_at)}</p>}
          {decisions.error ? <p role="alert">Der interne Entscheid konnte gerade nicht geladen werden.</p>
            : decision?.decision && <p>{courseRunDecisionStatus(decision)}</p>}
          <p>Diese Übersicht dient der Prüfung vor der Freigabe. Die Zahlungsangaben stammen aus den gespeicherten Buchungen.</p>
          <dl>
            <dt>Bestätigte Plätze</dt><dd>{result.totals.confirmed_participants} · Mindestzahl {result.session.min_participants}</dd>
            <dt>Buchungen für die Benachrichtigung prüfen</dt><dd>{result.totals.contact_candidates}</dd>
            <dt>Offene Zahlungen prüfen</dt><dd>{result.totals.open_payments}</dd>
            <dt>Bezahlte oder teilweise erstattete Buchungen abgleichen</dt><dd>{result.totals.review_refunds}</dd>
            <dt>Als vollständig erstattet erfasst</dt><dd>{result.totals.recorded_refunds}</dd>
          </dl>
          <Link href={`/admin/buchungen/rueckerstattungen/${id}`}>Rückerstattungen im Detail prüfen</Link>
        </div>
        <div className={`${styles.card} ${styles.week}`}>
          <h2>Buchungen zum Termin</h2>
          {result.bookings.length === 0 ? <p>{page === 1 ? 'Für diesen Termin sind keine regulären Buchungen erfasst.' : 'Auf dieser Seite stehen keine weiteren Buchungen.'}</p> : (
            <ul className={styles.bookingList}>
              {result.bookings.map(booking => (
                <li key={booking.id}>
                  <strong>Buchung {booking.booking_number}</strong>
                  <p>{cancellationBookingStatuses.get(booking.status) ?? 'Buchungsstatus prüfen'} · {booking.participants} {booking.participants === 1 ? 'Person' : 'Personen'}</p>
                  <p>{formatBookingAmount(booking.total_price, booking.currency)} · {paymentMethods.get(booking.payment_method ?? '') ?? 'Zahlungsart offen'} · {paymentStatuses.get(booking.payment_status) ?? 'Zahlungsstatus prüfen'}</p>
                  {booking.contact_candidate && ['scheduled', 'cancelled'].includes(result.session.status) && <p>
                    <Link href={`/admin/e-mail/vorschau/${booking.id}/absage`}>Absage-E-Mail ansehen</Link>
                  </p>}
                </li>
              ))}
            </ul>
          )}
          {(page > 1 || page * pageSize < result.totals.bookings) && <nav className={styles.weekLinks} aria-label="Buchungsseiten">
            {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
            {page * pageSize < result.totals.bookings && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
          </nav>}
        </div>
      </>}
    </section>
  );
}

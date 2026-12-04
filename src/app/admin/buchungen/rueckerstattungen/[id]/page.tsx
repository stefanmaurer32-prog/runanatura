import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Rückerstattungsprüfung | RUNA NATURA', robots: { index: false, follow: false } };

const paymentMethods = new Map([
  ['stripe', 'Stripe'], ['twint', 'TWINT'], ['cash', 'Bar'], ['invoice', 'Rechnung'],
  ['bank_transfer', 'Banküberweisung'], ['free', 'Kostenlos']
]);
const paymentStatuses = new Map([
  ['unpaid', 'Unbezahlt'], ['pending', 'Ausstehend'], ['paid', 'Bezahlt'], ['partially_refunded', 'Teilweise erstattet'],
  ['refunded', 'Erstattet'], ['failed', 'Fehlgeschlagen'], ['not_required', 'Keine Zahlung nötig']
]);
const participantStatuses = new Set(['confirmed', 'completed', 'no_show']);

function checkPayment(status: string, method: string | null, reference: string | null) {
  if (status === 'refunded') return 'Laut Buchung bereits erstattet';
  if (status === 'partially_refunded') return 'Restbetrag mit Zahlungsbeleg abgleichen';
  if (status === 'pending') return 'Zahlungseingang prüfen';
  if (status !== 'paid') return 'Kein bestätigter Zahlungseingang';
  if (!reference?.trim() || method !== 'stripe' && method !== 'twint') {
    return 'Manuelle Prüfung von Zahlung und Erstattungsweg';
  }
  return 'Anbieterbeleg und bisherige Rückzahlungen prüfen';
}

function formatBookingAmount(value: number | null, currency: string | null) {
  if (value === null || !Number.isFinite(value) || !currency || !/^[A-Z]{3}$/.test(currency)) return 'Betrag fehlt';
  return new Intl.NumberFormat('de-CH', { style: 'currency', currency }).format(value);
}

export default async function RefundReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const { data: session, error } = await supabase.from('offer_sessions')
    .select('id,offer_id,starts_at,ends_at,status').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!session) notFound();
  const [offerResult, bookingsResult] = await Promise.all([
    supabase.from('offers').select('title,min_participants').eq('id', session.offer_id).maybeSingle(),
    supabase.from('bookings')
      .select('booking_number,participants,status,total_price,currency,payment_status,payment_method,payment_reference', { count: 'exact' })
      .eq('session_id', id).eq('offer_id', session.offer_id).eq('is_test_booking', false).order('booking_number')
  ]);
  if (offerResult.error || bookingsResult.error) throw offerResult.error ?? bookingsResult.error;
  if (!offerResult.data) notFound();

  const bookings = bookingsResult.data;
  const truncated = (bookingsResult.count ?? 0) > bookings.length;
  const activeParticipants = bookings.filter(booking => participantStatuses.has(booking.status))
    .reduce((total, booking) => total + booking.participants, 0);
  const payments = bookings.filter(booking => ['paid', 'partially_refunded', 'refunded', 'pending'].includes(booking.payment_status));
  const day = calendarDateKey(session.starts_at);
  const back = `/admin/buchungen?woche=${getCalendarWeek(day).monday}#termin-${session.id}`;

  return (
    <section className={styles.page}>
      <Link href={back}>Zurück zu Kalender &amp; Buchungen</Link>
      <h1>Rückerstattungen prüfen</h1>
      <h2>{offerResult.data.title}</h2>
      <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(session.starts_at, session.ends_at)}</p>
      <p>{activeParticipants} {truncated ? 'angezeigte' : 'bestätigte'} Teilnehmende · Mindestzahl {offerResult.data.min_participants}</p>
      {session.status === 'cancelled' && <p>Dieser Termin ist abgesagt.</p>}
      <p>Die Übersicht zeigt den Buchungsbetrag und den gespeicherten Zahlungsstatus. Ein bestätigter Anbieterbeleg ist für eine Rückzahlung erforderlich.</p>
      {truncated && <p role="alert">Die Buchungsliste ist unvollständig. Prüfe vor einer Entscheidung die weiteren Buchungen.</p>}
      {payments.length > 0 ? (
        <ul className={styles.bookingList}>
          {payments.map(booking => (
            <li key={booking.booking_number}>
              <strong>Buchung {booking.booking_number}</strong>
              <p>{formatBookingAmount(booking.total_price, booking.currency)} · {paymentMethods.get(booking.payment_method ?? '') ?? 'Zahlungsart offen'} · {paymentStatuses.get(booking.payment_status) ?? booking.payment_status}</p>
              <p>{checkPayment(booking.payment_status, booking.payment_method, booking.payment_reference)}</p>
            </li>
          ))}
        </ul>
      ) : <p>Für die angezeigten Buchungen sind keine bezahlten, ausstehenden oder erstatteten Zahlungen erfasst.</p>}
    </section>
  );
}

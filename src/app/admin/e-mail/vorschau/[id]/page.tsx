import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { bookingEmailEvents, bookingEmailTiming, bookingEmailValues, type BookingEmailRule } from '../../../../../lib/email-booking-preview';
import { loadEmailRuleContent } from '../../../../../lib/email-placeholder-data';
import { previewRuleMessage } from '../../../../../lib/email-rule-preview';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../../mitglieder/members.module.css';
import EmailRulePreviewList from '../../EmailRulePreviewList';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorschau zur Buchung | RUNA NATURA', robots: { index: false, follow: false } };

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

async function readPreview({ supabase }: Admin, bookingId: string) {
  const bookingResult = await supabase.from('bookings')
    .select('id,booking_number,offer_id,session_id,first_name,last_name,email,status,is_test_booking,reservation_expires_at,total_price,currency')
    .eq('id', bookingId).maybeSingle();
  if (bookingResult.error) throw bookingResult.error;
  const booking = bookingResult.data;
  if (!booking) return null;
  const [sessionResult, offerResult, rulesResult] = await Promise.all([
    supabase.from('offer_sessions').select('id,starts_at,ends_at,location,status')
      .eq('id', booking.session_id).eq('offer_id', booking.offer_id).maybeSingle(),
    supabase.from('offers').select('title,location,requirements').eq('id', booking.offer_id).maybeSingle(),
    supabase.from('runa_email_schedule_rules')
      .select('id,title,template_id,offer_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
      .in('trigger_event', [...bookingEmailEvents]).or(`offer_id.is.null,offer_id.eq.${booking.offer_id}`)
      .order('title').order('id').limit(100)
  ]);
  const error = sessionResult.error ?? offerResult.error ?? rulesResult.error;
  if (error) throw error;
  const session = sessionResult.data, offer = offerResult.data;
  if (!session || !offer) return null;
  const rules = (rulesResult.data ?? []) as BookingEmailRule[];
  if (rules.length === 0) return { booking, session, offer, messages: [], truncated: false, attendanceError: false };

  const [{ templates, placeholders }, attendance] = await Promise.all([
    loadEmailRuleContent(supabase, rules.map(rule => rule.template_id)),
    rules.some(rule => rule.trigger_event === 'course_end') && !booking.is_test_booking
      ? supabase.rpc('runa_workshop_attendance_for_admin', { p_booking_ids: [bookingId] })
      : null
  ]);
  const attended = !attendance?.error && Array.isArray(attendance?.data)
    && attendance.data.some(row => row.booking_id === bookingId && row.confirmed === true);
  const now = Date.now();
  const values = bookingEmailValues(booking, session, offer);
  const messages = rules.map(rule => ({
    rule, ...bookingEmailTiming(rule, booking, session, attended, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return {
    booking, session, offer, messages, truncated: (rulesResult.count ?? rules.length) > rules.length,
    attendanceError: Boolean(attendance?.error)
  };
}

export default async function BookingEmailPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, admin] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const preview = await readPreview(admin, id).catch(() => false as const);
  if (preview === null) notFound();
  if (!preview) {
    return <section className={styles.members}>
      <Link href="/admin/buchungen">Zu Kalender &amp; Buchungen</Link>
      <h1>E-Mail-Vorschau zur Buchung</h1>
      <p role="alert">Buchung oder Versandregeln konnten gerade nicht geladen werden.</p>
    </section>;
  }
  const { booking, session, offer, messages, truncated, attendanceError } = preview;
  const day = calendarDateKey(session.starts_at);
  const back = `/admin/buchungen?woche=${getCalendarWeek(day).monday}#buchung-${id}`;

  return (
    <section className={styles.members}>
      <Link href={back}>Zurück zu Kalender &amp; Buchungen</Link>
      <h1>E-Mail-Vorschau zur Buchung</h1>
      <h2>{offer.title}</h2>
      <p>{formatCalendarDay(day)} · {formatCalendarSessionTime(session.starts_at, session.ends_at)}{session.location && ` · ${session.location}`}</p>
      <p>Buchung {booking.booking_number}{booking.is_test_booking && ' · Testbuchung'}</p>
      <p>{booking.email ? `Empfängeradresse · ${booking.email}` : 'Für diese Buchung ist keine Empfängeradresse hinterlegt.'}</p>
      <p className={styles.notice}>Die Vorschau berechnet die Zeiten aus der Buchung und dem aktuellen Termin. Automatischer Versand ist deaktiviert.</p>
      <Link href="/admin/e-mail/regeln">Versandregeln verwalten</Link>
      {truncated && <p role="alert">Es werden nur die ersten 100 passenden Regeln angezeigt.</p>}
      {attendanceError && <p role="alert">Die Teilnahme konnte gerade nicht geprüft werden. Kursende-Regeln bleiben zurückgestellt.</p>}
      <EmailRulePreviewList messages={messages} empty="Für diese Buchung sind keine passenden Regeln für Kursbeginn, Kursende oder Nachrückfrist erfasst." />
    </section>
  );
}

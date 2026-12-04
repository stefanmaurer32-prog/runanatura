import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { bookingEmailDateTime, bookingEmailEvents, bookingEmailPreview, bookingEmailValues, type BookingEmailRule } from '../../../../../lib/email-booking-preview';
import { loadEmailPlaceholders } from '../../../../../lib/email-placeholder-data';
import { offsetLabel, ruleEvents } from '../../../../../lib/email-schedule';
import type { EmailTemplate } from '../../../../../lib/email-template';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../../mitglieder/members.module.css';
import EmailPreviewCard from '../../EmailPreviewCard';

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

  const [templatesResult, placeholders, attendance] = await Promise.all([
    supabase.from('runa_email_templates')
      .select('id,segment,event_key,purpose,draft,released,revision,trashed_at')
      .in('id', [...new Set(rules.map(rule => rule.template_id))]),
    loadEmailPlaceholders(supabase),
    rules.some(rule => rule.trigger_event === 'course_end') && !booking.is_test_booking
      ? supabase.rpc('runa_workshop_attendance_for_admin', { p_booking_ids: [bookingId] })
      : null
  ]);
  if (templatesResult.error) throw templatesResult.error;
  const templates = new Map(((templatesResult.data ?? []) as EmailTemplate[]).map(template => [template.id, template]));
  const attended = !attendance?.error && Array.isArray(attendance?.data)
    && attendance.data.some(row => row.booking_id === bookingId && row.confirmed === true);
  const now = Date.now();
  const values = bookingEmailValues(booking, session, offer);
  const messages = rules.map(rule => {
    const template = templates.get(rule.template_id);
    return { rule, template, ...bookingEmailPreview(rule, booking, session, attended, template, placeholders, values, now) };
  });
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
      {messages.length === 0 ? <p>Für diese Buchung sind keine passenden Regeln für Kursbeginn, Kursende oder Nachrückfrist erfasst.</p> : (
        <ul className={styles.materialCards}>
          {messages.map(({ rule, template, reason, dueAt, draft, content, issues, isReleased, pastDue }) => (
            <li key={rule.id} className={styles.card}>
              <h2>{rule.title}</h2>
              <p>{ruleEvents[rule.trigger_event].label} · {offsetLabel(rule.offset_amount, rule.offset_unit)}</p>
              {reason ? <p>{reason}</p> : dueAt && <p>Berechneter Zeitpunkt · {bookingEmailDateTime.format(new Date(dueAt))}{pastDue && ' · bereits verstrichen'}</p>}
              {template?.purpose === 'marketing' && <p>Marketing-Einwilligung ist in der Vorschau nicht geprüft.</p>}
              {template && !template.trashed_at
                ? <p><Link href={`/admin/e-mail/${template.id}`}>{template.draft.title}</Link> · {isReleased ? 'Freigegebene Fassung' : 'Vorlagenentwurf'}</p>
                : <p>{template?.trashed_at ? 'Die Vorlage liegt im Papierkorb.' : 'Die Vorlage ist nicht verfügbar.'}</p>}
              {issues.length > 0 && <ul aria-label="Hinweise zum Vorlageninhalt">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
              {draft && content && <details><summary>Nachricht ansehen</summary><EmailPreviewCard draft={draft} content={content} showButtonTarget /></details>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

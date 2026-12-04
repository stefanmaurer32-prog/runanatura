import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { canPreviewCourseCancellation } from '../../../../../lib/course-cancellation';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { readBookingEmailPreview } from '../../../../../lib/email-preview-data';
import { bookingEmailTestQueuePath } from '../../../../../lib/email-test-queue';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../../mitglieder/members.module.css';
import EmailRulePreviewList from '../../EmailRulePreviewList';
import { checkBookingEmailTests } from '../../testwarteschlange/actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorschau zur Buchung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function BookingEmailPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, admin] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const preview = await readBookingEmailPreview(admin, id).catch(() => false as const);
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
      <div className={styles.materialActions}>
        <Link href="/admin/e-mail/regeln">Versandregeln verwalten</Link>
        <Link href={bookingEmailTestQueuePath(id)}>Testwarteschlange zur Buchung</Link>
        {canPreviewCourseCancellation(session.status, booking.status, booking.is_test_booking)
          && <Link href={`/admin/e-mail/vorschau/${id}/absage`}>Absage-E-Mail ansehen</Link>}
        {messages.length > 0 && !truncated && !attendanceError && (
          <form action={checkBookingEmailTests.bind(null, id)}>
            <button type="submit" className={styles.secondary}>Alle Regeln gemeinsam prüfen</button>
          </form>
        )}
      </div>
      {truncated && <p role="alert">Es werden nur die ersten 100 passenden Regeln angezeigt.</p>}
      {attendanceError && <p role="alert">Die Teilnahme konnte gerade nicht geprüft werden. Kursende-Regeln bleiben zurückgestellt.</p>}
      <EmailRulePreviewList testContext={{ kind: 'booking', contextId: id, packageId: null }} messages={messages} empty="Für diese Buchung sind keine passenden Regeln für Kursbeginn, Kursende oder Nachrückfrist erfasst." />
    </section>
  );
}

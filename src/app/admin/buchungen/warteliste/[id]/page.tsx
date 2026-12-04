import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { waitlistModes, waitlistOrders, type WaitlistPreview } from '../../../../../lib/waitlist-settings';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime, formatCalendarTimestamp, getCalendarWeek } from '../../../../../lib/zurich-calendar';
import styles from '../../../admin-sections.module.css';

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

export default async function WaitlistPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const { data, error } = await supabase.rpc('runa_waitlist_session_preview', { p_session: id });
  if (!error && !data) notFound();
  const preview = data as WaitlistPreview | null;
  const day = preview && calendarDateKey(preview.starts_at);
  const back = day ? `/admin/buchungen?woche=${getCalendarWeek(day).monday}#termin-${id}` : '/admin/buchungen';
  const candidate = preview?.candidate;
  return (
    <section className={styles.page}>
      <Link href={back}>Zurück zu Kalender &amp; Buchungen</Link>
      <h1>Nachrückvorschau</h1>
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
    </section>
  );
}

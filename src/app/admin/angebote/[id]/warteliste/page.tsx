import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { defaultWaitlistSettings, waitlistModes, waitlistOrders, type WaitlistSettings } from '../../../../../lib/waitlist-settings';
import styles from '../../../admin-sections.module.css';
import { saveWaitlistSettings } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Warteliste einrichten | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['saved', 'Die Einstellungen wurden gespeichert.'],
  ['invalid', 'Prüfe die Dauer und den Zeitpunkt der Erinnerung. Die Erinnerung muss vor Ablauf der Reservierungsdauer liegen.'],
  ['changed', 'Die Einstellungen wurden inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['unavailable', 'Die Einstellungen konnten gerade nicht gespeichert werden.']
]);

export default async function WaitlistSettingsPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ meldung?: string }>;
}) {
  const [{ id }, { meldung }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const [offer, settings] = await Promise.all([
    supabase.from('offers').select('title,waitlist_enabled').eq('id', id).maybeSingle(),
    supabase.from('runa_waitlist_settings').select('allocation_mode,queue_order,hold_hours,reminder_hours,pass_on_expiry,revision')
      .eq('offer_id', id).maybeSingle()
  ]);
  if (!offer.error && !offer.data) notFound();
  const stored = (settings.data as WaitlistSettings | null) ?? defaultWaitlistSettings;
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  return (
    <section className={styles.page}>
      <Link href={`/admin/angebote/${id}#warteliste`}>Zurück zum Angebot</Link>
      <h1>Warteliste einrichten</h1>
      {offer.error || settings.error || !offer.data ? <p role="alert">Die Einstellungen konnten gerade nicht geladen werden.</p> : <>
        <h2>{offer.data.title}</h2>
        <p>Warteliste im Angebot {offer.data.waitlist_enabled ? 'aktiviert' : 'deaktiviert'}.</p>
        <p>Die Einstellungen werden für die Nachrückvorschau verwendet. Die automatische Platzvergabe ist noch deaktiviert.</p>
        {notice && <p role={meldung === 'saved' ? 'status' : 'alert'}>{notice}</p>}
        <form className={styles.card} action={saveWaitlistSettings.bind(null, id, stored.revision)}>
          <div className={`${styles.cards} ${styles.waitlistFields}`}>
            <label>Geplante Platzvergabe
              <select name="allocation_mode" defaultValue={stored.allocation_mode}>
                {Object.entries(waitlistModes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Reihenfolge
              <select name="queue_order" defaultValue={stored.queue_order}>
                {Object.entries(waitlistOrders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Reservierungsdauer in Stunden
              <input name="hold_hours" type="number" min={1} max={168} required defaultValue={stored.hold_hours} />
            </label>
            <label>Erinnerung vor Ablauf in Stunden
              <input name="reminder_hours" type="number" min={1} max={167} defaultValue={stored.reminder_hours ?? ''} />
              <small>Leer lassen, wenn keine Erinnerung vorgesehen ist.</small>
            </label>
          </div>
          <p><label><input type="checkbox" name="pass_on_expiry" defaultChecked={stored.pass_on_expiry} />
            {' '}Nach Fristablauf automatisch weitergeben
          </label></p>
          <div className={styles.attendanceActions}>
            <button type="submit">Nachrückregeln speichern</button>
            <Link href="/admin/e-mail/regeln">E-Mail-Regeln</Link>
          </div>
        </form>
      </>}
    </section>
  );
}

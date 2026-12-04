import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { formatBookingAmount, paymentMethods, paymentStatuses } from '../../../../../../lib/booking-payment-review';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { formatCalendarTimestamp } from '../../../../../../lib/zurich-calendar';
import styles from '../../../../admin-sections.module.css';
import { recordRefundEvidence } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Zahlungsbeleg abgleichen | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['saved', 'Der interne Belegabgleich wurde gespeichert.'],
  ['changed', 'Die Buchung oder der Belegabgleich hat sich inzwischen geändert. Prüfe den aktuellen Stand.'],
  ['invalid', 'Gib den erhaltenen und den bereits erstatteten Betrag ein. Prüfe auch die Bestätigung des Belegabgleichs.'],
  ['ineligible', 'Für diese Buchung kann derzeit kein Belegabgleich erfasst werden.'],
  ['unavailable', 'Der Belegabgleich konnte gerade nicht gespeichert werden.']
]);

type Evidence = {
  booking_id: string; booking_number: string; session_id: string; title: string; currency: string;
  total_price: number | null; payment_status: string; payment_method: string | null; eligible: boolean;
  revision: number; check_version: string; review: {
    received: number; previous_refunds: number; currency: string; note: string; recorded_at: string; stale: boolean; remaining: number | null;
  } | null;
};

export default async function RefundEvidencePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meldung?: string }>;
}) {
  const [{ id }, { meldung }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const { data, error } = await supabase.rpc('runa_read_refund_evidence', { p_booking: id });
  const item = error ? null : data as Evidence | null;
  if (!error && !item) notFound();
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;

  return (
    <section className={styles.page}>
      <Link href={item ? `/admin/buchungen/rueckerstattungen/${item.session_id}` : '/admin/buchungen'}>Zurück zur Rückerstattungsprüfung</Link>
      <h1>Zahlungsbeleg abgleichen</h1>
      {notice && <p role={meldung === 'saved' ? 'status' : 'alert'}>{notice}</p>}
      {item ? <div className={styles.card}>
        <h2>{item.title} · Buchung {item.booking_number}</h2>
        <p>Buchungsbetrag {formatBookingAmount(item.total_price, item.currency)} · {paymentMethods.get(item.payment_method ?? '') ?? 'Zahlungsart offen'} · {paymentStatuses.get(item.payment_status) ?? 'Zahlungsstatus prüfen'}</p>
        <p>Der Abgleich dokumentiert die Beträge aus dem Zahlungsbeleg. Eine Auszahlung ist ein eigener Schritt.</p>
        <p><Link href={`/admin/buchungen/rueckerstattungen/beleg/${id}/vorschlag`}>Rückzahlungsvorschlag öffnen</Link></p>
        {item.review && <div className={styles.session}>
          <h3>Letzter Abgleich</h3>
          <p>{formatCalendarTimestamp(item.review.recorded_at)}</p>
          <p>Erhalten {formatBookingAmount(item.review.received, item.review.currency)} · bereits erstattet {formatBookingAmount(item.review.previous_refunds, item.review.currency)}</p>
          {item.review.note && <p>{item.review.note}</p>}
          {item.review.stale ? <p role="status">Die Zahlungsdaten haben sich geändert. Beleg erneut prüfen.</p>
            : item.review.remaining === null ? <p role="status">Belegbetrag und gespeicherte Zahlungsdaten stimmen nicht überein.</p>
            : <p>Rechnerisch noch offen · {formatBookingAmount(item.review.remaining, item.currency)}</p>}
        </div>}
        {item.eligible ? (
          <form action={recordRefundEvidence.bind(null, id, item.revision, item.check_version)}>
            <p><label>Erhaltener Betrag in {item.currency} <input name="received" required inputMode="decimal"
              defaultValue={item.review?.stale ? undefined : item.review?.received} /></label></p>
            <p><label>Bereits erstatteter Betrag in {item.currency} <input name="previousRefunds" required inputMode="decimal"
              defaultValue={item.review?.stale ? undefined : item.review?.previous_refunds} /></label></p>
            <label htmlFor="refund-evidence-note">Interne Notiz</label>
            <textarea id="refund-evidence-note" name="note" rows={3} maxLength={500} className={styles.decisionNote}
              defaultValue={item.review?.stale ? undefined : item.review?.note} />
            <p><label><input type="checkbox" name="attested" required /> Ich habe beide Beträge am Zahlungsbeleg geprüft.</label></p>
            <div className={styles.attendanceActions}><button type="submit">Belegabgleich speichern</button></div>
          </form>
        ) : <p>Der Belegabgleich ist bei bezahlten und teilweise erstatteten Buchungen zu geplanten oder abgesagten Terminen verfügbar.</p>}
      </div> : <p role="alert">Der Belegabgleich konnte gerade nicht geladen werden.</p>}
    </section>
  );
}

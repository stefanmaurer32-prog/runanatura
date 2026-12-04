import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../../lib/admin-section-user';
import { formatBookingAmount, paymentMethods } from '../../../../../../../lib/booking-payment-review';
import { isLessonId } from '../../../../../../../lib/course-curriculum';
import { formatCalendarTimestamp } from '../../../../../../../lib/zurich-calendar';
import styles from '../../../../../admin-sections.module.css';
import { recordRefundProposal } from '../../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Rückzahlungsvorschlag | RUNA NATURA', robots: { index: false, follow: false } };

const stateLabels = {
  prepared: 'Zur internen Prüfung erfasst',
  confirmed: 'Intern bestätigt',
  withdrawn: 'Zurückgestellt'
};

const processingRoutes = {
  provider_review: 'Zahlungsanbieter prüfen',
  manual: 'Zahlungsweg manuell prüfen'
};

const notices = new Map([
  ['saved', 'Der Rückzahlungsvorschlag wurde gespeichert.'],
  ['changed', 'Belegabgleich oder Vorschlag haben sich geändert. Prüfe den aktuellen Stand.'],
  ['invalid', 'Der Vorschlag konnte mit diesen Angaben nicht gespeichert werden.'],
  ['ineligible', 'Für diese Buchung ist der gewählte Schritt derzeit nicht verfügbar.'],
  ['already_open', 'Für den aktuellen Belegabgleich besteht bereits ein Vorschlag.'],
  ['course_not_cancelled', 'Eine interne Bestätigung setzt einen als abgesagt erfassten Termin voraus.'],
  ['unavailable', 'Der Rückzahlungsvorschlag konnte gerade nicht gespeichert werden.']
]);

type State = keyof typeof stateLabels;
type ProcessingRoute = keyof typeof processingRoutes;
type Proposal = {
  booking_number: string; session_id: string; title: string; currency: string; payment_method: string | null;
  cancelled: boolean; original_amount: number | null; previous_refunds: number | null; available_amount: number | null;
  processing_route: ProcessingRoute; evidence_revision: number; revision: number; state: State | null; stale: boolean;
  history: { revision: number; state: State; amount: number; currency: string; payment_method: string;
    processing_route: ProcessingRoute; note: string; recorded_at: string }[];
};

const pageSize = 20;

export default async function RefundProposalPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meldung?: string; seite?: string }>;
}) {
  const [{ id }, { meldung, seite }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,4}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('runa_read_refund_proposal', { p_booking: id, p_offset: (page - 1) * pageSize });
  const item = error ? null : data as Proposal | null;
  if (!error && !item) notFound();
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const active = item?.state === 'prepared' || item?.state === 'confirmed';
  const hasAmount = item?.available_amount !== null && (item?.available_amount ?? 0) > 0;
  const canPrepare = hasAmount && (!active || item?.stale);
  const canConfirm = hasAmount && item?.state === 'prepared' && !item.stale && item.cancelled;

  return (
    <section className={styles.page}>
      <Link href={`/admin/buchungen/rueckerstattungen/beleg/${id}`}>Zurück zum Belegabgleich</Link>
      <h1>Rückzahlungsvorschlag</h1>
      {notice && <p role={meldung === 'saved' ? 'status' : 'alert'}>{notice}</p>}
      {item ? <>
        <div className={styles.card}>
          <h2>{item.title} · Buchung {item.booking_number}</h2>
          <p className={styles.status}>{item.stale ? 'Erneut prüfen' : item.state ? stateLabels[item.state] : 'Noch kein Vorschlag'}</p>
          <dl>
            <dt>Ursprüngliche Zahlungsart</dt><dd>{paymentMethods.get(item.payment_method ?? '') ?? 'Zahlungsart offen'}</dd>
            <dt>Buchungsbetrag</dt><dd>{formatBookingAmount(item.original_amount, item.currency)}</dd>
            <dt>Bereits erstattet laut Belegabgleich</dt><dd>{item.previous_refunds === null ? 'Belegabgleich ausstehend' : formatBookingAmount(item.previous_refunds, item.currency)}</dd>
            <dt>Geprüfter offener Betrag</dt><dd>{item.available_amount === null ? 'Belegabgleich und Zahlungsart prüfen' : formatBookingAmount(item.available_amount, item.currency)}</dd>
          </dl>
          <p>{processingRoutes[item.processing_route]}. Die Bestätigung dokumentiert die interne Prüfung für eine spätere Auszahlung.</p>
          {item.stale && <p>Der bisherige Vorschlag bezieht sich auf einen früheren Zahlungsstand oder Belegabgleich.</p>}
          {hasAmount && !item.cancelled && <p>Die interne Bestätigung ist nach der erfassten Terminabsage möglich.</p>}
          {(canPrepare || canConfirm || active) && <form action={recordRefundProposal.bind(null, id, item.revision, item.evidence_revision)}>
            <label htmlFor="refund-proposal-note">Interne Notiz</label>
            <textarea id="refund-proposal-note" name="note" rows={3} maxLength={500} className={styles.decisionNote} />
            <div className={styles.attendanceActions}>
              {canPrepare && <button type="submit" name="action" value="prepared">Vorschlag erfassen</button>}
              {canConfirm && <button type="submit" name="action" value="confirmed">Vorschlag intern bestätigen</button>}
              {active && <button type="submit" name="action" value="withdrawn">Vorschlag zurückstellen</button>}
            </div>
          </form>}
        </div>
        <div className={`${styles.card} ${styles.week}`}>
          <h2>Verlauf</h2>
          {item.history.length > 0 ? <ol className={styles.bookingList} aria-label="Vorschläge, neueste zuerst">
            {item.history.slice(0, pageSize).map(entry => <li key={entry.revision}>
              <strong>{stateLabels[entry.state]}</strong>
              <p>{formatCalendarTimestamp(entry.recorded_at)} · {formatBookingAmount(entry.amount, entry.currency)} · {paymentMethods.get(entry.payment_method) ?? entry.payment_method}</p>
              {entry.note && <p>{entry.note}</p>}
            </li>)}
          </ol> : <p>{page === 1 ? 'Noch keine Vermerke gespeichert.' : 'Auf dieser Seite sind keine weiteren Vermerke erfasst.'}</p>}
          {(page > 1 || item.history.length > pageSize) && <nav className={styles.weekLinks} aria-label="Seiten im Verlauf">
            {page > 1 && <Link href={`?seite=${page - 1}`}>Neuere Vermerke</Link>}
            {item.history.length > pageSize && <Link href={`?seite=${page + 1}`}>Ältere Vermerke</Link>}
          </nav>}
        </div>
      </> : <p role="alert">Der Rückzahlungsvorschlag konnte gerade nicht geladen werden.</p>}
    </section>
  );
}

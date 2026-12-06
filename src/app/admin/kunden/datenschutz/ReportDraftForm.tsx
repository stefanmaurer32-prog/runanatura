'use client';

import { useActionState, useState, useTransition } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { privacyReportOutline } from '../../../../lib/privacy-report-outline';
import { loadPrivacyBookingPage, savePrivacyReportDraft } from './actions';
import styles from './privacy.module.css';

export default function ReportDraftForm({ caseId, reference, initial, revision, date, requestType, profileText, bookings, bookingCount }: {
  caseId: string;
  reference: number | string;
  initial: string;
  revision: number;
  date: string;
  requestType: string;
  profileText: string;
  bookings: { title: string; text: string }[];
  bookingCount?: number;
}) {
  const [text, setText] = useState(initial);
  const [message, action, pending] = useActionState(savePrivacyReportDraft, '');
  const [visibleBookings, setVisibleBookings] = useState(bookings);
  const [hasMoreBookings, setHasMoreBookings] = useState(bookings.length === 25 && (bookingCount == null || bookingCount > 25));
  const [loadingBookings, startLoadingBookings] = useTransition();
  const [bookingsError, setBookingsError] = useState(false);

  function loadMoreBookings() {
    setBookingsError(false);
    startLoadingBookings(async () => {
      try {
        const page = await loadPrivacyBookingPage(caseId, visibleBookings.length);
        if (!page) {
          setBookingsError(true);
          return;
        }
        setVisibleBookings(current => [...current, ...page]);
        setHasMoreBookings(page.length === 25 && (bookingCount == null || bookingCount > visibleBookings.length + page.length));
      } catch {
        setBookingsError(true);
      }
    });
  }

  useUnsavedChanges({ hasChanges: text !== initial, saving: pending });
  const mayInsert = !text.trim() && !pending;
  const withProfile = [text.trimEnd(), profileText].filter(Boolean).join('\n\n');
  return <form action={action}>
    <input type="hidden" name="id" value={caseId} />
    <input type="hidden" name="revision" value={revision} />
    <p>Die Gliederung kann in einen leeren Entwurf eingefügt werden. Ergänze sie mit den tatsächlich geprüften Angaben.</p>
    <div>
      <button type="button" className="btn" disabled={!mayInsert}
        onClick={() => setText(privacyReportOutline({ reference, date, requestType }))}>Gliederung einfügen</button>
      <button type="button" className="btn" disabled={!mayInsert}
        onClick={() => setText(privacyReportOutline({ reference, date, requestType, noRecords: true }))}>Gliederung für keinen Datenfund einfügen</button>
    </div>
    {profileText && <details>
      <summary>Profil- und Kontodaten prüfen und übernehmen</summary>
      <p style={{ whiteSpace: 'pre-wrap' }}>{profileText}</p>
      <button type="button" className="btn"
        disabled={pending || text.includes(profileText) || withProfile.length > 24000}
        onClick={() => setText(withProfile)}>Profil- und Kontodaten an Entwurf anhängen</button>
    </details>}
    {visibleBookings.length > 0 && <details>
      <summary>Buchungsdaten prüfen und übernehmen</summary>
      {typeof bookingCount === 'number' &&
        <p>{visibleBookings.length} von {bookingCount} Buchungen geladen.</p>}
      <ul>{visibleBookings.map((booking, index) => {
        const withBooking = [text.trimEnd(), booking.text].filter(Boolean).join('\n\n');
        return <li key={index}>
          <details><summary>{booking.title}</summary>
            <p style={{ whiteSpace: 'pre-wrap' }}>{booking.text}</p>
            <button type="button" className="btn"
              disabled={pending || text.includes(booking.text) || withBooking.length > 24000}
              onClick={() => setText(withBooking)}>Buchung an Entwurf anhängen</button>
          </details>
        </li>;
      })}</ul>
      {hasMoreBookings && <button type="button" className="btn" disabled={loadingBookings}
        onClick={loadMoreBookings}>{loadingBookings ? 'Buchungen werden geladen …' : 'Weitere Buchungen laden'}</button>}
      {bookingsError && <p role="alert">Weitere Buchungen konnten nicht geladen werden.</p>}
    </details>}
    <div className={styles.fields}>
      <label>Berichtstext
        <textarea name="body" rows={10} maxLength={24000} required value={text}
          onChange={event => setText(event.target.value)} />
      </label>
    </div>
    <details>
      <summary>Vorschau des Berichtsentwurfs</summary>
      <p>Runa Natura · Datenschutzbericht · Vorgang {reference}</p>
      <p style={{ whiteSpace: 'pre-wrap' }}>{text || 'Noch kein Berichtstext eingegeben.'}</p>
    </details>
    {message && <p role="alert">{message}</p>}
    <button className="btn" disabled={pending}>Berichtsentwurf speichern</button>
  </form>;
}

'use client';

import { useActionState, useState } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { privacyReportOutline } from '../../../../lib/privacy-report-outline';
import { savePrivacyReportDraft } from './actions';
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
    {bookings.length > 0 && <details>
      <summary>Buchungsdaten prüfen und übernehmen</summary>
      {typeof bookingCount === 'number' && bookingCount > bookings.length &&
        <p>Hier sind {bookings.length} von {bookingCount} Buchungen aufgeführt. Prüfe die restlichen Buchungen in der Buchungsverwaltung.</p>}
      <ul>{bookings.map((booking, index) => {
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

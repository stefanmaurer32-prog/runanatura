'use client';

import { useState } from 'react';
import Link from 'next/link';
import { logPrivacyDeadlineNotice } from './actions';
import styles from './privacy.module.css';

export default function DeadlineNoticePreview({ caseId, reference, dueOn, receivedOn, today, template }: {
  caseId: string;
  reference: string | number;
  dueOn: string;
  receivedOn: string;
  today: string;
  template: { id: string; subject: string; body: string; released: boolean };
}) {
  const [newDeadline, setNewDeadline] = useState('');
  const [reason, setReason] = useState('');
  const isLater = /^\d{4}-\d{2}-\d{2}$/.test(newDeadline) && newDeadline > dueOn;
  const formattedDeadline = newDeadline.split('-').reverse().join('.');
  const details = `${reason.trim()}\n\nWir melden uns bis zum ${formattedDeadline} bei dir.`;
  const detailsToken = '[Verzögerungsdetails]';
  const body = template.body.includes(detailsToken)
    ? template.body.replaceAll(detailsToken, () => details)
    : [template.body, details].join('\n\n');
  const preview = isLater && reason.trim()
    ? `Betreff: ${template.subject} (Vorgang ${reference})\n\n${body}`
    : '';

  return <details>
    <summary>Mitteilung bei Verzögerung vorbereiten</summary>
    <p><Link href={`/admin/e-mail/${encodeURIComponent(template.id)}`}>E-Mail-Vorlage bearbeiten</Link>
      {' · '}{template.released ? 'Freigegebene Fassung' : 'Entwurf'}</p>
    <p>In der Vorlage setzt <code>{detailsToken}</code> die Begründung und die neue Frist an dieser Stelle ein.</p>
    <div className={styles.fields}>
      <label>Neue Bearbeitungsfrist
        <input type="date" value={newDeadline} onChange={event => setNewDeadline(event.target.value)} />
      </label>
      <label>Begründung für den Kunden
        <textarea rows={3} maxLength={2000} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      {newDeadline && !isLater && <p role="status">Wähle ein Datum nach der aktuell gespeicherten Frist.</p>}
      {preview && <label>E-Mail-Vorschau zum Kopieren
        <textarea readOnly rows={12} value={preview} />
      </label>}
    </div>
    {preview && <form key={preview} action={logPrivacyDeadlineNotice}>
      <input type="hidden" name="id" value={caseId} />
      <input type="hidden" name="previous_due_on" value={dueOn} />
      <input type="hidden" name="new_due_on" value={newDeadline} />
      <div className={styles.fields}>
        <label>Versanddatum
          <input type="date" name="notice_sent_on" min={receivedOn} max={today < newDeadline ? today : newDeadline}
            defaultValue={today <= newDeadline ? today : undefined} required />
        </label>
      </div>
      <label><input type="checkbox" name="confirm" value="yes" required /> Ich habe die Mitteilung mit dieser Frist bereits versendet.</label>
      <p><button className="btn">Versand dokumentieren und neue Frist speichern</button></p>
    </form>}
  </details>;
}

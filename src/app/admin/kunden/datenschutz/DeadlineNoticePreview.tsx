'use client';

import { useState } from 'react';
import styles from './privacy.module.css';

export default function DeadlineNoticePreview({ reference, dueOn }: {
  reference: string | number;
  dueOn: string;
}) {
  const [newDeadline, setNewDeadline] = useState('');
  const [reason, setReason] = useState('');
  const isLater = /^\d{4}-\d{2}-\d{2}$/.test(newDeadline) && newDeadline > dueOn;
  const formattedDeadline = newDeadline.split('-').reverse().join('.');
  const preview = isLater && reason.trim() ? [
    `Betreff: Neue Bearbeitungsfrist für dein Datenschutzbegehren (Vorgang ${reference})`,
    'Hallo',
    'Für die Bearbeitung deines Datenschutzbegehrens benötigen wir mehr Zeit.',
    reason.trim(),
    `Wir melden uns bis zum ${formattedDeadline} bei dir.`,
    'Freundliche Grüsse\nRuna Natura',
  ].join('\n\n') : '';

  return <details>
    <summary>Mitteilung bei Verzögerung vorbereiten</summary>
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
    <p>Die Vorschau ändert die Fallfrist nicht. Speichere die neue Frist separat im Bearbeitungsstand.</p>
  </details>;
}

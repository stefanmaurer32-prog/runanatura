'use client';

import { useActionState, useState } from 'react';
import { savePrivacyReportDraft } from './actions';
import styles from './privacy.module.css';

export default function ReportDraftForm({ caseId, reference, initial, revision }: {
  caseId: string;
  reference: number | string;
  initial: string;
  revision: number;
}) {
  const [text, setText] = useState(initial);
  const [message, action, pending] = useActionState(savePrivacyReportDraft, '');
  return <form action={action}>
    <input type="hidden" name="id" value={caseId} />
    <input type="hidden" name="revision" value={revision} />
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

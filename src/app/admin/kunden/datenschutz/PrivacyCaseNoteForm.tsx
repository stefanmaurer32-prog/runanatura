'use client';

import { useActionState, useState } from 'react';
import { savePrivacyCaseNote } from './actions';
import styles from './privacy.module.css';

export default function PrivacyCaseNoteForm({ caseId }: { caseId: string }) {
  const [body, setBody] = useState('');
  const [error, action, pending] = useActionState(savePrivacyCaseNote, '');
  return <form action={action}>
    <input type="hidden" name="id" value={caseId} />
    <div className={styles.fields}>
      <label>Interne Notiz
        <textarea name="body" value={body} onChange={event => setBody(event.target.value)}
          rows={4} maxLength={2000} required />
      </label>
    </div>
    {error && <p role="alert">{error}</p>}
    <button className="btn" disabled={pending || !body.trim()}>Interne Notiz speichern</button>
  </form>;
}

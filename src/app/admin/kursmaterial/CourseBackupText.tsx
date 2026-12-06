'use client';

import { useState } from 'react';
import styles from '../../mitglieder/members.module.css';

export default function CourseBackupText({ label, text }: { label: string; text: string }) {
  const [status, setStatus] = useState<'copied' | 'manual' | null>(null);

  if (!text) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return <>
    <p className={styles.materialText}>{text}</p>
    <button type="button" className={styles.secondary} onClick={copy}>{label} kopieren</button>
    {status === 'copied' && <span role="status">{label} kopiert.</span>}
    {status === 'manual' && <label>
      {label} manuell kopieren
      <textarea value={text} readOnly onFocus={event => event.currentTarget.select()} />
    </label>}
  </>;
}

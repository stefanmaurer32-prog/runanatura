'use client';

import { useRef, useState } from 'react';
import styles from '../../members.module.css';

export default function JournalEntrySharing({ title, note }: { title: string; note: string }) {
  const [open, setOpen] = useState(false);

  return <details className={styles.savedPreview} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Auszug aus Eintrag teilen</summary>
    {open && <JournalExcerptEditor title={title} note={note} />}
  </details>;
}

function JournalExcerptEditor({ title, note }: { title: string; note: string }) {
  const [excerpt, setExcerpt] = useState('');
  const [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false);
  const excerptField = useRef<HTMLTextAreaElement>(null);
  const hasText = Boolean(excerpt.trim());

  async function copyExcerpt() {
    setNotice('');
    try {
      await navigator.clipboard.writeText(excerpt);
      setNotice('Der Auszug wurde kopiert.');
    } catch {
      excerptField.current?.focus();
      excerptField.current?.select();
      setNotice('Du kannst den markierten Text selbst kopieren.');
    }
  }

  async function shareExcerpt() {
    setNotice('');
    if (typeof navigator.share !== 'function' || navigator.canShare?.({ text: excerpt }) === false) {
      setNotice('Auf diesem Gerät kannst du den Auszug kopieren oder als Textdatei herunterladen.');
      return;
    }
    setSharing(true);
    try {
      await navigator.share({ text: excerpt });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setNotice('Das Teilen konnte gerade nicht gestartet werden.');
      }
    } finally {
      setSharing(false);
    }
  }

  function downloadExcerpt() {
    const url = URL.createObjectURL(new Blob([excerpt], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tagebuch-auszug.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Der Download wurde gestartet.');
  }

  return <>
    <p>Du entscheidest, welcher Text im Auszug steht. Änderungen hier gelten nur für den Auszug.</p>
    <button type="button" className={styles.secondary} disabled={excerpt.length > 0} onClick={() => {
      setExcerpt([title, note].filter(Boolean).join('\n\n'));
      excerptField.current?.focus();
    }}>{note ? 'Titel und Notiz übernehmen' : 'Titel übernehmen'}</button>
    <label>
      Text zum Teilen
      <textarea ref={excerptField} rows={5} maxLength={2700} value={excerpt} onChange={event => {
        setExcerpt(event.target.value);
        setNotice('');
      }} />
    </label>
    <div className={styles.materialActions}>
      <button type="button" className={styles.secondary} disabled={!hasText} onClick={copyExcerpt}>Auszug kopieren</button>
      <button type="button" className={styles.secondary} disabled={!hasText} onClick={downloadExcerpt}>Als Textdatei herunterladen</button>
      <button type="button" className={styles.secondary} disabled={!hasText || sharing} onClick={shareExcerpt}>Über das Gerät teilen</button>
    </div>
    <div role="status">{notice && <p>{notice}</p>}</div>
  </>;
}

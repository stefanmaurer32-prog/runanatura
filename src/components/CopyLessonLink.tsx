'use client';

import { useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CopyLessonLink({ href }: { href: string }) {
  const [manualLink, setManualLink] = useState('');
  const [copied, setCopied] = useState(false);

  async function copy() {
    const url = new URL(href, window.location.origin).href;
    setCopied(false);
    try {
      await navigator.clipboard.writeText(url);
      setManualLink('');
      setCopied(true);
    } catch {
      setManualLink(url);
    }
  }

  return <>
    <button type="button" className={styles.secondary} onClick={copy}>Lektionslink kopieren</button>
    {copied && <span role="status">Lektionslink kopiert.</span>}
    {manualLink && <label className={styles.lessonLinkField}>Link zum manuellen Kopieren
      <input type="url" value={manualLink} readOnly onFocus={event => event.currentTarget.select()} />
    </label>}
  </>;
}

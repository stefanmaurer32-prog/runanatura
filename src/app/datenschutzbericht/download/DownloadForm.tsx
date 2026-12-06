'use client';

import { useEffect, useState } from 'react';
import styles from '../../mitglieder/members.module.css';

export default function DownloadForm() {
  const [token, setToken] = useState('');
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (/^[A-Za-z0-9_-]{43}$/.test(value)) {
      setToken(value);
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  return <form action="/datenschutzbericht/download/datei" method="post">
    <input type="hidden" name="token" value={token} />
    <label>Zugangscode<input name="code" autoComplete="off" maxLength={16} required /></label>
    <button className={styles.primary} disabled={!token}>Bericht herunterladen</button>
    {!token && <p>Öffne den vollständigen Downloadlink, um den Bericht abzurufen.</p>}
  </form>;
}

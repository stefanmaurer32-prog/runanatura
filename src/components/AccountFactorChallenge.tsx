'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '../lib/supabase/client';
import styles from './AccountSecurity.module.css';

export type AuthenticatorChoice = { id: string; label: string };

export default function AccountFactorChallenge({ factors, destination }: {
  factors: AuthenticatorChoice[];
  destination: string;
}) {
  const [supabase] = useState(createClient);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const code = fields.get('code');
    const factorId = fields.get('factor');
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)
      || typeof factorId !== 'string' || !factors.some(factor => factor.id === factorId)) return;

    setPending(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (!error) {
        window.location.replace(destination);
        return;
      }
      setMessage('Der Code konnte nicht bestätigt werden. Verwende den aktuellen Code aus deiner App.');
    } catch {
      setMessage('Der Code konnte nicht bestätigt werden. Versuche es erneut.');
    } finally {
      setPending(false);
    }
  }

  return <form className={styles.card} method="post" onSubmit={verify}>
    <div className={styles.fields}>
      {factors.length > 1 ? <label>Authenticator
        <select name="factor" disabled={pending}>{factors.map(factor =>
          <option key={factor.id} value={factor.id}>{factor.label}</option>)}</select>
      </label> : <input type="hidden" name="factor" value={factors[0]?.id ?? ''} />}
      <label>Code aus der Authenticator-App
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
          maxLength={6} required disabled={pending} />
      </label>
    </div>
    {message && <p role="alert">{message}</p>}
    <button className="btn" disabled={pending}>Code bestätigen</button>
  </form>;
}

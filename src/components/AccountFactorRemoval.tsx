'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '../lib/supabase/client';

export default function AccountFactorRemoval({ factorId }: { factorId: string }) {
  const [supabase] = useState(createClient);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || new FormData(event.currentTarget).get('confirm') !== 'yes') return;
    setPending(true);
    setError('');
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (!error) {
        window.location.reload();
        return;
      }
      setError('Die Authenticator-App konnte nicht entfernt werden.');
    } catch {
      setError('Die Authenticator-App konnte nicht entfernt werden.');
    } finally {
      setPending(false);
    }
  }

  return <details>
    <summary>Authenticator-App entfernen</summary>
    <form method="post" onSubmit={remove}>
      <p><label><input type="checkbox" name="confirm" value="yes" required disabled={pending} /> Ich möchte diese Authenticator-App vom Konto entfernen.</label></p>
      {error && <p role="alert">{error}</p>}
      <button className="btn" disabled={pending}>Authenticator-App entfernen</button>
    </form>
  </details>;
}

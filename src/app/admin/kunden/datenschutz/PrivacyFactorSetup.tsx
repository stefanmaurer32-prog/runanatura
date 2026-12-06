'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '../../../../lib/supabase/client';
import styles from '../../admin-sections.module.css';
import layout from './privacy.module.css';

type Setup = { factorId: string; qrCode: string; secret: string };

export default function PrivacyFactorSetup() {
  const [supabase] = useState(createClient);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const password = new FormData(form).get('password');
    form.reset();
    if (typeof password !== 'string' || !password) return;

    setBusy(true);
    setMessage('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.email) {
        setMessage('Melde dich erneut im Adminbereich an.');
        return;
      }
      const login = await supabase.auth.signInWithPassword({ email: user.email, password });
      if (login.error || login.data.user?.id !== user.id) {
        setMessage('Das Passwort konnte nicht bestätigt werden.');
        return;
      }

      const assurance = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assurance.error || assurance.data.currentLevel !== 'aal1') {
        setMessage('Der Anmeldestatus konnte nicht geprüft werden. Lade die Seite neu.');
        return;
      }
      if (assurance.data.nextLevel === 'aal2') {
        window.location.reload();
        return;
      }

      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Runa Natura' });
      if (error || !data || !data.totp.qr_code.startsWith('data:image/svg+xml')) {
        setMessage('Die Einrichtung konnte nicht gestartet werden. Versuche es erneut.');
        return;
      }
      setSetup({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    } catch {
      setMessage('Die Einrichtung konnte nicht gestartet werden. Versuche es erneut.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!setup || busy) return;
    const code = new FormData(event.currentTarget).get('code');
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return;

    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.factorId, code });
      if (error) {
        setMessage('Der Code konnte nicht bestätigt werden. Verwende den aktuellen Code aus deiner App.');
        return;
      }
      setSetup(null);
      window.location.reload();
    } catch {
      setMessage('Der Code konnte nicht bestätigt werden. Versuche es erneut.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!setup || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: setup.factorId });
      if (error) {
        setMessage('Die Einrichtung konnte nicht abgebrochen werden. Lade die Seite neu, falls du den Code bereits bestätigt hast.');
        return;
      }
      setSetup(null);
    } catch {
      setMessage('Die Einrichtung konnte nicht abgebrochen werden. Versuche es erneut.');
    } finally {
      setBusy(false);
    }
  }

  return <section className={styles.card} aria-labelledby="privacy-factor-setup">
    <h2 id="privacy-factor-setup">Authenticator-App einrichten</h2>
    {message && <p role="alert">{message}</p>}
    {setup ? <>
      <p>Scanne den QR-Code in deiner Authenticator-App und gib danach den angezeigten sechsstelligen Code ein.</p>
      {/* The temporary QR code is a sensitive data URL supplied by Supabase. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={setup.qrCode} width={200} height={200} alt="QR-Code zum Einrichten der Authenticator-App" />
      <details>
        <summary>Einrichtungsschlüssel manuell eingeben</summary>
        <code style={{ overflowWrap: 'anywhere' }}>{setup.secret}</code>
      </details>
      <form method="post" onSubmit={verify}>
        <div className={layout.fields}>
          <label>Code aus der Authenticator-App
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
              maxLength={6} required disabled={busy} />
          </label>
        </div>
        <button className="btn" disabled={busy}>Einrichtung bestätigen</button>
        {' '}<button type="button" disabled={busy} onClick={cancel}>Abbrechen</button>
      </form>
    </> : <form method="post" onSubmit={start}>
      <p>Bestätige dein Admin-Passwort, um den QR-Code für dein Konto zu erstellen.</p>
      <div className={layout.fields}>
        <label>Admin-Passwort
          <input name="password" type="password" autoComplete="current-password" required disabled={busy} />
        </label>
      </div>
      <button className="btn" disabled={busy}>QR-Code erstellen</button>
    </form>}
  </section>;
}

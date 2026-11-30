'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '../../../lib/supabase/client';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const supabase = createClient();

      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError('E-Mail-Adresse oder Passwort ungültig.');
        return;
      }

      window.location.replace('/admin');
    } catch {
      setError('Die Anmeldung ist momentan nicht möglich.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      style={{
        maxWidth: '440px',
        margin: '50px auto',
        padding: '35px',
        background: 'rgba(255,255,255,0.85)',
        border: '1px solid #B6C0A1',
        borderRadius: '25px',
        textAlign: 'center',
      }}
    >
      <img
        src="/images/logo.png"
        alt="RUNA NATURA"
        style={{
          width: '220px',
          marginBottom: '20px',
        }}
      />

      <h2>Administration</h2>
      <p>Willkommen zurück.</p>

      <form onSubmit={handleLogin}>
        <input
          type="email"
          placeholder="E-Mail-Adresse"
          aria-label="E-Mail-Adresse"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{
            width: '100%',
            padding: '14px',
            marginBottom: '15px',
            border: '1px solid #B6C0A1',
            borderRadius: '12px',
          }}
        />

        <input
          type="password"
          placeholder="Passwort"
          aria-label="Passwort"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{
            width: '100%',
            padding: '14px',
            marginBottom: '15px',
            border: '1px solid #B6C0A1',
            borderRadius: '12px',
          }}
        />

        {error && (
          <p role="alert" style={{ color: '#A33B3B' }}>
            {error}
          </p>
        )}

        <button
          className="btn"
          type="submit"
          disabled={loading}
          style={{ width: '100%' }}
        >
          {loading ? 'Anmeldung läuft ...' : 'Anmelden'}
        </button>
      </form>

      <p style={{ fontSize: '12px', marginTop: '25px' }}>
        Geschützter Administrationsbereich
      </p>

      <a href="/">← Zurück zur Website</a>
    </section>
  );
}

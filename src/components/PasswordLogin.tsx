'use client';

import { useState, type FormEvent } from 'react';
import { createClient } from '../lib/supabase/client';
import type { sessionChangeAccountPath } from '../lib/session-change';

type LoginDestination = '/admin' | '/mitglieder' | '/mitglieder/einladung' | '/mitglieder/kompass-uebernehmen'
  | `/mitglieder/kursmaterial/${string}`
  | typeof sessionChangeAccountPath | `${typeof sessionChangeAccountPath}?antwort=${string}`;

export default function PasswordLogin({ title, destination, introduction = 'Willkommen zurück.' }: {
  title: string;
  destination: LoginDestination;
  introduction?: string;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setError('');

    try {
      const supabase = createClient();

      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password: password,
        });

      if (loginError) {
        setError(
          'Supabase: ' + loginError.message
        );
        return;
      }

      if (!data.user || !data.session) {
        setError(
          'Anmeldung fehlgeschlagen: Keine Sitzung vorhanden.'
        );
        return;
      }

      window.location.replace(destination);

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unbekannter Verbindungsfehler.'
      );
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

      <h1>{title}</h1>

      <p>{introduction}</p>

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
          type={showPassword ? 'text' : 'password'}
          placeholder="Passwort"
          aria-label="Passwort"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{
            width: '100%',
            padding: '14px',
            marginBottom: '10px',
            border: '1px solid #B6C0A1',
            borderRadius: '12px',
          }}
        />

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
            marginBottom: '20px',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) =>
              setShowPassword(e.target.checked)
            }
          />

          Passwort anzeigen
        </label>

        {error && (
          <div
            role="alert"
            style={{
              background: '#FCE8E8',
              color: '#A33B3B',
              border: '1px solid #E5B4B4',
              borderRadius: '12px',
              padding: '15px',
              marginBottom: '20px',
              fontSize: '14px',
              overflowWrap: 'anywhere',
            }}
          >
            {error}
          </div>
        )}

        <button
          className="btn"
          type="submit"
          disabled={loading}
          style={{
            width: '100%',
            opacity: loading ? 0.6 : 1,
          }}
        >
          {loading
            ? 'Anmeldung läuft ...'
            : 'Anmelden'}
        </button>

      </form>

      {destination === '/mitglieder' && (
        <p><a href="/mitglieder/einladung">Einladung einlösen</a></p>
      )}

      <p
        style={{
          fontSize: '12px',
          marginTop: '25px',
          color: '#536B32',
        }}
      >
        Geschützter Bereich
      </p>

      <a href="/">
        ← Zurück zur Website
      </a>

    </section>
  );
}

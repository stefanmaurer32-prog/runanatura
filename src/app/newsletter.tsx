'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

export default function Newsletter() {
  const [message, setMessage] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage(
      'Die Newsletter-Anmeldung ist momentan noch nicht verfügbar.'
    );
  }

  return (
    <section className="newsletter">

      <img
        src="/images/gift.png"
        alt="Mein Geschenk für dich"
      />

      <div>
        <h2>Mein Geschenk für dich</h2>

        <p>
          Melde dich zu meinem Newsletter an
          und erhalte dein gratis E-Book.
        </p>
      </div>

      <form onSubmit={handleSubmit}>

        <input
          type="email"
          name="email"
          placeholder="Deine E-Mail-Adresse"
          aria-label="Deine E-Mail-Adresse"
          required
        />

        <button
          type="submit"
          className="btn"
        >
          Jetzt anmelden →
        </button>

        <small role="status">
          {message}
        </small>

      </form>

    </section>
  );
}

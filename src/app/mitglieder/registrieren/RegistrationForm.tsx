'use client';

import { useActionState } from 'react';
import styles from '../members.module.css';
import { registerMember, type RegistrationState } from './actions';

type DocumentLink = { id: string; url: string; version: string };
const initial: RegistrationState = {};

export default function RegistrationForm({ terms, privacy }: {
  terms: DocumentLink;
  privacy: DocumentLink;
}) {
  const [state, action, pending] = useActionState(registerMember, initial);
  return (
    <form action={action}>
      <label>Vorname<input name="first_name" autoComplete="given-name" required maxLength={80} /></label>
      <label>Nachname<input name="last_name" autoComplete="family-name" required maxLength={80} /></label>
      <label>E-Mail-Adresse<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
      <label>Passwort<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} /></label>
      <label>Passwort wiederholen<input name="passwordConfirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={72} /></label>
      <input type="hidden" name="terms_document_id" value={terms.id} />
      <input type="hidden" name="privacy_document_id" value={privacy.id} />
      <label className={styles.memberConsent}>
        <input type="checkbox" name="terms" required />
        <span>Ich akzeptiere die <a href={terms.url} target="_blank" rel="noreferrer">AGB (Version {terms.version})</a>.</span>
      </label>
      <label className={styles.memberConsent}>
        <input type="checkbox" name="privacy" required />
        <span>Ich habe die <a href={privacy.url} target="_blank" rel="noreferrer">Datenschutzerklärung (Version {privacy.version})</a> gelesen.</span>
      </label>
      {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
      <button type="submit" className={styles.primary} disabled={pending}>
        {pending ? 'Wird verarbeitet …' : 'Kostenlos registrieren'}
      </button>
    </form>
  );
}

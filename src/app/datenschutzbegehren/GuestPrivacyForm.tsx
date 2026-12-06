'use client';

import { useActionState } from 'react';
import { memberPrivacyKinds } from '../../lib/member-privacy-request';
import styles from '../mitglieder/members.module.css';
import { submitGuestPrivacyRequest } from './actions';

export default function GuestPrivacyForm() {
  const [message, action, pending] = useActionState(submitGuestPrivacyRequest, '');
  return <form action={action}>
    <label>Vorname<input name="firstName" autoComplete="given-name" maxLength={120} required /></label>
    <label>Nachname<input name="lastName" autoComplete="family-name" maxLength={120} required /></label>
    <label>E-Mail-Adresse<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Art des Datenschutzbegehrens
      <select name="kind">{Object.entries(memberPrivacyKinds).map(([kind, label]) =>
        <option key={kind} value={kind}>{label}</option>)}</select>
    </label>
    <label>Anschrift (freiwillig, falls erforderlich)<textarea name="contact_address" autoComplete="street-address" rows={3} maxLength={500} /></label>
    <label>Freiwillige Bemerkungen<textarea name="message" rows={4} maxLength={1500} /></label>
    <div hidden aria-hidden="true"><label>Zusätzlicher Kontakt<input name="extraContact" tabIndex={-1} autoComplete="off" /></label></div>
    <button type="submit" className={styles.primary} disabled={pending}>Begehren einreichen</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

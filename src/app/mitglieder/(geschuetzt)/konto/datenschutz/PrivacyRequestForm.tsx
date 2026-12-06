'use client';

import { useActionState } from 'react';
import { memberPrivacyKinds } from '../../../../../lib/member-privacy-request';
import styles from '../../../members.module.css';
import { submitMemberPrivacyRequest } from './actions';

export default function PrivacyRequestForm() {
  const [message, action, pending] = useActionState(submitMemberPrivacyRequest, '');

  return <form action={action}>
    <label>Art des Datenschutzbegehrens
      <select name="kind" defaultValue="access">
        {Object.entries(memberPrivacyKinds).map(([kind, title]) =>
          <option key={kind} value={kind}>{title}</option>
        )}
      </select>
    </label>
    <label>Anschrift (freiwillig, falls erforderlich)<textarea name="contact_address" autoComplete="street-address" rows={3} maxLength={500} /></label>
    <label>Freiwillige Bemerkungen
      <textarea name="message" maxLength={1500} rows={4} />
    </label>
    <button type="submit" className={styles.primary} disabled={pending}>Begehren einreichen</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

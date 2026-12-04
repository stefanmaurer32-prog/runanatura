'use client';

import { useActionState, useRef, useState } from 'react';

import { issueInvitation, type IssueInvitationState } from './actions';
import styles from '../../mitglieder/members.module.css';

const initialState: IssueInvitationState = { status: 'idle' };

export default function CreateInvitation() {
  const [state, action, pending] = useActionState(issueInvitation, initialState);
  const [copiedCode, setCopiedCode] = useState('');
  const codeField = useRef<HTMLInputElement>(null);

  async function copyInvitation() {
    if (state.status !== 'created') return;
    try {
      await navigator.clipboard.writeText(
        `Öffne ${window.location.origin}/mitglieder/einladung und gib diesen Einladungscode ein: ${state.code}`
      );
      setCopiedCode(state.code);
    } catch {
      codeField.current?.focus();
      codeField.current?.select();
    }
  }

  return (
    <section className={styles.profile}>
      <h2>Neue Einladung</h2>
      <form action={action}>
        <label>
          <span>E-Mail-Adresse des Mitglieds</span>
          <input name="email" required type="email" autoComplete="off" maxLength={254} />
        </label>
        <button type="submit" className={styles.primary} disabled={pending}>
          {pending ? 'Wird erstellt …' : 'Einladungscode erstellen'}
        </button>
      </form>

      {state.status === 'created' && (
        <div className={styles.notice}>
          <p role="status">Der Code für {state.email} ist 24 Stunden gültig. Kopiere ihn jetzt und gib ihn persönlich weiter.</p>
          <label>
            <span>Einladungscode</span>
            <input ref={codeField} value={state.code} readOnly />
          </label>
          <div className={styles.materialActions}>
            <button type="button" className={styles.secondary} onClick={copyInvitation}>
              Einladung kopieren
            </button>
            <a href="/mitglieder/einladung" target="_blank" rel="noreferrer">Seite zum Einlösen öffnen</a>
            {copiedCode === state.code && <span role="status">Einladung kopiert.</span>}
          </div>
        </div>
      )}
      {state.status === 'error' && <p role="alert">{state.message}</p>}
    </section>
  );
}

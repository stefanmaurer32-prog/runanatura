'use client';

import { useActionState } from 'react';
import styles from '../members.module.css';
import { redeemInvitation, type RedeemInvitationState } from './actions';

const initialState: RedeemInvitationState = {};

export default function RedeemInvitation({ signedIn }: { signedIn: boolean }) {
  const [state, action, pending] = useActionState(redeemInvitation, initialState);

  return (
    <div className={styles.profile}>
      <form action={action}>
        <label>
          <span>Einladungscode</span>
          <input name="code" required maxLength={32} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} />
        </label>
        {!signedIn && (
          <>
            <label>
              <span>Neues Passwort</span>
              <input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" />
            </label>
            <label>
              <span>Passwort wiederholen</span>
              <input name="passwordConfirmation" type="password" required minLength={12} maxLength={72} autoComplete="new-password" />
            </label>
          </>
        )}
        <button type="submit" className={styles.primary} disabled={pending}>
          {pending ? 'Wird eingelöst …' : 'Einladung einlösen'}
        </button>
        {state.error && <p role="alert">{state.error}</p>}
      </form>
    </div>
  );
}

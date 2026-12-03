'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';

import type { LegalDocumentType } from '../../../../../lib/legal-documents';
import { publishTestDocument, type PublicationState } from './actions';
import styles from '../editor.module.css';

const initialState: PublicationState = { status: 'idle' };

export default function PublicationForm({
  documentType,
  revisionToken
}: {
  documentType: LegalDocumentType;
  revisionToken: string;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [state, action, pending] = useActionState(
    publishTestDocument.bind(null, documentType, revisionToken),
    initialState
  );
  const base = `/admin/rechtliches/${documentType}`;
  if (state.status === 'published' || state.status === 'existing') {
    const { version } = state;
    return (
      <div className={styles.notice} role="status">
        <p>
          {state.status === 'published'
            ? `Testversion ${version} wurde veröffentlicht.`
            : `Dieser Entwurf wurde bereits als Testversion ${version} veröffentlicht.`}
        </p>
        <div className={styles.actionGrid}>
          <a className={styles.primaryButton} href={`/rechtliches/${documentType}/${encodeURIComponent(version)}`}>
            Testversion ansehen
          </a>
          <a className={styles.secondaryButton} href={`${base}/historie`}>
            Versionshistorie
          </a>
        </div>
      </div>
    );
  }

  if (state.status === 'stale' || state.status === 'blocked' || state.status === 'uncertain') {
    return (
      <div className={styles.notice} role="alert">
        <p>{state.message}</p>
        {state.status === 'stale' && <a href={`${base}/freigabe`}>Aktuellen Entwurf laden</a>}
        {state.status === 'uncertain' && <Link href={`${base}/historie`}>Versionshistorie ansehen</Link>}
        {state.status === 'blocked' && <Link href={base}>Zurück zum Entwurf</Link>}
      </div>
    );
  }

  return (
    <form action={action} className={styles.actionPanel}>
      <label className={styles.checkboxLabel}>
        <input
          type="checkbox"
          name="confirmed"
          required
          checked={confirmed}
          disabled={pending}
          onChange={event => setConfirmed(event.target.checked)}
        />
        <span>Ich habe die Vorschau geprüft und gebe diese Fassung auf dem Render-Teststand frei.</span>
      </label>
      <div className={styles.actionGrid}>
        <button className={styles.primaryButton} type="submit" disabled={!confirmed || pending}>
          {pending ? 'Testversion wird veröffentlicht …' : 'Testversion veröffentlichen'}
        </button>
        <Link className={styles.secondaryButton} href={base}>Entwurf bearbeiten</Link>
      </div>
      {state.status === 'unconfirmed' && <p role="alert">{state.message}</p>}
    </form>
  );
}

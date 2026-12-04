'use client';

import { useActionState } from 'react';
import styles from '../../mitglieder/members.module.css';
import { changeEmailTemplate } from './actions';

export default function TemplateAction({ id, revision, operation, label, historyRevision = null }: {
  id: string; revision: number; operation: Parameters<typeof changeEmailTemplate>[2]; label: string; historyRevision?: number | null;
}) {
  const [error, action, pending] = useActionState(changeEmailTemplate.bind(null, id, revision, operation, historyRevision), '');
  return (
    <form action={action}>
      <button className={operation === 'release' ? styles.primary : styles.secondary} disabled={pending}>
        {pending ? 'Wird gespeichert …' : label}
      </button>
      {error && <p className={styles.notice} role="alert">{error}</p>}
    </form>
  );
}

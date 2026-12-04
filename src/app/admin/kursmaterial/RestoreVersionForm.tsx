'use client';

import { useFormStatus } from 'react-dom';
import styles from '../../mitglieder/members.module.css';

function RestoreButton() {
  const { pending } = useFormStatus();
  return <button className={styles.secondary} type="submit" disabled={pending}>
    {pending ? 'Wird übernommen …' : 'Als Entwurf übernehmen'}
  </button>;
}

export default function RestoreVersionForm({ action }: { action: () => Promise<void> }) {
  return <form action={action} onSubmit={event => {
    if (!window.confirm('Diese Fassung als Entwurf übernehmen? Ungespeicherte Änderungen im Editor gehen dabei verloren.')) {
      event.preventDefault();
    }
  }}>
    <RestoreButton />
  </form>;
}

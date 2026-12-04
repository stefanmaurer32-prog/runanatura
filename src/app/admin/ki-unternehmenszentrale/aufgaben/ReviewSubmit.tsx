'use client';

import { useFormStatus } from 'react-dom';
import styles from '../../../mitglieder/members.module.css';

export default function ReviewSubmit() {
  const { pending } = useFormStatus();
  return <button className={styles.primary} disabled={pending}>{pending ? 'Agenten arbeiten …' : 'Agentenlauf starten'}</button>;
}

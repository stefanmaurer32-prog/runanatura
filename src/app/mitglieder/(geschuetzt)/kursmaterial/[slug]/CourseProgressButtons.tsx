'use client';

import { useFormStatus } from 'react-dom';
import styles from '../../../members.module.css';

export default function CourseProgressButtons({ label, completed, continueTo, continueLabel }: {
  label: string;
  completed: boolean;
  continueTo?: string;
  continueLabel?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <>
      <div className={styles.materialActions}>
        <button type="submit" className={completed ? styles.secondary : styles.primary} disabled={pending}>{label}</button>
        {continueTo && (
          <button type="submit" className={styles.secondary} name="weiter" value={continueTo} disabled={pending}>
            {continueLabel ?? (continueTo === 'uebersicht' ? 'Abschliessen und zur Übersicht' : 'Abschliessen und weiterlernen')}
          </button>
        )}
      </div>
      <span role="status">{pending ? 'Lernfortschritt wird gespeichert …' : ''}</span>
    </>
  );
}

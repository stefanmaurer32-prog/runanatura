import type { ReactNode } from 'react';
import styles from './CmsFaq.module.css';

export default function CmsFaq({ question, answer, children }: {
  question?: string | null;
  answer?: string | null;
  children?: ReactNode;
}) {
  if (!question?.trim() || !answer?.trim()) return null;

  return (
    <details className={styles.item}>
      <summary>{question}</summary>
      <div className={styles.answer}>
        <p>{answer}</p>
        {children}
      </div>
    </details>
  );
}

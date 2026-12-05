'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export type ReviewFlashcard = {
  front: string;
  back: string;
  lessonTitle: string;
  lessonHref: string;
};

export default function CourseFlashcardReview({ cards }: { cards: ReviewFlashcard[] }) {
  const [position, setPosition] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const answerId = useId();
  const card = cards[position];
  if (!card) return null;

  const last = position === cards.length - 1;

  function goTo(index: number) {
    setRevealed(false);
    setPosition(index);
  }

  return (
    <details className={styles.savedPreview}>
      <summary>Lernkarten wiederholen · {cards.length}</summary>
      <div className={styles.courseCallout}>
        <div aria-live="polite" aria-atomic="true">
          <p>Karte {position + 1} von {cards.length}</p>
          <p className={styles.materialText}><strong>{card.front}</strong></p>
        </div>
        <p><Link href={card.lessonHref} prefetch={false}>{card.lessonTitle}</Link></p>
        <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} aria-expanded={revealed} aria-controls={answerId}
            onClick={() => setRevealed(current => !current)}>
            {revealed ? 'Rückseite verdecken' : 'Rückseite aufdecken'}
          </button>
        </div>
        <div id={answerId} hidden={!revealed}>
          <p className={styles.materialText}>{revealed ? card.back : null}</p>
        </div>
        {cards.length > 1 && <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} disabled={position === 0} onClick={() => goTo(position - 1)}>
            Vorherige Karte
          </button>
          <button type="button" className={styles.secondary} onClick={() => goTo(last ? 0 : position + 1)}>
            {last ? 'Von vorne beginnen' : 'Nächste Karte'}
          </button>
        </div>}
      </div>
    </details>
  );
}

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
  const [marked, setMarked] = useState<Set<number>>(() => new Set());
  const [round, setRound] = useState<number[] | null>(null);
  const answerId = useId();
  const cardIndex = round?.[position] ?? position;
  const card = cards[cardIndex];
  if (!card) return null;

  const roundLength = round?.length ?? cards.length;
  const last = position === roundLength - 1;

  function goTo(index: number) {
    setRevealed(false);
    setPosition(index);
  }

  function changeMark(selected: boolean) {
    setMarked(current => {
      const next = new Set(current);
      if (selected) next.add(cardIndex);
      else next.delete(cardIndex);
      return next;
    });
  }

  function startRound(onlyMarked: boolean) {
    setRound(onlyMarked && marked.size ? cards.map((_, index) => index).filter(index => marked.has(index)) : null);
    goTo(0);
  }

  return (
    <details className={styles.savedPreview}>
      <summary>Lernkarten wiederholen · {cards.length}</summary>
      <div className={styles.courseCallout}>
        <div aria-live="polite" aria-atomic="true">
          <p>{round ? 'Markierte Karten · ' : ''}Karte {position + 1} von {roundLength}</p>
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
        <label className={styles.courseOpenFilter}>
          <input type="checkbox" checked={marked.has(cardIndex)} onChange={event => changeMark(event.target.checked)} />
          Für die nächste Runde merken
        </label>
        {roundLength > 1 && <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} disabled={position === 0} onClick={() => goTo(position - 1)}>
            Vorherige Karte
          </button>
          <button type="button" className={styles.secondary} onClick={() => last ? startRound(Boolean(round)) : goTo(position + 1)}>
            {last ? 'Von vorne beginnen' : 'Nächste Karte'}
          </button>
        </div>}
        {(marked.size > 0 || round) && <div className={styles.materialActions}>
          {marked.size > 0 && <button type="button" className={styles.secondary} onClick={() => startRound(true)}>
            Markierte Karten üben · {marked.size}
          </button>}
          {round && <button type="button" className={styles.secondary} onClick={() => startRound(false)}>
            Alle Karten üben
          </button>}
        </div>}
      </div>
    </details>
  );
}

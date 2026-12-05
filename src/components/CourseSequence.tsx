'use client';

import { useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CourseSequence({ prompt, steps, initialOrder }: {
  prompt: string; steps: string[]; initialOrder: number[];
}) {
  const [order, setOrder] = useState(initialOrder);
  const [feedback, setFeedback] = useState<'correct' | 'retry' | 'solution' | null>(null);
  const finished = feedback === 'correct' || feedback === 'solution';

  function move(position: number, direction: -1 | 1) {
    const target = position + direction;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[position], next[target]] = [next[target], next[position]];
    setOrder(next);
    setFeedback(null);
  }

  return <section className={styles.courseCallout} aria-label="Reihenfolge">
    <fieldset className={styles.courseQuiz}>
      <legend>{prompt}</legend>
      <p>Bringe die Schritte in die richtige Reihenfolge.</p>
      <ol className={styles.courseSequenceSteps}>
        {order.map((step, position) => <li key={step}>
          {steps[step]}
          {!finished && <div className={styles.materialActions}>
            <button type="button" className={styles.secondary} aria-disabled={position === 0}
              aria-label={`Schritt ${position + 1} nach oben`} onClick={() => move(position, -1)}>Nach oben</button>
            <button type="button" className={styles.secondary} aria-disabled={position === order.length - 1}
              aria-label={`Schritt ${position + 1} nach unten`} onClick={() => move(position, 1)}>Nach unten</button>
          </div>}
        </li>)}
      </ol>
    </fieldset>
    <div className={styles.materialActions}>
      {finished ? <button type="button" className={styles.secondary} onClick={() => {
        setOrder(initialOrder);
        setFeedback(null);
      }}>Erneut versuchen</button> : <>
        <button type="button" className={styles.secondary} onClick={() => setFeedback(
          order.every((step, index) => step === index) ? 'correct' : 'retry'
        )}>Reihenfolge prüfen</button>
        <button type="button" className={styles.secondary} onClick={() => {
          setOrder(steps.map((_, index) => index));
          setFeedback('solution');
        }}>Lösung anzeigen</button>
      </>}
    </div>
    <div role="status">
      {feedback === 'correct' && <p>Die Reihenfolge stimmt.</p>}
      {feedback === 'retry' && <p>Die Reihenfolge stimmt noch nicht. Du kannst die Schritte weiter verschieben.</p>}
      {feedback === 'solution' && <p>Die Liste zeigt jetzt die richtige Reihenfolge.</p>}
    </div>
  </section>;
}

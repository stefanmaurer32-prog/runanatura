'use client';

import { useId, useState } from 'react';
import type { CourseMatchPair } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function CourseMatching({ prompt, pairs, answerOrder }: {
  prompt: string;
  pairs: CourseMatchPair[];
  answerOrder: number[];
}) {
  const controlId = useId();
  const [choices, setChoices] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<'correct' | 'retry' | 'solution' | null>(null);
  const finished = feedback === 'correct' || feedback === 'solution';

  return <section className={styles.courseCallout} aria-label="Zuordnung">
    <fieldset className={styles.courseQuiz} disabled={finished}>
      <legend>{prompt}</legend>
      <p>Wähle zu jedem Begriff die passende Antwort aus.</p>
      {pairs.map((pair, index) => <div key={index} className={styles.courseMatchField}>
        <label htmlFor={`${controlId}-${index}`}>{pair.term}</label>
        <select id={`${controlId}-${index}`} value={feedback === 'solution' ? String(index) : choices[index] ?? ''} onChange={event => {
          setChoices({ ...choices, [index]: event.target.value });
          setFeedback(null);
        }}>
          <option value="">Antwort wählen</option>
          {answerOrder.map(answer => <option key={answer} value={answer}>{pairs[answer].answer}</option>)}
        </select>
      </div>)}
    </fieldset>
    <div className={styles.materialActions}>
      {finished ? <button type="button" className={styles.secondary} onClick={() => {
        setChoices({});
        setFeedback(null);
      }}>Erneut versuchen</button> : <>
        <button type="button" className={styles.secondary}
          disabled={!pairs.every((_, index) => Boolean(choices[index]))}
          onClick={() => setFeedback(pairs.every((_, index) => choices[index] === String(index)) ? 'correct' : 'retry')}>
          Zuordnung prüfen
        </button>
        <button type="button" className={styles.secondary} onClick={() => setFeedback('solution')}>Lösung anzeigen</button>
      </>}
    </div>
    <div role="status">
      {feedback === 'correct' && <p>Alle Begriffe sind richtig zugeordnet.</p>}
      {feedback === 'retry' && <p>Mindestens eine Zuordnung stimmt noch nicht. Du kannst die Auswahl ändern.</p>}
      {feedback === 'solution' && <p>Die Felder zeigen jetzt die richtigen Antworten.</p>}
    </div>
  </section>;
}

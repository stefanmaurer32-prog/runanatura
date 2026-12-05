'use client';

import { useId, useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CourseQuizQuestion({ question, options, correctIndex, explanation }: {
  question: string; options: string[]; correctIndex: number; explanation: string;
}) {
  const group = useId();
  const [selection, setSelection] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'retry' | 'revealed' | null>(null);
  const showSolution = feedback === 'correct' || feedback === 'revealed';

  function selectOption(index: number | null) {
    setSelection(index);
    setFeedback(null);
  }

  return <section className={styles.courseCallout} aria-label="Selbstkontrollfrage">
    <fieldset className={styles.courseQuiz} disabled={showSolution}>
      <legend>{question}</legend>
      {options.map((option, index) => <label key={index}>
        <input type="radio" name={group} checked={selection === index} onChange={() => selectOption(index)} />
        <span>{option}</span>
      </label>)}
    </fieldset>
    <div className={styles.materialActions}>
      {showSolution ? <button type="button" className={styles.secondary} onClick={() => selectOption(null)}>Erneut versuchen</button> : <>
        <button type="button" className={styles.secondary} disabled={selection === null || feedback === 'retry'}
          onClick={() => setFeedback(selection === correctIndex ? 'correct' : 'retry')}>Antwort prüfen</button>
        <button type="button" className={styles.secondary} onClick={() => setFeedback('revealed')}>Lösung anzeigen</button>
      </>}
    </div>
    <div role="status">
      {feedback === 'retry' && <p>Diese Antwort passt noch nicht. Du kannst es nochmals versuchen.</p>}
      {showSolution && <>
        <p><strong>{feedback === 'correct' ? 'Genau richtig!' : 'Richtige Antwort'}</strong> {options[correctIndex]}</p>
        {explanation && <p className={styles.materialText}>{explanation}</p>}
      </>}
    </div>
  </section>;
}

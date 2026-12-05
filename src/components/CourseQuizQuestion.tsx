'use client';

import { useId, useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CourseQuizQuestion({ question, options, correctIndices, explanation }: {
  question: string; options: string[]; correctIndices: number[]; explanation: string;
}) {
  const group = useId();
  const [selection, setSelection] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'retry' | 'revealed' | null>(null);
  const multiple = correctIndices.length > 1;
  const showSolution = feedback === 'correct' || feedback === 'revealed';

  function selectOptions(indices: number[]) {
    setSelection(indices);
    setFeedback(null);
  }

  return <section className={styles.courseCallout} aria-label="Selbstkontrollfrage">
    <fieldset className={styles.courseQuiz} disabled={showSolution}>
      <legend>{question}</legend>
      {multiple && <p>Wähle alle richtigen Antworten aus.</p>}
      {options.map((option, index) => <label key={index}>
        <input type={multiple ? 'checkbox' : 'radio'} name={group} checked={selection.includes(index)}
          onChange={event => selectOptions(multiple
            ? event.target.checked ? [...selection, index] : selection.filter(position => position !== index)
            : [index])} />
        <span>{option}</span>
      </label>)}
    </fieldset>
    <div className={styles.materialActions}>
      {showSolution ? <button type="button" className={styles.secondary} onClick={() => selectOptions([])}>Erneut versuchen</button> : <>
        <button type="button" className={styles.secondary} disabled={!selection.length || feedback === 'retry'}
          onClick={() => setFeedback(selection.length === correctIndices.length && selection.every(index => correctIndices.includes(index))
            ? 'correct' : 'retry')}>Antwort prüfen</button>
        <button type="button" className={styles.secondary} onClick={() => setFeedback('revealed')}>Lösung anzeigen</button>
      </>}
    </div>
    <div role="status">
      {feedback === 'retry' && <p>Die Auswahl stimmt noch nicht. Du kannst es nochmals versuchen.</p>}
      {showSolution && <>
        <p><strong>{feedback === 'correct' ? 'Genau richtig!' : 'Lösung'}</strong></p>
        <ul>{correctIndices.map(index => <li key={index}>{options[index]}</li>)}</ul>
        {explanation && <p className={styles.materialText}>{explanation}</p>}
      </>}
    </div>
  </section>;
}

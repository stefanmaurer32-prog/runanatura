'use client';

import { Fragment, useState } from 'react';
import { courseGapAnswerKey, courseGapLimits, type CourseGapText as GapText } from '../lib/course-gap-text';
import styles from '../app/mitglieder/members.module.css';

export default function CourseGapText({ prompt, content }: { prompt: string; content: GapText }) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<number | 'solution' | null>(null);
  const { gaps, tail } = content;
  const finished = result === 'solution' || result === gaps.length;

  return <section className={styles.courseCallout} aria-label="Lückentext">
    <fieldset className={styles.courseQuiz} disabled={finished}>
      <legend>{prompt}</legend>
      <p>Fülle die Lücken aus. Gross- und Kleinschreibung spielt keine Rolle.</p>
      <div className={styles.materialText}>
        {gaps.map((gap, index) => <Fragment key={index}>
          {gap.before}
          <input className={styles.courseGapInput} aria-label={`Lücke ${index + 1}`}
            placeholder={String(index + 1)} maxLength={courseGapLimits.answer}
            autoComplete="off" spellCheck={false} value={result === 'solution' ? gap.answer : answers[index] ?? ''}
            onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
            onChange={event => {
              setAnswers({ ...answers, [index]: event.target.value });
              setResult(null);
            }} />
        </Fragment>)}
        {tail}
      </div>
    </fieldset>
    <div className={styles.materialActions}>
      {finished ? <button type="button" className={styles.secondary} onClick={() => {
        setAnswers({});
        setResult(null);
      }}>Erneut versuchen</button> : <>
        <button type="button" className={styles.secondary}
          disabled={!gaps.every((_, index) => Boolean(answers[index]?.trim()))}
          onClick={() => setResult(gaps.filter((gap, index) => courseGapAnswerKey(gap.answer) === courseGapAnswerKey(answers[index] ?? '')).length)}>
          Lücken prüfen
        </button>
        <button type="button" className={styles.secondary} onClick={() => setResult('solution')}>Lösung anzeigen</button>
      </>}
    </div>
    <div role="status">
      {typeof result === 'number' && <p>{result === gaps.length ? 'Alle Lücken sind richtig ausgefüllt.'
        : `${result} von ${gaps.length} Lücken sind richtig ausgefüllt. Du kannst deine Eingaben ändern.`}</p>}
      {result === 'solution' && <p>Die Felder zeigen jetzt die Lösungen.</p>}
    </div>
  </section>;
}

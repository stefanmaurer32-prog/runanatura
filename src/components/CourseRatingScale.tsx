'use client';

import { useId, useState } from 'react';
import { courseScaleValues, type CourseScale } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function CourseRatingScale({ prompt, scale }: { prompt: string; scale: CourseScale }) {
  const id = useId();
  const [selection, setSelection] = useState<number | null>(null);

  return <fieldset className={styles.courseQuiz} aria-describedby={`${id}-help`}>
    <legend>{prompt}</legend>
    <p>1 · {scale.lowLabel} / {scale.steps} · {scale.highLabel}</p>
    <div className={styles.courseScaleChoices}>
      {courseScaleValues(scale).map(value => <label key={value}>
        <input type="radio" name={id} checked={selection === value} onChange={() => setSelection(value)} />
        <span>{value}</span>
      </label>)}
    </div>
    <small id={`${id}-help`}>Deine Auswahl gilt für die geöffnete Lektion.</small>
    {selection !== null && <button type="button" className={styles.secondary} onClick={() => setSelection(null)}>
      Auswahl zurücksetzen
    </button>}
  </fieldset>;
}

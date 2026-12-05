'use client';

import { useState } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CourseChecklist({ items }: { items: string[] }) {
  const [checked, setChecked] = useState<boolean[]>(() => items.map(() => false));
  const completed = checked.filter(Boolean).length;

  return <fieldset className={styles.courseQuiz}>
    <legend>Checkliste</legend>
    {items.map((item, index) => <label key={index}>
      <input type="checkbox" checked={checked[index]} onChange={event => {
        const selected = event.target.checked;
        setChecked(current => current.map((value, position) => position === index ? selected : value));
      }} />
      <span>{item}</span>
    </label>)}
    <p role="status">{completed} von {items.length} abgehakt</p>
    <small>Die Häkchen gelten, solange diese Lektion geöffnet ist.</small>
  </fieldset>;
}

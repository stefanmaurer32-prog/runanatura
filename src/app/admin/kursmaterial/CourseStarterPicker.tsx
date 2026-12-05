'use client';

import { useState } from 'react';
import type { CourseChapter } from '../../../lib/course-curriculum';
import { courseStarterTemplates, createCourseStarter, type CourseStarterKey } from '../../../lib/course-starter-templates';
import styles from '../../mitglieder/members.module.css';

export default function CourseStarterPicker({ workbook, disabled, onApply }: {
  workbook: boolean;
  disabled: boolean;
  onApply: (chapters: CourseChapter[]) => void;
}) {
  const [choice, setChoice] = useState<CourseStarterKey | ''>('');
  const options = (Object.keys(courseStarterTemplates) as CourseStarterKey[])
    .filter(key => courseStarterTemplates[key].workbook === workbook);
  const template = choice && options.includes(choice) ? courseStarterTemplates[choice] : null;

  return <fieldset className={styles.courseOutlineEditor} disabled={disabled}>
    <legend>Startvorlage</legend>
    <label>Gliederungsvorlage
      <select value={choice} onChange={event => {
        const key = event.target.value as CourseStarterKey;
        setChoice(options.includes(key) ? key : '');
      }}>
        <option value="">Vorlage auswählen</option>
        {options.map(key => <option key={key} value={key}>{courseStarterTemplates[key].title}</option>)}
      </select>
    </label>
    {template && <ul aria-label="Vorschau der Gliederung">
      {template.chapters.map(chapter => <li key={chapter.title}>
        <strong>{chapter.title}</strong>
        <ul>{chapter.lessons.map(lesson => <li key={lesson.title}>{lesson.title}</li>)}</ul>
      </li>)}
    </ul>}
    <button type="button" className={styles.secondary} disabled={!template} onClick={() => {
      if (template && choice) onApply(createCourseStarter(choice));
    }}>Gliederung einfügen</button>
  </fieldset>;
}

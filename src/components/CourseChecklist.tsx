'use client';

import { useEffect, useRef } from 'react';
import styles from '../app/mitglieder/members.module.css';

export default function CourseChecklist({ items, storageKey }: { items: string[]; storageKey?: string }) {
  const group = useRef<HTMLFieldSetElement>(null);

  useEffect(() => {
    if (!storageKey || !group.current) return;
    const inputs = group.current.querySelectorAll('input');
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
      if (Array.isArray(saved)) inputs.forEach((input, index) => { input.checked = saved[index] === true; });
    } catch {
      // The checklist remains usable when browser storage is unavailable.
    }
  }, [storageKey]);

  return (
    <fieldset ref={group} className={styles.courseQuiz} onChange={event => {
      if (!storageKey) return;
      const checked = Array.from(event.currentTarget.querySelectorAll('input'), input => input.checked);
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(checked));
      } catch {
        // Checking boxes still works for the open lesson.
      }
    }}>
      <legend>Checkliste</legend>
      {items.map((item, index) => <label key={index}>
        <input type="checkbox" />
        <span>{item}</span>
      </label>)}
    </fieldset>
  );
}

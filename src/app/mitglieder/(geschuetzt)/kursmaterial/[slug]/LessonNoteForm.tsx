'use client';

import { memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { useUnsavedChanges } from '../../../../../hooks/useUnsavedChanges';
import type { LessonNote } from '../../../../../lib/runa-lesson-notes';
import styles from '../../../members.module.css';
import { saveLessonNote } from '../lesson-note-actions';

export default function LessonNoteForm({ slug, lessonId, version, note, saved }: {
  slug: string;
  lessonId: string;
  version: number;
  note: LessonNote | null;
  saved: boolean;
}) {
  const [text, setText] = useState(note?.note ?? '');
  const [error, action, pending] = useActionState(saveLessonNote.bind(null, slug, lessonId, version, note?.revision ?? null), null);
  const changed = text.trim() !== (note?.note ?? '');
  useUnsavedChanges({ hasChanges: changed, saving: pending });

  return <section className={styles.profile} id="lektionsnotiz" aria-labelledby="lesson-note-heading">
    <h2 id="lesson-note-heading">Meine private Lektionsnotiz</h2>
    <form action={action}>
      <label htmlFor="lesson-note-text">Notiz</label>
      <textarea id="lesson-note-text" name="note" rows={5} required maxLength={4000} value={text}
        onChange={event => setText(event.target.value)} />
      <div className={styles.materialActions}>
        <button type="submit" className={styles.secondary} disabled={pending || !changed || !text.trim()}>
          {pending ? 'Wird gespeichert …' : 'Notiz speichern'}
        </button>
        <Link href="/mitglieder/kursmaterial/notizen" className={memberNavigationItem}>Meine Notizen</Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {saved && !changed && !pending && !error && <p role="status">Deine Notiz ist gespeichert.</p>}
    </form>
  </section>;
}

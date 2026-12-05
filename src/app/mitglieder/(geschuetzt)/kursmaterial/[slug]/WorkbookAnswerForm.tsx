'use client';

import { useActionState, useState } from 'react';
import type { WorkbookAnswer } from '../../../../../lib/runa-workbook-answers';
import styles from '../../../members.module.css';
import { deleteWorkbookAnswer, saveWorkbookAnswer } from '../workbook-actions';

export default function WorkbookAnswerForm({ slug, lessonId, exerciseHash, saved }: {
  slug: string; lessonId: string; exerciseHash: string; saved: WorkbookAnswer | null;
}) {
  const [answer, setAnswer] = useState(saved?.answer ?? '');
  const [error, submit, pending] = useActionState(saveWorkbookAnswer.bind(null, slug, lessonId, exerciseHash, saved?.revision ?? null), '');

  return (
    <section id="meine-antwort" className={styles.profile}>
      <h3>Meine private Antwort</h3>
      <p>Nur du kannst deine Antwort in deinem Konto ansehen, herunterladen und löschen.</p>
      {saved && saved.exercise_hash !== exerciseHash && (
        <p className={styles.notice}>Deine gespeicherte Antwort gehört zu einer früheren Fassung dieser Übung.</p>
      )}
      <form action={submit}>
        <label>
          <span id="workbook-answer-label">Meine Antwort</span>
          <textarea aria-labelledby="workbook-answer-label" name="answer" rows={6} required maxLength={5000} value={answer} onChange={event => setAnswer(event.target.value)} />
        </label>
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <button className={styles.primary} disabled={pending}>{pending ? 'Wird gespeichert …' : 'Antwort speichern'}</button>
      </form>
      {saved && (
        <details className={styles.materialActions}>
          <summary>Antwort löschen</summary>
          <form action={deleteWorkbookAnswer.bind(null, saved.id, saved.revision, slug, lessonId, undefined)}>
            <button className={styles.secondary}>Antwort endgültig löschen</button>
          </form>
        </details>
      )}
    </section>
  );
}

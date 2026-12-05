'use client';

import { useActionState, useState } from 'react';
import { useWorkbookDraft } from '../../../../../hooks/useWorkbookDraft';
import type { WorkbookAnswer } from '../../../../../lib/runa-workbook-answers';
import styles from '../../../members.module.css';
import { deleteWorkbookAnswer, saveWorkbookAnswer } from '../workbook-actions';

export default function WorkbookAnswerForm({ memberId, slug, lessonId, exerciseHash, saved }: {
  memberId: string; slug: string; lessonId: string; exerciseHash: string; saved: WorkbookAnswer | null;
}) {
  const savedAnswer = saved?.answer ?? '';
  const [answer, setAnswer] = useState(savedAnswer);
  const { ready, enabled, setEnabled, recovery, stored, clearRecovery } = useWorkbookDraft(
    `runa:workbook-answer:v1:${memberId}:${slug}:${lessonId}`,
    `${exerciseHash}:${saved?.revision ?? 'new'}`,
    answer, savedAnswer
  );
  const [error, submit, pending] = useActionState(saveWorkbookAnswer.bind(null, slug, lessonId, exerciseHash, saved?.revision ?? null), '');

  return (
    <section id="meine-antwort" className={styles.profile}>
      <h3>Meine private Antwort</h3>
      <p>Nur du kannst deine Antwort in deinem Konto ansehen, herunterladen und löschen.</p>
      {saved && saved.exercise_hash !== exerciseHash && (
        <p className={styles.notice}>Deine gespeicherte Antwort gehört zu einer früheren Fassung dieser Übung.</p>
      )}
      {recovery !== null && <div className={styles.notice}>
        <p>In diesem Browser-Tab gibt es einen noch ungespeicherten Antwortentwurf.</p>
        <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} disabled={answer !== savedAnswer || pending} onClick={() => {
            setAnswer(recovery);
            clearRecovery();
          }}>Entwurf wiederherstellen</button>
          <button type="button" className={styles.secondary} disabled={pending} onClick={clearRecovery}>Entwurf verwerfen</button>
        </div>
      </div>}
      <form action={submit}>
        <label>
          <span id="workbook-answer-label">Meine Antwort</span>
          <textarea aria-labelledby="workbook-answer-label" name="answer" rows={6} required maxLength={5000} value={answer} onChange={event => setAnswer(event.target.value)} />
        </label>
        {ready && recovery === null && <label className={styles.courseOpenFilter}>
          <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
          Entwurf in diesem Browser-Tab zwischenspeichern
        </label>}
        <div role="status">
          {stored && <p>Entwurf in diesem Browser-Tab gesichert.</p>}
        </div>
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

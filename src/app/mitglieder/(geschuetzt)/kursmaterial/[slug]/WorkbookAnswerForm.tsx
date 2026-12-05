'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { useUnsavedChanges } from '../../../../../hooks/useUnsavedChanges';
import { useWorkbookDraft } from '../../../../../hooks/useWorkbookDraft';
import type { WorkbookAnswer } from '../../../../../lib/runa-workbook-answers';
import styles from '../../../members.module.css';
import { autosaveWorkbookAnswer, deleteWorkbookAnswer, saveWorkbookAnswer } from '../workbook-actions';

export default function WorkbookAnswerForm({ memberId, slug, lessonId, exerciseHash, saved }: {
  memberId: string; slug: string; lessonId: string; exerciseHash: string; saved: WorkbookAnswer | null;
}) {
  const [current, setCurrent] = useState<Pick<WorkbookAnswer, 'id' | 'revision' | 'exercise_hash' | 'answer'> | null>(saved);
  const savedAnswer = current?.answer ?? '';
  const [autosave, setAutosave] = useState(false);
  const [notice, setNotice] = useState('');
  const [autoPending, startAutosave] = useTransition();
  const saving = useRef(false);
  const [answer, setAnswer] = useState(savedAnswer);
  const { ready, enabled, setEnabled, recovery, stored, clearRecovery } = useWorkbookDraft(
    `runa:workbook-answer:v1:${memberId}:${slug}:${lessonId}`,
    `${exerciseHash}:${current?.revision ?? 'new'}`,
    answer, savedAnswer
  );
  const [error, submit, pending] = useActionState(saveWorkbookAnswer.bind(null, slug, lessonId, exerciseHash, current?.revision ?? null), '');

  const previousExercise = Boolean(current && current.exercise_hash !== exerciseHash);
  const changed = answer.trim() !== savedAnswer;
  const busy = pending || autoPending;
  useUnsavedChanges({ hasChanges: changed, saving: busy });

  useEffect(() => {
    if (!autosave || busy || recovery !== null || previousExercise || !changed || !answer.trim() || error) return;
    const timer = setTimeout(() => {
      if (saving.current) return;
      saving.current = true;
      setNotice('');
      startAutosave(async () => {
        try {
          const result = await autosaveWorkbookAnswer(slug, lessonId, exerciseHash, current?.revision ?? null, answer);
          if (result.saved) {
            setCurrent(result.saved);
            setNotice('Antwort im Konto gespeichert.');
          } else {
            setAutosave(false);
            setNotice(result.error);
          }
        } catch {
          setAutosave(false);
          setNotice('Deine Antwort konnte gerade nicht automatisch gespeichert werden.');
        } finally {
          saving.current = false;
        }
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [autosave, busy, recovery, previousExercise, changed, answer, slug, lessonId, exerciseHash, current?.revision, error]);

  return (
    <section id="meine-antwort" className={styles.profile}>
      <h3>Meine private Antwort</h3>
      <p>Nur du kannst deine Antwort in deinem Konto ansehen, herunterladen und löschen.</p>
      {previousExercise && (
        <p className={styles.notice}>Deine gespeicherte Antwort gehört zu einer früheren Fassung dieser Übung.</p>
      )}
      {recovery !== null && <div className={styles.notice}>
        <p>In diesem Browser-Tab gibt es einen noch ungespeicherten Antwortentwurf.</p>
        <div className={styles.materialActions}>
          <button type="button" className={styles.secondary} disabled={answer !== savedAnswer || busy} onClick={() => {
            setAnswer(recovery);
            clearRecovery();
          }}>Entwurf wiederherstellen</button>
          <button type="button" className={styles.secondary} disabled={busy} onClick={clearRecovery}>Entwurf verwerfen</button>
        </div>
      </div>}
      <form action={submit} onSubmit={event => {
        if (autoPending || saving.current) event.preventDefault();
      }}>
        <label>
          <span id="workbook-answer-label">Meine Antwort</span>
          <textarea aria-labelledby="workbook-answer-label" name="answer" rows={6} required maxLength={5000} value={answer} onChange={event => setAnswer(event.target.value)} />
        </label>
        {ready && recovery === null && <label className={styles.courseOpenFilter}>
          <input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />
          Entwurf in diesem Browser-Tab zwischenspeichern
        </label>}
        {!previousExercise && recovery === null && <label className={styles.courseOpenFilter}>
          <input type="checkbox" checked={autosave} onChange={event => setAutosave(event.target.checked)} />
          Änderungen in dieser Lektion automatisch im Konto speichern
        </label>}
        <div role="status">
          {autoPending && <p>Wird automatisch gespeichert …</p>}
          {notice && !autoPending && <p>{notice}</p>}
          {changed && !busy && <small>Es gibt ungespeicherte Eingaben.</small>}
          {stored && <p>Entwurf in diesem Browser-Tab gesichert.</p>}
        </div>
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{pending ? 'Wird gespeichert …' : 'Antwort speichern'}</button>
      </form>
      {current && (
        <details className={styles.materialActions}>
          <summary>Antwort löschen</summary>
          <form action={deleteWorkbookAnswer.bind(null, current.id, current.revision, slug, lessonId, undefined)}>
            <button className={styles.secondary} disabled={busy}>Antwort endgültig löschen</button>
          </form>
        </details>
      )}
    </section>
  );
}

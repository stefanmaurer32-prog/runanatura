'use client';

import { useActionState, useState } from 'react';

import { useUnsavedChanges } from '../../../hooks/useUnsavedChanges';
import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { saveMaterial, type SaveMaterialState } from './actions';
import CourseOutlineEditor from './CourseOutlineEditor';

const initialState: SaveMaterialState = { error: null };

export default function MaterialDraftForm({
  slug,
  revision,
  content,
  limits,
  asTemplate = false
}: {
  slug: string;
  revision: number | null;
  content: MaterialContent;
  limits: Record<'title' | 'summary' | 'text', number>;
  asTemplate?: boolean;
}) {
  const [draft, setDraft] = useState(content);
  const [state, action, pending] = useActionState(saveMaterial.bind(null, slug, revision, asTemplate), initialState);
  const changed = JSON.stringify(draft) !== JSON.stringify(content);
  useUnsavedChanges({ hasChanges:changed, saving:pending });

  return (
    <form action={action}>
      {draft.chapters && <label>
        Lernformat
        <select name="format" value={draft.workbook ? 'workbook' : 'lesson'} onChange={event => {
          const workbook = event.target.value === 'workbook';
          setDraft(current => ({ ...current, workbook }));
        }}>
          <option value="lesson">Kurs</option>
          <option value="workbook">Arbeitsbuch</option>
        </select>
      </label>}
      {draft.workbook && <p>Füge mindestens eine Praxisübung hinzu. In der Druckansicht erscheint unter jeder Übung Platz für handschriftliche Antworten.</p>}
      <label>
        <span>Titel</span>
        <input name="title" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} maxLength={limits.title} required />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="summary" rows={2} value={draft.summary} onChange={event => setDraft({ ...draft, summary: event.target.value })} maxLength={limits.summary} />
      </label>
      <label>
        <span>{draft.chapters ? 'Einführung und Lernziele' : 'Inhalt'}</span>
        <textarea name="text" rows={9} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} maxLength={limits.text} required />
      </label>
      <input type="hidden" name="curriculum" value={draft.chapters ? JSON.stringify(draft.chapters) : ''} />
      {draft.chapters ? (
        <CourseOutlineEditor chapters={draft.chapters} onChange={chapters => setDraft(current => ({ ...current, chapters }))} />
      ) : (
        <button type="button" className={styles.secondary} onClick={() => setDraft(current => ({ ...current, chapters: [] }))}>
          In Kurs oder Arbeitsbuch umwandeln
        </button>
      )}
      <button type="submit" className={styles.primary} disabled={pending}>
        {pending ? 'Wird gespeichert …' : 'Entwurf speichern'}
      </button>
      {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
    </form>
  );
}

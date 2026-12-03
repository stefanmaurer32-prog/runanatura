'use client';

import { useActionState, useState } from 'react';

import type { MaterialContent } from '../../../lib/runa-courses';
import styles from '../../mitglieder/members.module.css';
import { saveMaterial, type SaveMaterialState } from './actions';

const initialState: SaveMaterialState = { error: null };

export default function MaterialDraftForm({
  slug,
  revision,
  content,
  limits
}: {
  slug: string;
  revision: number | null;
  content: MaterialContent;
  limits: Record<keyof MaterialContent, number>;
}) {
  const [draft, setDraft] = useState(content);
  const [state, action, pending] = useActionState(saveMaterial.bind(null, slug, revision), initialState);

  return (
    <form action={action}>
      <label>
        <span>Titel</span>
        <input name="title" value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} maxLength={limits.title} required />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="summary" rows={2} value={draft.summary} onChange={event => setDraft({ ...draft, summary: event.target.value })} maxLength={limits.summary} />
      </label>
      <label>
        <span>Inhalt</span>
        <textarea name="text" rows={9} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} maxLength={limits.text} required />
      </label>
      <button type="submit" className={styles.primary} disabled={pending}>
        {pending ? 'Wird gespeichert …' : 'Entwurf speichern'}
      </button>
      {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
    </form>
  );
}

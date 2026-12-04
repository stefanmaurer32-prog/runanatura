'use client';

import { useActionState, useState } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { audioDurationLabel } from '../../../../lib/meditation-format';
import styles from '../../../mitglieder/members.module.css';
import { saveMeditationScript, type ScriptSaveState } from './actions';
import {
  isScriptTheme, SCRIPT_BODY_LIMIT, SCRIPT_TITLE_LIMIT, scriptMinutes, scriptTiming, suggestScript, themeLabels,
  type ScriptDraft
} from './script-text';

const initialState: ScriptSaveState = { error: null };

export default function ScriptEditor({
  id, revision, initialDraft
}: {
  id: string;
  revision: number | null;
  initialDraft: ScriptDraft;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [state, action, pending] = useActionState(saveMeditationScript.bind(null, id, revision), initialState);
  const timing = scriptTiming(draft.body);

  const hasChanges = draft.title !== initialDraft.title || draft.theme !== initialDraft.theme
    || draft.planned_minutes !== initialDraft.planned_minutes || draft.body !== initialDraft.body;
  useUnsavedChanges({ hasChanges, saving: pending });

  function insertSuggestion() {
    if (draft.body.trim() && !window.confirm('Den aktuellen Text durch den Vorschlag ersetzen?')) return;
    const suggestion = suggestScript(draft.theme, draft.planned_minutes);
    setDraft(current => ({ ...current, title: current.title.trim() || suggestion.title, body: suggestion.body }));
  }

  return (
    <div className={styles.profile}>
      <form action={action}>
        <label>
          <span>Titel</span>
          <input name="title" value={draft.title} maxLength={SCRIPT_TITLE_LIMIT} required
            onChange={event => setDraft({ ...draft, title: event.target.value })} />
        </label>
        <div className={styles.audioOptions}>
          <label>
            <span id="script-theme-label">Thema</span>
            <select name="theme" aria-labelledby="script-theme-label" value={draft.theme} onChange={event => {
              const value = event.target.value;
              if (isScriptTheme(value)) setDraft({ ...draft, theme: value });
            }}>
              {Object.entries(themeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span id="script-minutes-label">Zieldauer</span>
            <select name="minutes" aria-labelledby="script-minutes-label" value={draft.planned_minutes}
              onChange={event => setDraft({ ...draft, planned_minutes: Number(event.target.value) })}>
              {scriptMinutes.map(value => <option value={value} key={value}>{value} Minuten</option>)}
            </select>
          </label>
          <button className={styles.secondary} type="button" onClick={insertSuggestion} disabled={pending}>Textvorschlag einsetzen</button>
        </div>

        <label className={styles.scriptEditorField}>
          <span id="script-body-label">Meditationstext</span>
          <textarea name="body" aria-labelledby="script-body-label" value={draft.body} maxLength={SCRIPT_BODY_LIMIT} rows={18} required
            aria-describedby="script-marks" onChange={event => setDraft({ ...draft, body: event.target.value })} />
        </label>
        <p id="script-marks" className={styles.scriptHint}>
          Beginne Zwischenüberschriften mit «##». Schreib «[Pause 30 s]» in eine eigene Zeile, um eine Pause von 30 Sekunden anzulegen.
        </p>

        <dl className={styles.scriptTiming}>
          <div><dt>Sprechzeit</dt><dd>ca. {audioDurationLabel(timing.speakingSeconds)}</dd></div>
          <div><dt>Pausen</dt><dd>{audioDurationLabel(timing.pauseSeconds)}</dd></div>
          <div><dt>Gesamtdauer</dt><dd>ca. {audioDurationLabel(timing.totalSeconds)}</dd></div>
        </dl>

        <button type="submit" className={styles.primary} disabled={pending || !hasChanges}>
          {pending ? 'Wird gespeichert …' : 'Entwurf speichern'}
        </button>
        {state.error && <p className={styles.notice} role="alert">{state.error}</p>}
      </form>
    </div>
  );
}

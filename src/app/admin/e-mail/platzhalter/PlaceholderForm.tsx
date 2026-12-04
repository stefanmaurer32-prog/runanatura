'use client';

import { useActionState, useState } from 'react';
import { useUnsavedChanges } from '../../../../hooks/useUnsavedChanges';
import { emailPlaceholderSources, protectedLinkSources, type EmailPlaceholder, type PlaceholderSource } from '../../../../lib/email-placeholders';
import { segments, type EmailSegment } from '../../../../lib/email-template';
import styles from '../../../mitglieder/members.module.css';
import editorStyles from '../email.module.css';
import { savePlaceholder } from './actions';

type Editable = Pick<EmailPlaceholder, 'key' | 'label' | 'description' | 'source' | 'kind' | 'segments' |
  'sample' | 'fixed_value' | 'on_missing' | 'fallback' | 'archived'>;
const empty: Editable = {
  key: '', label: '', description: '', source: 'fixed', kind: 'text', segments: [],
  sample: '', fixed_value: '', on_missing: 'block', fallback: '', archived: false
};

export default function PlaceholderForm({ item, useCount }: { item: EmailPlaceholder | null; useCount: number }) {
  const initial = item ?? empty;
  const [draft, setDraft] = useState<Editable>(initial);
  const [error, action, pending] = useActionState(savePlaceholder.bind(null, item?.id ?? null, item?.revision ?? null), '');
  useUnsavedChanges({ hasChanges: JSON.stringify(draft) !== JSON.stringify(initial), saving: pending });
  const personal = protectedLinkSources.has(draft.source);
  const kind = draft.source === 'fixed' ? draft.kind : emailPlaceholderSources[draft.source].kind;

  function update<Key extends keyof Editable>(key: Key, value: Editable[Key]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  function toggleSegment(segment: EmailSegment, included: boolean) {
    update('segments', included ? [...draft.segments, segment] : draft.segments.filter(item => item !== segment));
  }

  return (
    <section className={styles.profile}>
      <form action={action} className={editorStyles.form}>
        <fieldset className={editorStyles.fields} disabled={pending}>
          <label>Name im Auswahlmenü<input name="label" value={draft.label} onChange={event => update('label', event.target.value)} maxLength={100} required /></label>
          <label>Kürzel ohne Klammern<input name="key" value={draft.key} onChange={event => update('key', event.target.value)}
            pattern="[a-zA-Z][a-zA-Z0-9_]{0,59}" maxLength={60} placeholder="google_bewertungslink" required /></label>
          {item && draft.key.trim().toLowerCase() !== item.key && (
            <p className={styles.notice}>Das bisherige Kürzel <code>{`{{${item.key}}}`}</code> bleibt für {useCount} gespeicherte {useCount === 1 ? 'Vorlage' : 'Vorlagen'} und ältere Fassungen gültig.</p>
          )}
          <label>Beschreibung<textarea name="description" value={draft.description} onChange={event => update('description', event.target.value)} maxLength={500} rows={2} /></label>
          <label>
            Quelle
            <select name="source" value={draft.source} disabled={item?.builtin} onChange={event => update('source', event.target.value as PlaceholderSource)}>
              <option value="fixed">Fester Text oder Link</option>
              {Object.entries(emailPlaceholderSources).map(([source, option]) => <option key={source} value={source}>{option.label}</option>)}
            </select>
          </label>
          {item?.builtin && <input name="source" type="hidden" value={draft.source} />}
          {draft.source === 'fixed' && (
            <>
              <label>Werttyp<select name="kind" value={kind} disabled={item?.builtin} onChange={event => update('kind', event.target.value === 'link' ? 'link' : 'text')}>
                <option value="text">Text</option><option value="link">Link</option>
              </select></label>
              {item?.builtin && <input name="kind" type="hidden" value={kind} />}
              <label>Fester Wert<textarea name="fixed_value" value={draft.fixed_value} onChange={event => update('fixed_value', event.target.value)} maxLength={2048} rows={2} /></label>
            </>
          )}
          <label>Vorschauwert<textarea name="sample" value={draft.sample} onChange={event => update('sample', event.target.value)} maxLength={2048} rows={2} /></label>
          <fieldset className={editorStyles.fields}>
            <legend>Verfügbarkeit</legend>
            <small>Ohne Auswahl ist der Platzhalter in allen Vorlagen verfügbar.</small>
            {Object.entries(segments).map(([key, label]) => (
              <label key={key} className={editorStyles.checkbox}>
                <input type="checkbox" name="segments" value={key} checked={draft.segments.includes(key as EmailSegment)}
                  onChange={event => toggleSegment(key as EmailSegment, event.target.checked)} /> {label}
              </label>
            ))}
          </fieldset>
          {personal ? (
            <p>Fehlt der persönliche Link, wird der Versand blockiert.</p>
          ) : (
            <label>Wenn der Wert fehlt
              <select name="on_missing" value={draft.on_missing} onChange={event => update('on_missing', event.target.value as Editable['on_missing'])}>
                <option value="block">Versand blockieren</option>
                <option value="replace">Ersatzwert verwenden</option>
                <option value="omit">Zeile oder Button ausblenden</option>
              </select>
            </label>
          )}
          {!personal && draft.on_missing === 'replace' && (
            <label>Ersatzwert<textarea name="fallback" value={draft.fallback} onChange={event => update('fallback', event.target.value)} maxLength={2048} rows={2} required /></label>
          )}
          <label className={editorStyles.checkbox}>
            <input type="checkbox" name="active" checked={!draft.archived} onChange={event => update('archived', !event.target.checked)} /> Im Editor verfügbar
          </label>
          {error && <p role="alert">{error}</p>}
          <button className={styles.primary} type="submit">{pending ? 'Wird gespeichert …' : 'Platzhalter speichern'}</button>
        </fieldset>
      </form>
    </section>
  );
}

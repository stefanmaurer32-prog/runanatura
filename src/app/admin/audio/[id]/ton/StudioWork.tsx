'use client';

import { useRef, useState, type FormEvent } from 'react';
import styles from '../../../../mitglieder/members.module.css';
import { deleteStudioState, saveStudioState } from './studio-actions';
import { studioStateNameLimit, type StudioSettings, type StudioState } from './studio-state';

const savedAt = new Intl.DateTimeFormat('de-CH', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Zurich' });

const saveMessages = {
  source: 'Die Originaldatei wurde zwischenzeitlich ausgetauscht. Lade die Seite neu.',
  invalid: 'Prüfe den Namen und die Einstellungen des Ausschnitts.',
  unavailable: 'Prüfe die Freigabe der Musik und lade die Seite neu.',
  error: 'Der Arbeitsstand konnte nicht gespeichert werden. Du kannst es erneut versuchen.'
};

export default function StudioWork({
  entryId, sourceVersion, settings, initialStates, disabled, saveProblem, onRestore
}: {
  entryId: string;
  sourceVersion: string;
  settings: StudioSettings;
  initialStates: StudioState[] | null;
  disabled: boolean;
  saveProblem: string | null;
  onRestore: (state: StudioState) => string;
}) {
  const [states, setStates] = useState(initialStates ?? []);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<{ key: string; id: string } | null>(null);
  const locked = disabled || pending;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked || saveProblem || !name.trim()) return;
    const key = JSON.stringify([name.trim(), settings]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    setPending(true);
    setMessage('');
    try {
      const result = await saveStudioState(entryId, sourceVersion, request.current.id, name, settings);
      if (result.status !== 'saved') {
        setMessage(saveMessages[result.status]);
        return;
      }
      const saved = result.state;
      setStates(previous => [saved, ...previous.filter(state => state.id !== saved.id)]);
      request.current = null;
      setName('');
      setMessage(`«${saved.name}» wurde als Arbeitsstand gespeichert.`);
    } catch {
      setMessage(saveMessages.error);
    } finally {
      setPending(false);
    }
  }

  async function remove(state: StudioState) {
    if (locked) return;
    setPending(true);
    setMessage('');
    try {
      if (!await deleteStudioState(entryId, state.id)) throw new Error('Delete failed');
      setStates(previous => previous.filter(record => record.id !== state.id));
      setMessage(`«${state.name}» wurde entfernt.`);
    } catch {
      setMessage('Der Arbeitsstand konnte nicht entfernt werden.');
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={styles.profile} aria-labelledby="studio-work">
      <h2 id="studio-work">Arbeitsstände</h2>
      <form onSubmit={save}>
        <label>Name des Arbeitsstands
          <input value={name} onChange={event => setName(event.target.value)} maxLength={studioStateNameLimit}
            disabled={locked} required/>
        </label>
        {saveProblem && <p className={styles.scriptHint} role="status">{saveProblem}</p>}
        <button type="submit" className={styles.secondary} disabled={locked || !name.trim() || Boolean(saveProblem)}>
          Aktuelle Einstellungen speichern
        </button>
      </form>
      {message && <p role="status" className={styles.notice}>{message}</p>}
      {initialStates === null && <p role="alert">Die bisherigen Arbeitsstände konnten nicht geladen werden.</p>}
      {states.length > 0 && (
        <ul className={styles.materialCards}>
          {states.map(state => {
            const originalChanged = state.source_version !== sourceVersion;
            return (
              <li key={state.id} className={styles.card}>
                <h3>{state.name}</h3>
                <p>{savedAt.format(new Date(state.created_at))}</p>
                {originalChanged && <p>Dieser Arbeitsstand gehört zu einer früheren Audiodatei.</p>}
                <div className={styles.materialActions}>
                  <button type="button" className={styles.secondary} disabled={locked || originalChanged}
                    onClick={() => setMessage(onRestore(state))}>Arbeitsstand öffnen</button>
                  <details className={styles.savedPreview}>
                    <summary>Arbeitsstand entfernen</summary>
                    <button type="button" className={styles.secondary} disabled={locked}
                      onClick={() => remove(state)}>Entfernen bestätigen</button>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

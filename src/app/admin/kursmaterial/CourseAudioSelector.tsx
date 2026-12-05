'use client';

import { useState } from 'react';
import type { CourseAudioChoice } from '../../../lib/runa-audio';
import { createTextSearch } from '../../../lib/search-text';
import styles from '../../mitglieder/members.module.css';
import { courseAudioAccessLabels, courseAudioStatusLabels } from './course-audio-labels';

export default function CourseAudioSelector({ choices, value, onChange, replacement = false, disabled = false }: {
  choices: CourseAudioChoice[] | null;
  value: string;
  onChange: (value: string) => void;
  replacement?: boolean;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const matches = createTextSearch(query);
  const selected = choices?.find(choice => choice.id === value);
  const results = choices?.filter(choice =>
    (!status || choice.status === status) && matches([choice.title, choice.category].filter(Boolean).join(' '))
  ) ?? [];

  return <>
    {!!choices?.length && <>
      <label>Meditation suchen
        <input type="search" disabled={disabled} value={query} maxLength={140} onChange={event => setQuery(event.target.value)} />
      </label>
      <label>Veröffentlichungsstatus
        <select disabled={disabled} value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Alle</option>
          {Object.entries(courseAudioStatusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {results.length === 0 && <p role="status">Keine Meditation passt zu dieser Suche.</p>}
    </>}
    <label className={styles.courseAudioSelect}>
      {replacement ? 'Ersatzmeditation auswählen' : 'Meditation auswählen'}
      <select required={!replacement} disabled={disabled} value={value} onChange={event => onChange(event.target.value)}>
        <option value="">Meditation wählen</option>
        {value && !results.some(choice => choice.id === value) &&
          <option value={value}>{selected?.title ?? 'Bisherige Meditation'} · Aktuelle Auswahl</option>}
        {results.map(choice => <option key={choice.id} value={choice.id}>
          {[choice.title, choice.category, courseAudioStatusLabels[choice.status]].filter(Boolean).join(' · ')}
        </option>)}
      </select>
    </label>
    {selected && <p>{courseAudioStatusLabels[selected.status]} · {courseAudioAccessLabels[selected.access]}</p>}
    {choices === null && <p role="alert">Die Audiothek konnte gerade nicht geladen werden.</p>}
    {value && choices !== null && !selected && <p>Die bisherige Meditation ist derzeit nicht in der aktiven Audiothek.</p>}
  </>;
}

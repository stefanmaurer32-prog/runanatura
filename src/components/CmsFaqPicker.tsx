'use client';

import { useState } from 'react';
import { faqReferenceIds, faqSearchText, type publishedFaqQuestions } from '../lib/cms-faq-catalog';
import styles from './CmsFaq.module.css';

export default function CmsFaqPicker({ catalog, value, onChange }: {
  catalog: ReturnType<typeof publishedFaqQuestions>;
  value?: string | null;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = useState('');
  const selected = faqReferenceIds(value);
  const titleById = new Map(catalog.map(question => [question.id, question.title]));
  const terms = faqSearchText(query).trim().split(/\s+/).filter(Boolean);
  const matches = catalog.filter(question => {
    const searchable = faqSearchText(`${question.title} ${question.content}`);
    return terms.every(term => searchable.includes(term));
  });
  const save = (ids: string[]) => onChange(ids.join('\n'));

  function move(index: number, by: number) {
    const ordered = [...selected];
    const target = index + by;
    if (target < 0 || target >= ordered.length) return;
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    save(ordered);
  }

  return <fieldset className={styles.picker}>
    <legend>Veröffentlichte FAQ-Fragen auswählen</legend>
    <label className={styles.pickerSearch}>FAQ-Fragen durchsuchen
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
    </label>
    {matches.map(question => <label key={question.id} className={styles.pickerChoice}>
      <input type="checkbox" checked={selected.includes(question.id)}
        onChange={event => save(event.target.checked ? [...selected, question.id] : selected.filter(id => id !== question.id))}
      />{question.title}
    </label>)}
    {!matches.length && <p>{catalog.length ? 'Keine passenden Fragen gefunden.' : 'Keine veröffentlichten FAQ-Fragen verfügbar.'}</p>}
    {selected.length > 0 && <ol aria-label="Anzeigereihenfolge der FAQ">
      {selected.map((id, index) => {
        const title = titleById.get(id) ?? 'Derzeit unveröffentlichte oder entfernte Frage';
        return <li key={id}>
          <span>{title}</span>
          <div className={styles.pickerActions}>
            <button type="button" disabled={index === 0} aria-label={`${title} nach oben verschieben`}
              onClick={() => move(index, -1)}>Nach oben</button>
            <button type="button" disabled={index === selected.length - 1} aria-label={`${title} nach unten verschieben`}
              onClick={() => move(index, 1)}>Nach unten</button>
            <button type="button" aria-label={`${title} aus dem Abschnitt entfernen`}
              onClick={() => save(selected.filter(value => value !== id))}>Entfernen</button>
          </div>
        </li>;
      })}
    </ol>}
  </fieldset>;
}

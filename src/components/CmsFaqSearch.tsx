'use client';

import { useState, type ReactNode } from 'react';
import { faqSearchText } from '../lib/cms-faq-catalog';
import styles from './CmsFaq.module.css';

type Entry = {
  key: string;
  text?: string;
  content: ReactNode;
};

export default function CmsFaqSearch({ entries }: { entries: Entry[] }) {
  const [query, setQuery] = useState('');
  const terms = faqSearchText(query).trim().split(/\s+/).filter(Boolean);
  const questions = entries.filter(entry => entry.text !== undefined);
  const matches = new Set(questions.filter(entry => {
    const text = faqSearchText(entry.text ?? '');
    return terms.every(term => text.includes(term));
  }).map(entry => entry.key));

  return <>
    {questions.length > 0 && <div className={styles.search}>
      <label htmlFor="faq-search">Fragen und Antworten durchsuchen</label>
      <input id="faq-search" type="search" value={query} onChange={event => setQuery(event.target.value)} />
      <p role="status">
        {terms.length > 0 && (matches.size === 0
          ? 'Keine passenden Fragen gefunden.'
          : matches.size === 1 ? '1 passende Frage' : `${matches.size} passende Fragen`)}
      </p>
    </div>}
    {entries.map(entry => entry.text === undefined
      ? <div key={entry.key}>{entry.content}</div>
      : <div key={entry.key} hidden={!matches.has(entry.key)}>{entry.content}</div>)}
  </>;
}

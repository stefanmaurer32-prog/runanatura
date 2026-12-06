'use client';

import { useState, type ReactNode } from 'react';
import { createTextSearch } from '../../../lib/search-text';
import styles from '../../mitglieder/members.module.css';

const scopes = [
  { value: 'course', label: 'Kursangaben' },
  { value: 'chapter', label: 'Kapitel' },
  { value: 'lesson', label: 'Lektionen' }
] as const;

export type ComparisonEntry = {
  key: string;
  scope: typeof scopes[number]['value'];
  searchText: string;
  id?: string;
  content: ReactNode;
};

export default function CourseComparisonFilter({ entries }: { entries: ComparisonEntry[] }) {
  const [scope, setScope] = useState('all');
  const [search, setSearch] = useState('');
  const available = scopes.filter(option => entries.some(entry => entry.scope === option.value));
  const selectedScope = available.some(option => option.value === scope) ? scope : 'all';
  const matchesText = createTextSearch(search);
  const results = entries.map(entry => ({
    ...entry,
    matches: (selectedScope === 'all' || entry.scope === selectedScope) && matchesText(entry.searchText)
  }));
  const count = results.filter(entry => entry.matches).length;

  return <>
    {entries.length > 1 && <>
      <div className={styles.courseComparisonFilters}>
        <label className={styles.courseLessonSearch}>
          Änderungen suchen
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        {available.length > 1 && <label className={styles.courseLessonSearch}>
          Bereich
          <select value={selectedScope} onChange={event => setScope(event.target.value)}>
            <option value="all">Alle Bereiche</option>
            {available.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>}
      </div>
      <p role="status">
        {count === 0 ? 'Keine passenden Änderungen.' : `${count} von ${entries.length} Änderungen`}
      </p>
    </>}
    <ul hidden={count === 0}>
      {results.map(entry => <li key={entry.key} id={entry.id} hidden={!entry.matches}
        tabIndex={entry.id ? -1 : undefined} className={styles.comparisonChange}>
        {entry.content}
      </li>)}
    </ul>
  </>;
}

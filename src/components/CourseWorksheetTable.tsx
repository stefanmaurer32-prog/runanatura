'use client';

import { useState } from 'react';
import { courseTableLimits, courseTableText, type CourseTable } from '../lib/course-curriculum';
import styles from '../app/mitglieder/members.module.css';

export default function CourseWorksheetTable({ title, table, interactive, download }: {
  title: string;
  table: CourseTable;
  interactive: boolean;
  download: boolean;
}) {
  const [entries, setEntries] = useState<Record<string, string>>({});
  const fillable = interactive && table.fillable && table.rows.some(row => row.some(cell => !cell));
  const hasEntries = Object.values(entries).some(value => Boolean(value.trim()));

  function downloadEntries() {
    const rows = table.rows.map((row, rowIndex) => row.map((cell, columnIndex) =>
      cell || entries[`${rowIndex}-${columnIndex}`] || ''
    ));
    const file = new Blob([courseTableText(title, { ...table, rows })], { type: 'text/plain;charset=utf-8' });
    const href = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'runa-arbeitsblatt-tabelle.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }

  return <div>
    <table className={styles.courseTable}>
      <caption>{title}</caption>
      <thead><tr>{table.columns.map((column, index) => <th key={index} scope="col">{column}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, rowIndex) => <tr key={rowIndex}>
        {row.map((cell, columnIndex) => {
          const key = `${rowIndex}-${columnIndex}`;
          return <td key={columnIndex}>{fillable && !cell ? (
            <textarea className={styles.courseTableInput} rows={2} maxLength={courseTableLimits.cell}
              aria-label={`${table.columns[columnIndex]} · Zeile ${rowIndex + 1}`}
              value={entries[key] ?? ''}
              onChange={event => setEntries(current => ({ ...current, [key]: event.target.value }))} />
          ) : cell}</td>;
        })}
      </tr>)}</tbody>
    </table>
    {fillable && <div className={styles.materialActions}>
      <small>Deine Eingaben gelten für die geöffnete Lektion.</small>
      {download && <button type="button" className={styles.secondary} disabled={!hasEntries} onClick={downloadEntries}>
        Ausgefüllte Tabelle als Text herunterladen
      </button>}
    </div>}
  </div>;
}

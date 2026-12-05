'use client';

import { useState, useTransition } from 'react';
import { courseTableLimits, courseTableText, type CourseTable } from '../lib/course-curriculum';
import { saveWorkbookTableEntries } from '../app/mitglieder/(geschuetzt)/kursmaterial/workbook-table-actions';
import { sameWorkbookTableLayout, workbookTableRows, type WorkbookTableAnswer } from '../lib/workbook-table-answers';
import styles from '../app/mitglieder/members.module.css';

export default function CourseWorksheetTable({ title, table, interactive, download, storage }: {
  title: string;
  table: CourseTable;
  interactive: boolean;
  download: boolean;
  storage?: { slug: string; lessonId: string; blockId: string; version: number; saved?: WorkbookTableAnswer };
}) {
  const existing = storage?.saved;
  const sameLayout = existing && sameWorkbookTableLayout(existing.layout, table);
  const [entries, setEntries] = useState<Record<string, string>>(sameLayout ? existing.entries : {});
  const [revision, setRevision] = useState(existing?.revision ?? null);
  const [olderLayout, setOlderLayout] = useState(Boolean(existing && !sameLayout));
  const [notice, setNotice] = useState('');
  const [pending, startSaving] = useTransition();
  const fillable = interactive && table.fillable && table.rows.some(row => row.some(cell => !cell));
  const hasEntries = Object.values(entries).some(value => Boolean(value.trim()));

  function downloadEntries() {
    const rows = workbookTableRows(table, entries);
    const file = new Blob([courseTableText(title, { ...table, rows })], { type: 'text/plain;charset=utf-8' });
    const href = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'runa-arbeitsblatt-tabelle.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }

  function saveEntries() {
    if (!storage || pending || !hasEntries) return;
    if (olderLayout && !window.confirm('Diese Tabellenfassung speichern und deine frühere Eingabe ersetzen? Lade die frühere Fassung bei Bedarf zuerst unter «Meine ausgefüllten Tabellen» herunter.')) return;
    const nonempty = Object.fromEntries(Object.entries(entries).filter(([, value]) => value.trim()));
    setNotice('');
    startSaving(async () => {
      try {
        const result = await saveWorkbookTableEntries({
          slug: storage.slug, lessonId: storage.lessonId, blockId: storage.blockId,
          version: storage.version, revision, entries: nonempty
        });
        if (result.error) setNotice(result.error);
        else {
          setRevision(result.revision ?? null);
          setOlderLayout(false);
          setNotice('Tabelle im Konto gespeichert.');
        }
      } catch {
        setNotice('Die Tabelle konnte gerade nicht gespeichert werden.');
      }
    });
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
              disabled={pending} value={entries[key] ?? ''}
              onChange={event => setEntries(current => ({ ...current, [key]: event.target.value }))} />
          ) : cell}</td>;
        })}
      </tr>)}</tbody>
    </table>
    {fillable && <div className={styles.materialActions}>
      <small>{storage ? 'Du kannst deine Eingaben in deinem Konto speichern.' : 'Deine Eingaben gelten für die geöffnete Lektion.'}</small>
      {olderLayout && <small>Eine Eingabe zu einer früheren Fassung findest du unter «Meine ausgefüllten Tabellen».</small>}
      {storage && <button type="button" className={styles.primary} disabled={!hasEntries || pending} onClick={saveEntries}>
        {pending ? 'Wird gespeichert …' : 'Tabelle im Konto speichern'}
      </button>}
      {notice && <p role="status">{notice}</p>}
      {storage && revision && !olderLayout && (
        <a href={`/mitglieder/kursmaterial/${storage.slug}/druckansicht?lektion=${storage.lessonId}&antworten=eigene`}>
          Gespeicherte Tabelle drucken
        </a>
      )}
      {download && <button type="button" className={styles.secondary} disabled={!hasEntries} onClick={downloadEntries}>
        Ausgefüllte Tabelle als Text herunterladen
      </button>}
    </div>}
  </div>;
}

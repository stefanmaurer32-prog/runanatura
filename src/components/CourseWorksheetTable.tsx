'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { courseTableLimits, courseTableText, type CourseTable } from '../lib/course-curriculum';
import { saveWorkbookTableEntries } from '../app/mitglieder/(geschuetzt)/kursmaterial/workbook-table-actions';
import { sameWorkbookTableLayout, workbookTableRows, type WorkbookTableAnswer, type WorkbookTableEntries } from '../lib/workbook-table-answers';
import styles from '../app/mitglieder/members.module.css';

const autosaveDelay = 900;

function savedEntries(entries: WorkbookTableEntries) {
  return Object.fromEntries(Object.entries(entries).filter(([, value]) => value.trim()).sort(([a], [b]) => a.localeCompare(b)));
}

export default function CourseWorksheetTable({ title, table, interactive, download, storage, anchor }: {
  title: string;
  anchor?: string;
  table: CourseTable;
  interactive: boolean;
  download: boolean;
  storage?: { slug: string; lessonId: string; blockId: string; version: number; saved?: WorkbookTableAnswer };
}) {
  const router = useRouter();
  const existing = storage?.saved;
  const sameLayout = existing && sameWorkbookTableLayout(existing.layout, table);
  const [entries, setEntries] = useState<Record<string, string>>(sameLayout ? existing.entries : {});
  const [revision, setRevision] = useState(existing?.revision ?? null);
  const [olderLayout, setOlderLayout] = useState(Boolean(existing && !sameLayout));
  const [notice, setNotice] = useState('');
  const [autosave, setAutosave] = useState(false);
  const [lastSaved, setLastSaved] = useState(() => JSON.stringify(savedEntries(sameLayout ? existing.entries : {})));
  const saving = useRef(false);
  const [pending, startSaving] = useTransition();
  const fillable = interactive && table.fillable && table.rows.some(row => row.some(cell => !cell));
  const nonempty = useMemo(() => savedEntries(entries), [entries]);
  const snapshot = JSON.stringify(nonempty);
  const hasEntries = Object.keys(nonempty).length > 0;
  const dirty = snapshot !== lastSaved;
  useUnsavedChanges({ hasChanges: Boolean(storage && dirty), saving: pending });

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

  const saveEntries = useCallback((automatic = false) => {
    if (!storage || pending || saving.current || !hasEntries || !dirty) return;
    if (olderLayout && (automatic || !window.confirm('Diese Tabellenfassung speichern und deine frühere Eingabe ersetzen? Lade die frühere Fassung bei Bedarf zuerst unter «Meine ausgefüllten Tabellen» herunter.'))) return;
    saving.current = true;
    setNotice('');
    startSaving(async () => {
      try {
        const result = await saveWorkbookTableEntries({
          slug: storage.slug, lessonId: storage.lessonId, blockId: storage.blockId,
          version: storage.version, revision, entries: nonempty
        });
        if (result.error || !result.revision) {
          setAutosave(false);
          setNotice(result.error ?? 'Die Tabelle konnte gerade nicht gespeichert werden.');
        } else {
          setRevision(result.revision);
          setOlderLayout(false);
          setLastSaved(snapshot);
          setNotice('Tabelle im Konto gespeichert.');
          if (!revision || olderLayout) router.refresh();
        }
      } catch {
        setAutosave(false);
        setNotice('Die Tabelle konnte gerade nicht gespeichert werden.');
      } finally {
        saving.current = false;
      }
    });
  }, [router, storage, pending, hasEntries, dirty, olderLayout, revision, nonempty, snapshot]);

  useEffect(() => {
    if (!fillable || !autosave || !dirty || !hasEntries || olderLayout || pending) return;
    const timer = setTimeout(() => saveEntries(true), autosaveDelay);
    return () => clearTimeout(timer);
  }, [fillable, autosave, dirty, hasEntries, olderLayout, pending, saveEntries]);

  return <div id={anchor}>
    <table className={styles.courseTable}>
      <caption>{title}</caption>
      <thead><tr>{table.columns.map((column, index) => <th key={index} scope="col">
        {column}
        {!interactive && table.choices?.[index]?.length ? <small className={styles.courseTableChoices}>
          {table.choices[index].join(' · ')}
        </small> : null}
      </th>)}</tr></thead>
      <tbody>{table.rows.map((row, rowIndex) => <tr key={rowIndex}>
        {row.map((cell, columnIndex) => {
          const key = `${rowIndex}-${columnIndex}`;
          const options = table.choices?.[columnIndex] ?? [];
          const label = `${table.columns[columnIndex]} · Zeile ${rowIndex + 1}`;
          const update = (value: string) => setEntries(current => ({ ...current, [key]: value }));
          if (!fillable || cell) return <td key={columnIndex}>{cell}</td>;
          return <td key={columnIndex}>{options.length ? (
            <select className={styles.courseTableInput} aria-label={label} value={entries[key] ?? ''}
              onChange={event => update(event.target.value)}>
              <option value="">Wählen</option>
              {options.map(option => <option key={option} value={option}>{option}</option>)}
            </select>
          ) : <textarea className={styles.courseTableInput} rows={2} maxLength={courseTableLimits.cell}
            aria-label={label} value={entries[key] ?? ''} onChange={event => update(event.target.value)} />}</td>;
        })}
      </tr>)}</tbody>
    </table>
    {fillable && <div className={styles.materialActions}>
      <small>{storage ? 'Du kannst deine Eingaben in deinem Konto speichern.' : 'Deine Eingaben gelten für die geöffnete Lektion.'}</small>
      {olderLayout && <small>Eine Eingabe zu einer früheren Fassung findest du unter «Meine ausgefüllten Tabellen».</small>}
      {storage && !olderLayout && <label className={styles.courseOpenFilter}>
        <input type="checkbox" checked={autosave} onChange={event => setAutosave(event.target.checked)} />
        Änderungen in dieser Lektion automatisch speichern
      </label>}
      {storage && <button type="button" className={styles.primary} disabled={!hasEntries || !dirty || pending}
        onClick={() => saveEntries()}>
        {pending ? 'Wird gespeichert …' : 'Tabelle im Konto speichern'}
      </button>}
      {notice && <p role="status">{notice}</p>}
      {storage && dirty && <small>{hasEntries ? 'Es gibt ungespeicherte Änderungen.'
        : 'Zum Entfernen einer gespeicherten Tabelle öffne «Meine ausgefüllten Tabellen».'}</small>}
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

import { courseTableLimits, type CourseTable } from '../../../lib/course-curriculum';
import { createCoursePlannerTable } from '../../../lib/course-worksheet-templates';
import styles from '../../mitglieder/members.module.css';

export default function CourseTableEditor({ table, onChange }: {
  table: CourseTable;
  onChange: (table: CourseTable) => void;
}) {
  const { columns, rows } = table;
  const maxColumns = columns.length >= courseTableLimits.columns;
  const empty = columns.every(column => !column.trim()) && rows.every(row => row.every(cell => !cell.trim())) &&
    !table.choices?.some(list => list.some(option => option.trim()));

  function removeColumn(index: number) {
    onChange({
      ...table,
      columns: columns.filter((_, position) => position !== index),
      rows: rows.map(row => row.filter((_, position) => position !== index)),
      choices: table.choices?.filter((_, position) => position !== index)
    });
  }

  return <fieldset className={styles.courseOutlineEditor}>
    <legend>Spalten und Zeilen</legend>
    {empty && <label>Vorlage für die leere Tabelle
      <select value="" onChange={event => {
        const template = event.target.value;
        if (template !== 'week' && template !== 'month') return;
        onChange({ ...table, ...createCoursePlannerTable(template) });
      }}>
        <option value="">Vorlage auswählen</option>
        <option value="week">Wochenplan</option>
        <option value="month">Monatsplan</option>
      </select>
    </label>}
    <div className={styles.completionDetails}>
      {columns.map((column, index) => <div key={index}>
        <label>Spaltenüberschrift {index + 1}
          <input required maxLength={courseTableLimits.heading} value={column}
            onChange={event => onChange({ ...table,
              columns: columns.map((value, position) => position === index ? event.target.value : value)
            })} />
        </label>
        {table.fillable && <label>Auswahloptionen für Spalte {index + 1} (freiwillig)
          <textarea rows={3} maxLength={courseTableLimits.choices * (courseTableLimits.choice + 1)}
            value={table.choices?.[index]?.join('\n') ?? ''}
            onChange={event => onChange({ ...table, choices: columns.map((_, position) => position === index
              ? event.target.value.split('\n') : table.choices?.[position] ?? []) })} />
          <small>Erfasse zwei bis zehn Optionen, je eine pro Zeile. Ohne Optionen bleibt die Spalte ein Freitextfeld.</small>
        </label>}
        <button type="button" className={styles.secondary} disabled={columns.length <= 2}
          aria-label={`Spalte ${index + 1} entfernen`} onClick={() => removeColumn(index)}>Entfernen</button>
      </div>)}
    </div>
    <div>
      <button type="button" className={styles.secondary} disabled={maxColumns}
        onClick={() => onChange({ ...table, columns: [...columns, ''], rows: rows.map(row => [...row, '']),
          choices: table.choices ? [...table.choices, []] : undefined })}>Spalte hinzufügen</button>
    </div>
    {rows.map((row, rowIndex) => <fieldset className={styles.courseOutlineEditor} key={rowIndex}>
      <legend>Zeile {rowIndex + 1}</legend>
      <div className={styles.completionDetails}>
        {row.map((cell, columnIndex) => <label key={columnIndex}>{columns[columnIndex] || `Spalte ${columnIndex + 1}`}
          <textarea rows={2} maxLength={courseTableLimits.cell} value={cell}
            onChange={event => onChange({ ...table, rows: rows.map((current, position) => position === rowIndex
              ? current.map((value, column) => column === columnIndex ? event.target.value : value)
              : current) })} />
        </label>)}
      </div>
      <div><button type="button" className={styles.secondary} disabled={rows.length <= 1}
        aria-label={`Zeile ${rowIndex + 1} entfernen`} onClick={() => onChange({
          ...table, rows: rows.filter((_, position) => position !== rowIndex)
        })}>Zeile entfernen</button></div>
    </fieldset>)}
    <label className={styles.courseOpenFilter}>
      <input type="checkbox" checked={Boolean(table.fillable)}
        onChange={event => onChange({ ...table, fillable: event.target.checked ? true : undefined })} />
      Leere Zellen in der Lektion ausfüllbar machen
    </label>
    <small>Leere Zellen bieten Platz für handschriftliche Einträge im Ausdruck.</small>
    <div>
      <button type="button" className={styles.secondary} disabled={rows.length >= courseTableLimits.rows}
        onClick={() => onChange({ ...table, rows: [...rows, columns.map(() => '')] })}>Zeile hinzufügen</button>
    </div>
  </fieldset>;
}

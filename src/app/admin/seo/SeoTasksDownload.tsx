'use client';

import { spreadsheetCsv } from '../../../lib/spreadsheet-csv';
import styles from './seo.module.css';

type SeoTask = {
  priority: number;
  title: string;
  path: string;
  label: string;
  href: string;
};

export default function SeoTasksDownload({ tasks }: { tasks: SeoTask[] }) {
  function download() {
    const rows = [
      ['Priorität', 'Seite', 'Seitenpfad', 'Aufgabe', 'Adminlink'],
      ...tasks.map(task => [
        task.priority, task.title, task.path, task.label, new URL(task.href, window.location.origin).href
      ])
    ];
    const objectUrl = URL.createObjectURL(new Blob([spreadsheetCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = 'runa-natura-seo-aufgaben.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  }

  return <button className={styles.taskExport} type="button" onClick={download}>Aufgaben als CSV herunterladen</button>;
}

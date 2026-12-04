import Link from 'next/link';
import { growthPath, journalKinds, journalMoods, type GrowthPeriod } from '../../../../lib/runa-growth';
import type { JournalFilters } from '../../../../lib/runa-journal';
import styles from '../../members.module.css';

export default function JournalFiltersForm({ values, period, anchor, today, reset }: {
  values: JournalFilters; period: GrowthPeriod; anchor: string | null; today: string; reset?: string;
}) {
  return (
    <form action={`${growthPath}#tagebuch`} method="get">
      <input type="hidden" name="zeitraum" value={period} />
      {anchor && <input type="hidden" name="datum" value={anchor} />}
      <label>In Titel und Notiz suchen<input type="search" name="suche" maxLength={120} defaultValue={values.suche} /></label>
      <label>Von<input type="date" name="von" min="1900-01-01" max={today} defaultValue={values.von} /></label>
      <label>Bis<input type="date" name="bis" min="1900-01-01" max={today} defaultValue={values.bis} /></label>
      <label>Art<select name="art" defaultValue={values.art}>
        <option value="">Alle Arten</option>
        {Object.entries(journalKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Stimmung filtern<select name="stimmung" defaultValue={values.stimmung}>
        <option value="">Alle Stimmungen</option>
        {Object.entries(journalMoods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <div className={styles.materialActions}>
        <button type="submit" className={styles.secondary}>Einträge filtern</button>
        {reset && <Link href={reset}>Filter zurücksetzen</Link>}
      </div>
    </form>
  );
}

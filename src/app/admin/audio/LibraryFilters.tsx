import Link from 'next/link';

import { audioLibraryHref, audioViews, type AudioFilters, type AudioView } from '../../../lib/audio-admin-filters';
import type { AudioCategory } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';

export default function LibraryFilters({ filters, categories }: { filters: AudioFilters; categories: AudioCategory[] }) {
  const views = Object.entries(audioViews) as [AudioView, string][];
  return (
    <>
      <nav aria-label="Ansichten der Meditationsbibliothek" className={styles.audioAdminTabs}>
        {views.map(([view, label]) => (
          <Link key={view} aria-current={filters.view === view ? 'page' : undefined}
            href={audioLibraryHref(filters, view, 1)}>{label}</Link>
        ))}
      </nav>
      <form method="get" action="/admin/audio#audio-entries" className={styles.audioAdminFilters} aria-label="Meditationen filtern">
        <label htmlFor="audio-search">Titel suchen</label>
        <input id="audio-search" name="suche" type="search" maxLength={120} defaultValue={filters.query} />

        <label htmlFor="audio-category">Kategorie</label>
        <select id="audio-category" name="kategorie" defaultValue={filters.category}>
          <option value="">Alle Kategorien</option>
          <option value="ohne">Ohne Kategorie</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>

        <label htmlFor="audio-status">Veröffentlichungsstatus</label>
        <select id="audio-status" name="ansicht" defaultValue={filters.view}>
          {views.map(([view, label]) => <option key={view} value={view}>{label}</option>)}
        </select>

        <label htmlFor="audio-access">Zugangsberechtigung</label>
        <select id="audio-access" name="zugang" defaultValue={filters.access}>
          <option value="">Alle Zugangsarten</option>
          <option value="kostenlos">Kostenlos für Mitglieder</option>
          <option value="kostenpflichtig">Einzelpreis hinterlegt</option>
          <option value="paket">Ausschliesslich im Paket</option>
        </select>

        <label htmlFor="audio-from">Erstellt ab</label>
        <input id="audio-from" name="von" type="date" defaultValue={filters.from} max={filters.until || undefined} />
        <label htmlFor="audio-until">Erstellt bis</label>
        <input id="audio-until" name="bis" type="date" defaultValue={filters.until} min={filters.from || undefined} />

        <div className={styles.materialActions}>
          <button type="submit" className={styles.secondary}>Filtern</button>
          <Link href="/admin/audio#audio-entries">Filter zurücksetzen</Link>
        </div>
      </form>
    </>
  );
}

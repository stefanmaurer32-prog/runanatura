import styles from '../../members.module.css';
import { changeCourseFavorite, type CourseFavoriteSource } from './favorite-actions';

export function FavoriteNotice({ status }: { status?: string | string[] }) {
  if (status === 'gemerkt') return <p className={styles.notice} role="status">Zu deinen Favoriten hinzugefügt.</p>;
  if (status === 'entfernt') return <p className={styles.notice} role="status">Aus deinen Favoriten entfernt.</p>;
  if (status === 'fehler') return <p className={styles.notice} role="alert">Die Favoriten konnten gerade nicht geändert werden.</p>;
  return null;
}

export default function CourseFavorite({ slug, title, active, returnTo, search = '', openOnly = false }: {
  slug: string;
  title: string;
  active: boolean;
  returnTo: CourseFavoriteSource;
  search?: string;
  openOnly?: boolean;
}) {
  const label = active ? 'Aus Favoriten entfernen' : 'Als Favorit merken';
  return (
    <form action={changeCourseFavorite.bind(null, slug, !active, returnTo, search, openOnly)}>
      <button className={styles.secondary} type="submit" aria-label={`${label} · ${title}`}>
        {label}
      </button>
    </form>
  );
}

import type { ManagedAudioEntry } from '../../../lib/runa-audio';
import styles from '../../mitglieder/members.module.css';
import { manageAudioEntry } from './actions';

export default function EntryActions({ entry }: { entry: ManagedAudioEntry }) {
  const manage = manageAudioEntry.bind(null, entry.id, entry.revision, crypto.randomUUID());
  const canCopy = entry.kind === 'insight' || Boolean(entry.uploaded_at);
  if (entry.lifecycle === 'trash') {
    return (
      <form action={manage}>
        <button type="submit" name="operation" value="restore" className={styles.secondary}>Als Entwurf wiederherstellen</button>
      </form>
    );
  }
  return (
    <details className={styles.savedPreview}>
      <summary>Weitere Aktionen</summary>
      <form action={manage} className={styles.materialActions}>
        {canCopy && <button type="submit" name="operation" value="duplicate" className={styles.secondary}>Duplizieren</button>}
        {entry.lifecycle === 'archived' ? (
          <button type="submit" name="operation" value="restore" className={styles.secondary}>Als Entwurf wiederherstellen</button>
        ) : (
          <button type="submit" name="operation" value="archive" className={styles.secondary}>Archivieren</button>
        )}
        <button type="submit" name="operation" value="trash" className={styles.secondary}>In den Papierkorb verschieben</button>
      </form>
    </details>
  );
}

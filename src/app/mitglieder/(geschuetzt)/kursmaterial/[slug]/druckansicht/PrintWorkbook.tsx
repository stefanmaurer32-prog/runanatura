'use client';

import styles from '../../../../members.module.css';

export default function PrintWorkbook() {
  return <button className={styles.primary} type="button" onClick={() => window.print()}>Drucken oder als PDF speichern</button>;
}

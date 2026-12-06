import type { Metadata } from 'next';
import styles from '../../mitglieder/members.module.css';
import DownloadForm from './DownloadForm';

export const metadata: Metadata = {
  title: 'Geschützter Bericht · Runa Natura',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PrivacyDownloadPage() {
  return <section className={styles.members}>
    <h1>Geschützter Datenschutzbericht</h1>
    <p>Gib den separat erhaltenen Zugangscode ein. Der Bericht kann einmal heruntergeladen werden.</p>
    <DownloadForm />
  </section>;
}

import type { Metadata } from 'next';
import AccountSecurityPanel from '../../../components/AccountSecurityPanel';
import styles from '../admin-sections.module.css';

export const metadata: Metadata = { title: 'Admin-Kontosicherheit | RUNA NATURA', robots: { index: false, follow: false } };

export default async function AdminAccountSecurity({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  return <section className={styles.page}><AccountSecurityPanel admin next={(await searchParams).weiter} /></section>;
}

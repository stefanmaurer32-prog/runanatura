import type { Metadata } from 'next';
import AccountSecurityPanel from '../../../components/AccountSecurityPanel';
import styles from '../members.module.css';

export const metadata: Metadata = { title: 'Kontosicherheit | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MemberAccountSecurity({ searchParams }: { searchParams: Promise<{ weiter?: string }> }) {
  return <section className={styles.members}><AccountSecurityPanel admin={false} next={(await searchParams).weiter} /></section>;
}

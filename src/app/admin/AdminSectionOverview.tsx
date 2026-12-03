import Link from 'next/link';
import type { websiteAdmin } from './admin-sections';
import { requireAdminSectionUser } from '../../lib/admin-section-user';
import styles from './admin-sections.module.css';

export default async function AdminSectionOverview({ group }: { group: typeof websiteAdmin }) {
  await requireAdminSectionUser();
  return (
    <section className={styles.page}>
      <h1>{group.title}</h1>
      <div className={styles.cards}>
        {group.sections.map(item => (
          <article key={item.href} className={styles.card}>
            <h2><Link href={item.href}>{item.title}</Link></h2>
            <p>{item.description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

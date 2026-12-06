'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getAdminSection } from './admin-sections';
import styles from './admin-sections.module.css';

export default function AdminSectionNav() {
  const section = getAdminSection(usePathname());
  if (!section) return null;

  const { group, active } = section;
  return (
    <nav className={styles.sectionNav} aria-label={group.title}>
      <div className={styles.breadcrumbs}>
        <Link className={styles.navLink} href="/admin">Administration</Link>
        <Link className={styles.navLink} href={group.href} aria-current={active === group.href ? 'page' : undefined}>{group.title}</Link>
      </div>
      {group.sections.length > 0 && <ul>
        {group.sections.map(item => (
          <li key={item.href}><Link className={styles.navLink} href={item.href} aria-current={active === item.href ? 'page' : undefined}>{item.title}</Link></li>
        ))}
      </ul>}
    </nav>
  );
}

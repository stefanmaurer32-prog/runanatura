import Link from 'next/link';
import { developmentPageSize } from '../../../../lib/runa-development-plan';
import styles from '../../members.module.css';

export default function PlanPages({ page, total, path, parameter = 'seite', anchor = '', label = 'Seiten im Entwicklungsplan' }: {
  page: number; total: number; path: string; parameter?: string; anchor?: string; label?: string;
}) {
  const pages = Math.ceil(total/developmentPageSize);
  if (page===1 && pages<=1) return null;
  const href = (number: number) => path + (number === 1 ? '' : `?${parameter}=${number}`) + anchor;
  return <nav className={styles.materialActions} aria-label={label}>
    {page>1 && <Link href={href(Math.min(Math.max(1,pages),page-1))}>Vorherige Seite</Link>}
    {page<pages && <Link href={href(page+1)}>Nächste Seite</Link>}
  </nav>;
}

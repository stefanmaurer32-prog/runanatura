import { MemberNavigation, memberNavigationItem } from '../../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';
import { listParticipationConfirmations, participationPath } from '../../../../../lib/runa-course-participation';
import { requireRunaMember } from '../../../../../lib/runa-member';
import { formatCalendarTimestamp } from '../../../../../lib/zurich-calendar';
import styles from '../../../members.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Meine Teilnahmebestätigungen | RUNA NATURA',
  robots: { index: false, follow: false }
};

export default async function ParticipationConfirmationsPage({ searchParams }: {
  searchParams: Promise<{ seite?: string | string[] }>;
}) {
  const [member, { seite }] = await Promise.all([requireRunaMember(), searchParams]);
  const page = typeof seite === 'string' && /^[1-9]\d{0,3}$/.test(seite) ? Number(seite) : 1;
  const data = await listParticipationConfirmations(member, page).catch(() => null);

  return <section className={styles.members}>
    <Link href="/mitglieder/kursmaterial" className={memberNavigationItem}>Zur Runa Lernwelt</Link>
    <h1>Meine Teilnahmebestätigungen</h1>
    {!data ? <p role="alert">Deine Teilnahmebestätigungen konnten gerade nicht geladen werden.</p>
      : data.confirmations.length === 0 ? <p>Auf dieser Seite gibt es noch keine Teilnahmebestätigungen.</p>
      : <ul className={styles.materialCards}>
        {data.confirmations.map(confirmation => <li className={styles.card} key={confirmation.id}>
          <h2>{confirmation.course_title}</h2>
          <p>Ausgestellt am {formatCalendarTimestamp(confirmation.issued_at)}</p>
          <Link href={`${participationPath}/${confirmation.id}`} prefetch={false}>Teilnahmebestätigung öffnen</Link>
        </li>)}
      </ul>}
    {data && (page > 1 || page < data.pages) && <MemberNavigation aria-label="Seiten">
      {page > 1 && <Link href={`?seite=${page - 1}`}>Vorherige Seite</Link>}
      {page < data.pages && <Link href={`?seite=${page + 1}`}>Nächste Seite</Link>}
    </MemberNavigation>}
  </section>;
}

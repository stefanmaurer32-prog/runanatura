import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatPrice } from '../../../../lib/public-offers';
import { growthPath } from '../../../../lib/runa-growth';
import { requireRunaMember } from '../../../../lib/runa-member';
import { sessionChangeAccountPath } from '../../../../lib/session-change';
import { calendarDateKey, formatCalendarDay, formatCalendarSessionTime } from '../../../../lib/zurich-calendar';
import styles from '../../members.module.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Meine Buchungen | RUNA NATURA',
  robots: { index: false, follow: false }
};

const bookingPath = '/mitglieder/buchungen';
const pageSize = 20;
const bookingStatuses = new Map([
  ['pending', 'Offen'],
  ['confirmed', 'Bestätigt'],
  ['waitlisted', 'Warteliste'],
  ['cancelled', 'Storniert'],
  ['completed', 'Abgeschlossen'],
  ['no_show', 'Nicht teilgenommen'],
  ['expired', 'Abgelaufen']
]);

type MemberBooking = {
  booking_number: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  session_status: string;
  status: string;
  participants: number;
  total_price: number | null;
  is_test_booking: boolean;
  workshop_attended?:boolean;
};

export default async function MemberBookings({
  searchParams
}: {
  searchParams: Promise<{ seite?: string | string[] }>;
}) {
  const { supabase } = await requireRunaMember();
  const { seite } = await searchParams;
  const page = typeof seite === 'string' && /^[1-9][0-9]{0,5}$/.test(seite) ? Number(seite) : 1;
  const { data, error } = await supabase.rpc('get_my_bookings', { p_offset: (page - 1) * pageSize });
  const bookings = !error && Array.isArray(data) ? data as MemberBooking[] : null;
  const hasNextPage = bookings !== null && bookings.length > pageSize;

  return (
    <section className={styles.members}>
      <Link href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</Link>
      <h1>Meine Buchungen</h1>
      <p><Link href={sessionChangeAccountPath} className={memberNavigationItem}>Terminänderungen beantworten</Link></p>

      {bookings === null ? (
        <p className={styles.notice} role="alert">Deine Buchungen konnten gerade nicht geladen werden. Bitte versuche es später erneut.</p>
      ) : bookings.length === 0 ? (
        <p className={styles.notice}>{page === 1 ? 'Deinem Konto sind noch keine Buchungen zugeordnet.' : 'Auf dieser Seite gibt es keine Buchungen.'}</p>
      ) : (
        <ul className={styles.materialCards}>
          {bookings.slice(0, pageSize).map(booking => (
            <li className={styles.card} key={booking.booking_number}>
              <div className={styles.materialHeader}>
                <h2>{booking.title}</h2>
                <span className={styles.materialStatus}>{bookingStatuses.get(booking.status) ?? 'Status unbekannt'}</span>
              </div>
              <p>
                <time dateTime={booking.starts_at}>{formatCalendarDay(calendarDateKey(booking.starts_at))}</time>
                {' · '}{formatCalendarSessionTime(booking.starts_at, booking.ends_at)}
                {booking.location && ` · ${booking.location}`}
              </p>
              <p>
                Buchung {booking.booking_number} · {booking.participants} {booking.participants === 1 ? 'Platz' : 'Plätze'}
                {booking.total_price !== null && ` · ${formatPrice(booking.total_price)}`}
                {booking.is_test_booking && ' · Testbuchung'}
              </p>
              {booking.workshop_attended && <p><strong>Workshop-Teilnahme bestätigt</strong>{' · '}<Link href={growthPath}>Meine Entwicklung</Link></p>}
              {booking.session_status === 'cancelled' && <p>Der Termin wurde abgesagt.</p>}
            </li>
          ))}
        </ul>
      )}

      {(page > 1 || hasNextPage) && (
        <MemberNavigation aria-label="Seiten der Buchungsübersicht">
          {page > 1 && <Link href={page === 2 ? bookingPath : `${bookingPath}?seite=${page - 1}`}>Zurück</Link>}
          <span>Seite {page}</span>
          {hasNextPage && <Link href={`${bookingPath}?seite=${page + 1}`}>Weiter</Link>}
        </MemberNavigation>
      )}
    </section>
  );
}

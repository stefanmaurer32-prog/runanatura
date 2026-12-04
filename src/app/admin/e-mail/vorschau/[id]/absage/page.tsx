import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../../lib/course-curriculum';
import { cancellationTemplates } from '../../../../../../lib/course-cancellation';
import { readBookingCancellationEmailPreview } from '../../../../../../lib/email-preview-data';
import styles from '../../../../../mitglieder/members.module.css';
import EmailPreviewCard from '../../../EmailPreviewCard';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Vorschau der Kursabsage | RUNA NATURA', robots: { index: false, follow: false } };

export default async function BookingCancellationEmailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, admin] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const result = await readBookingCancellationEmailPreview(admin, id).catch(() => false as const);
  if (result === null) notFound();

  return (
    <section className={styles.members}>
      <Link href={`/admin/e-mail/vorschau/${id}`}>Zurück zur E-Mail-Vorschau der Buchung</Link>
      <h1>Vorschau der Kursabsage</h1>
      {!result ? <p role="alert">Die Absage-E-Mail konnte gerade nicht geladen werden.</p> : <>
        <h2>{result.offer.title}</h2>
        <p>Buchung {result.booking.booking_number}</p>
        <p>{result.booking.email ? `Empfängeradresse · ${result.booking.email}` : 'Für diese Buchung fehlt die Empfängeradresse.'}</p>
        <p className={styles.notice}>Diese Vorschau verwendet die gespeicherten Buchungsdaten. Prüfe die Vorlage anhand des tatsächlichen Absagegrunds und des Zahlungsbelegs.</p>
        <Link href={`/admin/buchungen/durchfuehrung/${result.session.id}/absage`}>Zur Absageprüfung</Link>
        {result.messages.length === 0 ? <p>Es sind keine Absagevorlagen aktiv.</p> : (
          <ul className={styles.materialCards}>
            {result.messages.map(({ id: templateId, event, draft, content, issues, isReleased }) => (
              <li className={styles.card} key={templateId}>
                <h2>{cancellationTemplates[event]}</h2>
                <p><Link href={`/admin/e-mail/${templateId}`}>{draft?.title ?? 'Vorlage öffnen'}</Link> · {isReleased ? 'Freigegebene Fassung' : 'Vorlagenentwurf'}</p>
                {issues.length > 0 && <ul aria-label="Hinweise zum Vorlageninhalt">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
                {draft && content && <EmailPreviewCard draft={draft} content={content} showButtonTarget />}
              </li>
            ))}
          </ul>
        )}
      </>}
    </section>
  );
}

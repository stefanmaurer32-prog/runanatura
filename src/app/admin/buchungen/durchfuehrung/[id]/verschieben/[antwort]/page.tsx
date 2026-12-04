import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../../../lib/course-curriculum';
import { bookingEmailValues } from '../../../../../../../lib/email-booking-preview';
import { loadEmailPlaceholders } from '../../../../../../../lib/email-placeholder-data';
import { previewRuleMessage } from '../../../../../../../lib/email-rule-preview';
import type { EmailDraft, EmailTemplate } from '../../../../../../../lib/email-template';
import { sessionChangeAccountHref, type AdminSessionChange } from '../../../../../../../lib/session-change';
import { formatCalendarTimestamp } from '../../../../../../../lib/zurich-calendar';
import EmailPreviewCard from '../../../../../e-mail/EmailPreviewCard';
import styles from '../../../../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail zur Terminverschiebung | RUNA NATURA', robots: { index: false, follow: false } };

function guestDraft(draft: EmailDraft | null) {
  if (draft?.buttonUrl === '{{kundenkonto}}') return { ...draft, buttonUrl: '', buttonLabel: '' };
  return draft;
}

export default async function MoveCourseEmailPage({ params }: { params: Promise<{ id: string; antwort: string }> }) {
  const [{ id, antwort }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id) || !isLessonId(antwort)) notFound();
  const { data, error } = await supabase.rpc('runa_read_admin_session_change', { p_session: id, p_response: antwort });
  const item = error ? null : data as AdminSessionChange | null;
  const response = item?.responses[0];
  if (!error && (!item?.change?.current || !response)) notFound();
  const back = `/admin/buchungen/durchfuehrung/${id}/verschieben`;
  if (!item?.change || !response) return <section className={styles.page}>
    <Link href={back}>Zurück zur Terminverschiebung</Link>
    <h1>E-Mail zur Terminverschiebung</h1>
    <p role="alert">Die Buchung konnte gerade nicht geladen werden.</p>
  </section>;

  const [templates, placeholders] = await Promise.all([
    supabase.from('runa_email_templates').select('id,segment,event_key,purpose,draft,released,revision,trashed_at')
      .eq('event_key', 'kurs_verschiebung').eq('segment', 'kurse').eq('purpose', 'transactional')
      .is('trashed_at', null).order('id'),
    loadEmailPlaceholders(supabase).catch(() => null)
  ]);
  const accountLink = response.has_account ? sessionChangeAccountHref(response.id) : undefined;
  const values = {
    ...bookingEmailValues({
      booking_number: response.booking_number, first_name: response.first_name, last_name: response.last_name,
      email: response.email, status: 'confirmed', is_test_booking: false, reservation_expires_at: null,
      total_price: null, currency: null
    }, { starts_at: item.change.new_start, ends_at: item.change.new_end, location: item.location, status: 'scheduled' },
    { title: item.title, location: item.location, requirements: null }),
    kundenkonto: accountLink
  };
  const messages = templates.error || !placeholders ? null : (templates.data as EmailTemplate[]).map(template => ({
    id: template.id,
    ...previewRuleMessage(response.has_account ? template : {
      ...template, draft: guestDraft(template.draft) ?? template.draft, released: guestDraft(template.released)
    }, placeholders, values)
  }));

  return (
    <section className={styles.page}>
      <Link href={back}>Zurück zur Terminverschiebung</Link>
      <h1>E-Mail zur Terminverschiebung</h1>
      <p>Buchung {response.booking_number} · {response.email ?? 'Empfängeradresse fehlt'}</p>
      <p>Vorher {formatCalendarTimestamp(item.change.previous_start)} · neu {formatCalendarTimestamp(item.change.new_start)}</p>
      <p>{accountLink ? 'Die Rückmeldung im Kundenkonto ist dieser Buchung zugeordnet.' : 'Für diese Buchung ist eine persönliche Rückmeldung vorgesehen.'}</p>
      {accountLink && <p>Kontolink in der Vorschau · {accountLink}</p>}
      {messages === null ? <p role="alert">Die Vorlage konnte gerade nicht geladen werden.</p>
        : messages.length === 0 ? <p>Die Vorlage «Kursverschiebung» ist derzeit nicht verfügbar.</p>
        : <div className={styles.week}>
          {messages.map(({ id: templateId, draft, content, isReleased, issues }) => (
            <div key={templateId} className={styles.card}>
              <p><Link href={`/admin/e-mail/${templateId}`}>Vorlage bearbeiten</Link> · {isReleased ? 'Freigegebene Fassung' : 'Vorlagenentwurf'}</p>
              {issues.length > 0 && <ul aria-label="Hinweise zum Vorlageninhalt">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
              {draft && content && <EmailPreviewCard draft={draft} content={content} showButtonTarget />}
            </div>
          ))}
        </div>}
    </section>
  );
}

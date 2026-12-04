import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../../../lib/course-curriculum';
import { loadEmailPlaceholders } from '../../../../../../../lib/email-placeholder-data';
import type { EmailTemplate } from '../../../../../../../lib/email-template';
import { sessionChangeEmailQueuePath } from '../../../../../../../lib/email-test-queue';
import { sessionChangeAccountHref } from '../../../../../../../lib/session-change';
import { readSessionChangeEmailContexts, readSessionChangeRuleMessages, renderSessionChangeEmail } from '../../../../../../../lib/session-change-email';
import { formatCalendarTimestamp } from '../../../../../../../lib/zurich-calendar';
import EmailPreviewCard from '../../../../../e-mail/EmailPreviewCard';
import EmailRulePreviewList from '../../../../../e-mail/EmailRulePreviewList';
import styles from '../../../../../admin-sections.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail zur Terminverschiebung | RUNA NATURA', robots: { index: false, follow: false } };

export default async function MoveCourseEmailPage({ params }: { params: Promise<{ id: string; antwort: string }> }) {
  const [{ id, antwort }, { supabase }] = await Promise.all([params, requireAdminSectionUser()]);
  if (!isLessonId(id) || !isLessonId(antwort)) notFound();
  const contexts = await readSessionChangeEmailContexts(supabase, null, antwort).catch(() => null);
  const row = contexts?.[0];
  if (contexts && (!row || row.session_id !== id)) notFound();
  const back = `/admin/buchungen/durchfuehrung/${id}/verschieben`;
  if (!row) return <section className={styles.page}>
    <Link href={back}>Zurück zur Terminverschiebung</Link>
    <h1>E-Mail zur Terminverschiebung</h1>
    <p role="alert">Die Buchung konnte gerade nicht geladen werden.</p>
  </section>;

  const preview = await readSessionChangeRuleMessages(supabase, [row]).catch(() => null);
  const ruleMessages = preview?.entries[0]?.messages;
  let templates = null;
  if (ruleMessages?.length === 0) {
    const [source, placeholders] = await Promise.all([
      supabase.from('runa_email_templates').select('id,segment,event_key,purpose,draft,released,revision,trashed_at')
        .eq('event_key', 'kurs_verschiebung').eq('segment', 'kurse').eq('purpose', 'transactional')
        .is('trashed_at', null).order('id'),
      loadEmailPlaceholders(supabase).catch(() => null)
    ]);
    if (!source.error && placeholders) templates = (source.data as EmailTemplate[]).map(template => ({
      id: template.id, ...renderSessionChangeEmail(row, template, placeholders)
    }));
  }
  const accountLink = row.has_account ? sessionChangeAccountHref(row.id) : undefined;

  return (
    <section className={styles.page}>
      <Link href={back}>Zurück zur Terminverschiebung</Link>
      <h1>E-Mail zur Terminverschiebung</h1>
      <p>Buchung {row.booking_number} · {row.email ?? 'Empfängeradresse fehlt'}</p>
      <p>Vorher {formatCalendarTimestamp(row.previous_start)} · neu {formatCalendarTimestamp(row.new_start)}</p>
      <p>{accountLink ? 'Die Rückmeldung im Kundenkonto ist dieser Buchung zugeordnet.' : 'Für diese Buchung ist eine persönliche Rückmeldung vorgesehen.'}</p>
      {accountLink && <p>Kontolink in der Vorschau · {accountLink}</p>}
      <div className={styles.attendanceActions}>
        <Link href={sessionChangeEmailQueuePath}>Terminverschiebungen in der Testwarteschlange</Link>
        <Link href="/admin/e-mail/regeln">Versandregeln verwalten</Link>
      </div>
      {ruleMessages && ruleMessages.length > 0 ? <>
        {preview?.truncated && <p role="alert">Es werden die ersten 100 passenden Versandregeln angezeigt.</p>}
        <EmailRulePreviewList messages={ruleMessages} empty="Für diesen Termin ist keine passende Versandregel erfasst."
          testContext={{ kind: 'session_change', contextId: row.id, packageId: null }} />
      </> : !templates ? <p role="alert">Die Vorlage oder die Versandregeln konnten gerade nicht geladen werden.</p>
        : !templates.length ? <p>Für diese Terminverschiebung ist keine Vorlage verfügbar.</p>
        : <div className={styles.week}>
          {templates.map(({ id: templateId, draft, content, isReleased, issues }) => (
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

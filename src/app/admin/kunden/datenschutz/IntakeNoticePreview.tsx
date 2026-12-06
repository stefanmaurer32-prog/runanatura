import Link from 'next/link';
import { privacyIntakeMessage } from '../../../../lib/privacy-intake-message';
import { loadEmailPlaceholders } from '../../../../lib/email-placeholder-data';
import { emailPlaceholderRenderer } from '../../../../lib/email-placeholders';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';

export default async function IntakeNoticePreview({ eventKey, reference, report }: {
  eventKey: string;
  reference: string | number;
  report?: { recipient: string; firstName: string; revision: number };
}) {
  const isReport = eventKey === 'privacy_report_customer' && report;
  if (!isReport && !['privacy_intake_customer', 'privacy_intake_admin'].includes(eventKey)) return null;
  const { supabase } = await requireAdminSectionUser();
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== 'aal2') return null;

  const { data, error } = await supabase.from('runa_email_templates')
    .select('id,draft,released').eq('event_key', eventKey).eq('segment', 'eigene')
    .is('trashed_at', null).limit(2);
  if (error) return <p role="alert">Die Vorlage konnte nicht geladen werden.</p>;
  if (!data?.length) return <p>Für diese Nachricht fehlt eine aktive E-Mail-Vorlage.</p>;
  if (data.length > 1) return <p role="alert">Dieser Nachricht sind mehrere aktive Vorlagen zugeordnet.</p>;

  const template = data[0];
  const snapshot = template.released ?? template.draft;
  const placeholders = await loadEmailPlaceholders(supabase).catch(() => null);
  if (!placeholders) return <p role="alert">Die E-Mail-Platzhalter konnten nicht geladen werden.</p>;
  const render = emailPlaceholderRenderer(placeholders, 'eigene', 'delivery');
  const subject = render(typeof snapshot?.subject === 'string' ? snapshot.subject : '');
  const body = render(typeof snapshot?.body === 'string' ? snapshot.body : '');
  const firstName = isReport ? isReport.firstName.replace(/\s+/g, ' ').trim() : '';
  const bodyWithGreeting = firstName ? [`Hallo ${firstName}`, body.text].filter(Boolean).join('\n\n') : body.text;
  const message = privacyIntakeMessage(subject.text, bodyWithGreeting, reference);
  const hasIssues = [...subject.missing, ...subject.invalid, ...body.missing, ...body.invalid].length > 0;

  return <details>
    <summary>{isReport ? 'Vorschau der Begleitmail' : 'Nachrichtenvorschau'} · {template.released ? 'Freigegebene Fassung' : 'Entwurf'}</summary>
    {isReport && <p>Empfängeradresse {isReport.recipient} · Berichtsrevision {isReport.revision}</p>}
    {hasIssues ? <p role="alert">Die Vorlage enthält Platzhalter, die für diese Vorschau nicht aufgelöst werden konnten.</p>
      : <label>Vorbereitete Nachricht zum Kopieren
        <textarea readOnly rows={8} value={`Betreff: ${message.subject || 'Ohne Betreff'}\n\n${message.body}`} />
      </label>}
    <Link href={`/admin/e-mail/${encodeURIComponent(template.id)}`}>Zugehörige E-Mail-Vorlage öffnen</Link>
  </details>;
}

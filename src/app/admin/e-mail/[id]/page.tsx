import type { Metadata } from 'next';
import { intakeReferenceToken } from '../../../../lib/privacy-intake-message';
import { faqSearchText, publishedFaqQuestions } from '../../../../lib/cms-faq-catalog';
import { getPublishedCmsSnapshot } from '../../../../lib/published-cms-snapshot';
import { compassHref, compassSlugValid } from '../../../../lib/compass-definition';
import { publicCompassLinkOptions } from '../../../../lib/runa-compass';
import { sitemapOrigin } from '../../../../lib/site-sitemap';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { loadEmailPlaceholders } from '../../../../lib/email-placeholder-data';
import { blankDraft, segments, type EmailDraft, type EmailTemplate } from '../../../../lib/email-template';
import styles from '../../../mitglieder/members.module.css';
import TemplateAction from '../TemplateAction';
import TemplateEditor from '../TemplateEditor';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorlage | RUNA NATURA', robots: { index: false, follow: false } };

const notices = new Map([
  ['gespeichert', 'Der Entwurf wurde gespeichert.'],
  ['freigegeben', 'Die gespeicherte Fassung ist freigegeben. Automatischer Versand ist deaktiviert.'],
  ['kopiert', 'Die Vorlage wurde als neuer Entwurf kopiert.'],
  ['wiederhergestellt', 'Die Vorlage wurde aus dem Papierkorb wiederhergestellt.'],
  ['version', 'Die frühere Fassung wurde als aktueller Entwurf übernommen.']
]);
const date = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich' });
type Revision = { revision: number; draft: Pick<EmailDraft, 'subject' | 'body'>; saved_at: string };

export default async function EmailTemplatePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ meldung?: string; vor?: string; kompass?: string | string[] }>;
}) {
  const [{ id }, { meldung, vor, kompass }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  const [faq, compasses] = origin
    ? await Promise.all([getPublishedCmsSnapshot('faq'), publicCompassLinkOptions(supabase)])
    : [null, null];
  const compassLinks = origin && compasses ? compasses.map(item => ({
    title: item.title, url: new URL(item.href, origin).href,
  })) : null;
  const faqLinks = origin ? publishedFaqQuestions(faq?.sections).map(item => ({
    title: item.title, search: faqSearchText(`${item.title} ${item.content}`), url: new URL(`/faq#frage-${encodeURIComponent(item.id)}`, origin).href,
  })) : [];
  const preferredCompassUrl = origin && compassSlugValid(kompass) ? new URL(compassHref(kompass), origin).href : undefined;
  const placeholders = loadEmailPlaceholders(supabase).catch(() => null);
  if (id === 'neu') {
    return <section className={styles.members}>
      <Link href="/admin/e-mail">Zu den E-Mail-Vorlagen</Link>
      <h1>Neue E-Mail-Vorlage</h1>
      <TemplateEditor id={null} revision={null} initial={blankDraft} initialSegment="eigene" placeholders={await placeholders} faqLinks={faqLinks} compassLinks={compassLinks} preferredCompassUrl={preferredCompassUrl} siteOrigin={origin ?? undefined} />
    </section>;
  }
  if (!isLessonId(id)) notFound();
  const history = supabase.from('runa_email_template_versions').select('revision,draft,saved_at')
    .eq('template_id', id).order('revision', { ascending: false }).limit(21);
  const before = Number(vor);
  if (Number.isSafeInteger(before) && before > 0 && before <= 2147483647) history.lt('revision', before);
  const [row, versions] = await Promise.all([
    supabase.from('runa_email_templates').select('id,segment,event_key,purpose,draft,released,revision,trashed_at').eq('id', id).maybeSingle(),
    history
  ]);
  if (row.error) throw row.error;
  if (!row.data) notFound();
  const template = row.data as EmailTemplate;
  const versionRows = (versions.data ?? []) as Revision[];
  const showNext = versionRows.length > 20;
  const current = { id, revision: template.revision };
  const notice = meldung ? notices.get(meldung) : undefined;

  return (
    <section className={styles.members}>
      <Link href={template.trashed_at ? '/admin/e-mail?ansicht=papierkorb' : '/admin/e-mail'}>Zu den E-Mail-Vorlagen</Link>
      <h1>{template.draft.title}</h1>
      <p>{segments[template.segment]} · {template.purpose === 'marketing' ? 'Marketing' : 'Transaktional'}</p>
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {template.trashed_at ? (
        <TemplateAction {...current} operation="recover" label="Aus Papierkorb wiederherstellen" />
      ) : (
        <>
          {template.event_key === 'kurs_google_bewertung' && (
            <p className={styles.notice}>Bitte um eine freiwillige, ehrliche Google-Bewertung. Die Vorlage für das Dankeschön wird separat für die bestätigte Teilnahme eingerichtet.</p>
          )}
          {template.event_key === 'kurs_teilnahmedank' && (
            <p className={styles.notice}>Dieses Dankeschön lässt sich für alle bestätigten Teilnehmenden vorbereiten. Der Google-Bewertungsaufruf hat eine eigene Vorlage.</p>
          )}
          {(template.event_key === 'mitglied_email_bestaetigen' || template.event_key === 'mitglied_passwort') && (
            <p className={styles.notice}>Diese Vorlage ist ein Entwurf für die spätere Anbindung. Die aktiven Sicherheitseinstellungen des Login-Systems werden hier nicht verändert.</p>
          )}
          {(template.event_key === 'privacy_intake_customer' || template.event_key === 'privacy_intake_admin') && (
            <p className={styles.notice}>Setze <code>{intakeReferenceToken}</code> in den Betreff oder E-Mail-Text.
              In der Vorschau des Datenschutzvorgangs erscheint dort die tatsächliche Vorgangsnummer.</p>
          )}
          <TemplateEditor key={template.revision} {...current} initial={{ ...blankDraft, ...template.draft }}
            initialSegment={template.segment} placeholders={await placeholders} faqLinks={faqLinks} compassLinks={compassLinks} preferredCompassUrl={preferredCompassUrl} siteOrigin={origin ?? undefined} />
          <section className={styles.view}>
            <h2>Gespeicherte Vorlage verwalten</h2>
            <p>{template.released ? 'Eine Fassung ist freigegeben.' : 'Bisher ist nur ein Entwurf gespeichert.'} Die Freigabe bezieht sich auf den zuletzt gespeicherten Entwurf.</p>
            <div className={styles.materialActions}>
              <TemplateAction {...current} operation="release" label="Gespeicherte Fassung freigeben" />
              <TemplateAction {...current} operation="duplicate" label="Als Entwurf duplizieren" />
              {template.purpose === 'transactional' && <Link href={`/admin/e-mail/${id}/versandprobe`}>Versandprobe öffnen</Link>}
            </div>
            <details>
              <summary>In den Papierkorb</summary>
              <TemplateAction {...current} operation="trash" label="Vorlage in den Papierkorb verschieben" />
            </details>
          </section>
          <section id="versionen" className={styles.view}>
            <h2>Gespeicherte Fassungen</h2>
            {versions.error ? <p role="alert">Die Fassungen konnten gerade nicht geladen werden.</p> : (
              <ul>
                {versionRows.slice(0, 20).map(version => (
                  <li key={version.revision}>
                    <details>
                      <summary>Fassung {version.revision} · {date.format(new Date(version.saved_at))}</summary>
                      <p><strong>{version.draft.subject}</strong></p>
                      <p className={styles.materialText}>{version.draft.body}</p>
                      <TemplateAction {...current} operation="restore" historyRevision={version.revision} label="Als Entwurf wiederherstellen" />
                    </details>
                  </li>
                ))}
              </ul>
            )}
            {showNext && <Link href={`/admin/e-mail/${id}?vor=${versionRows[19].revision}#versionen`}>Ältere Fassungen ansehen</Link>}
          </section>
        </>
      )}
    </section>
  );
}

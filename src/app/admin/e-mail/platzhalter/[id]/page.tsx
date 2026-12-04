import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { emailPlaceholderColumns } from '../../../../../lib/email-placeholder-data';
import type { EmailPlaceholder, PlaceholderUsage } from '../../../../../lib/email-placeholders';
import { segments } from '../../../../../lib/email-template';
import styles from '../../../../mitglieder/members.module.css';
import PlaceholderForm from '../PlaceholderForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Platzhalter bearbeiten | RUNA NATURA', robots: { index: false, follow: false } };

export default async function PlaceholderPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ meldung?: string }>;
}) {
  const [{ id }, { meldung }, { supabase }] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (id === 'neu') {
    return (
      <section className={styles.members}>
        <Link href="/admin/e-mail/platzhalter">Zu den Platzhaltern</Link>
        <h1>Platzhalter anlegen</h1>
        <PlaceholderForm item={null} useCount={0} />
      </section>
    );
  }
  if (!isLessonId(id)) notFound();
  const [row, references] = await Promise.all([
    supabase.from('runa_email_placeholders').select(emailPlaceholderColumns).eq('id', id).maybeSingle(),
    supabase.rpc('runa_email_placeholder_usage', { p_id: id })
  ]);
  if (row.error) throw row.error;
  if (!row.data) notFound();
  const item = row.data as EmailPlaceholder;
  const uses = (references.data ?? []) as PlaceholderUsage[];
  return (
    <section className={styles.members}>
      <Link href={item.archived ? '/admin/e-mail/platzhalter?ansicht=archiv' : '/admin/e-mail/platzhalter'}>Zu den Platzhaltern</Link>
      <h1>{item.label}</h1>
      {meldung === 'gespeichert' && <p role="status">Der Platzhalter wurde gespeichert.</p>}
      <p>Kürzel <code>{`{{${item.key}}}`}</code></p>
      {item.aliases.length > 0 && <p>Weiterhin gültige Kürzel {item.aliases.map(key => <code key={key}>{` {{${key}}} `}</code>)}</p>}
      <section className={styles.view}>
        <h2>Verwendet in Vorlagen und Versandregeln</h2>
        {references.error ? <p role="alert">Die Verwendungen konnten gerade nicht geladen werden.</p> : uses.length === 0
          ? <p>Der Platzhalter wird bisher in keiner gespeicherten Vorlage verwendet.</p>
          : <ul>{uses.map(use => <li key={use.template_id}>
              <Link href={`/admin/e-mail/${use.template_id}`}>{use.title}</Link> · {segments[use.segment]}
              {use.in_draft && ' · Entwurf'}{use.in_release && ' · Freigegebene Fassung'}{use.in_history && ' · Gespeicherte Fassungen'}
              {use.rule_titles.length > 0 && <ul aria-label="Versandregeln">{use.rule_titles.map((rule, index) => <li key={`${index}-${rule}`}>{rule}</li>)}</ul>}
            </li>)}</ul>}
      </section>
      <PlaceholderForm key={item.revision} item={item} useCount={uses.length} />
    </section>
  );
}

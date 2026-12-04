import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { memberEmailTiming, memberEmailValues, type EmailPreviewAccount, type EmailPreviewMembership, type MemberEmailRule } from '../../../../../lib/email-member-preview';
import { loadEmailRuleContent } from '../../../../../lib/email-placeholder-data';
import { emailPreviewDateTime, previewRuleMessage } from '../../../../../lib/email-rule-preview';
import { membershipEmailEvents } from '../../../../../lib/email-schedule';
import styles from '../../../../mitglieder/members.module.css';
import EmailRulePreviewList from '../../../e-mail/EmailRulePreviewList';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorschau zum Mitgliederkonto | RUNA NATURA', robots: { index: false, follow: false } };

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

async function readPreview({ supabase }: Admin, id: string, packageId?: string) {
  const [accountResult, assignmentResult, packageResult] = await Promise.all([
    supabase.rpc('runa_email_preview_member', { p_user: id, p_email: null }),
    packageId ? supabase.from('runa_membership_assignments').select('starts_at,expires_at,revoked_at')
      .eq('user_id', id).eq('package_id', packageId).maybeSingle() : null,
    packageId ? supabase.from('runa_membership_packages').select('name').eq('id', packageId).maybeSingle() : null
  ]);
  const error = accountResult.error ?? assignmentResult?.error ?? packageResult?.error;
  if (error) throw error;
  const account = accountResult.data?.[0] as EmailPreviewAccount | undefined;
  const membership: EmailPreviewMembership | null = assignmentResult?.data && packageResult?.data
    ? { ...assignmentResult.data, name: packageResult.data.name } : null;
  if (!account || (packageId && !membership)) return null;

  const events = membership ? [...membershipEmailEvents] : ['member_confirmed'];
  const rulesResult = await supabase.from('runa_email_schedule_rules')
    .select('id,title,template_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
    .in('trigger_event', events).is('offer_id', null).order('title').order('id').limit(100);
  if (rulesResult.error) throw rulesResult.error;
  const rules = (rulesResult.data ?? []) as MemberEmailRule[];
  if (rules.length === 0) return { account, membership, messages: [], truncated: false };

  const { templates, placeholders } = await loadEmailRuleContent(supabase, rules.map(rule => rule.template_id));
  const values = memberEmailValues(account, membership);
  const now = Date.now();
  const messages = rules.map(rule => ({
    rule, ...memberEmailTiming(rule, account, membership, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return { account, membership, messages, truncated: (rulesResult.count ?? rules.length) > rules.length };
}

export default async function MemberEmailPreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paket?: string | string[] }>;
}) {
  const [{ id }, { paket }, admin] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id) || (paket !== undefined && !isLessonId(paket))) notFound();
  const preview = await readPreview(admin, id, paket).catch(() => false as const);
  if (preview === null) notFound();
  if (!preview) {
    return <section className={styles.members}>
      <Link href="/admin/mitgliedschaften">Zu den Mitgliedschaften</Link>
      <h1>E-Mail-Vorschau zum Mitgliederkonto</h1>
      <p role="alert">Kontodaten oder Versandregeln konnten gerade nicht geladen werden.</p>
    </section>;
  }
  const { account, membership, messages, truncated } = preview;
  const back = paket ? `/admin/mitgliedschaften#paket-${paket}` : '/admin/mitgliedschaften#konto-vorschau';
  const name = [account.first_name, account.last_name].filter(Boolean).join(' ');
  const format = (time: string) => emailPreviewDateTime.format(new Date(time));

  return (
    <section className={styles.members}>
      <Link href={back}>Zurück zu den Mitgliedschaften</Link>
      <h1>{membership ? 'E-Mail-Vorschau zur Mitgliedschaft' : 'E-Mail-Vorschau zur Kontobestätigung'}</h1>
      {membership && <h2>{membership.name}</h2>}
      <p>Empfängeradresse · {name && `${name} · `}{account.email}</p>
      <p>{account.confirmed_at ? `E-Mail bestätigt am ${format(account.confirmed_at)}` : 'E-Mail-Adresse noch nicht bestätigt'}</p>
      {!account.has_access && <p>Der Zugang zum Mitgliederbereich ist noch nicht aktiviert.</p>}
      {membership && (
        <ul>
          <li>Beginn · {format(membership.starts_at)}</li>
          <li>Ablauf · {membership.expires_at ? format(membership.expires_at) : 'Ohne Ablaufdatum'}</li>
          {membership.revoked_at && <li>Paketzugang entzogen am {format(membership.revoked_at)}</li>}
        </ul>
      )}
      <p className={styles.notice}>Die Vorschau verwendet die gespeicherten Kontodaten. Der automatische Versand ist deaktiviert.</p>
      <Link href="/admin/e-mail/regeln">Versandregeln verwalten</Link>
      {truncated && <p role="alert">Es werden nur die ersten 100 passenden Regeln angezeigt.</p>}
      <EmailRulePreviewList messages={messages} empty={membership
        ? 'Für Beginn, Ablauf oder Entzug sind noch keine Versandregeln erfasst.'
        : 'Für bestätigte Konten sind noch keine Versandregeln erfasst.'} />
    </section>
  );
}

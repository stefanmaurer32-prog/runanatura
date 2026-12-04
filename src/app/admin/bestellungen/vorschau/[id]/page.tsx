import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { orderEmailTiming, orderEmailValues, type OrderEmailRule } from '../../../../../lib/email-order-preview';
import { loadEmailRuleContent } from '../../../../../lib/email-placeholder-data';
import { emailPreviewDateTime, previewRuleMessage } from '../../../../../lib/email-rule-preview';
import { orderEmailEvents } from '../../../../../lib/email-schedule';
import { orderKindLabel, orderPrice, orderStateLabel, readOrdersPage, type DigitalOrder } from '../../../../../lib/runa-digital-orders';
import styles from '../../../../mitglieder/members.module.css';
import EmailRulePreviewList from '../../../e-mail/EmailRulePreviewList';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorschau zur Bestellanfrage | RUNA NATURA', robots: { index: false, follow: false } };

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;
type OrderRecord = Pick<DigitalOrder, 'id' | 'item_title' | 'item_kind' | 'price_rappen' | 'billing_period' | 'customer_email' | 'state' | 'requested_at'>
  & { resolved_at: string | null; user_id: string | null };

async function readOrderPreview({ supabase }: Admin, id: string) {
  const result = await supabase.from('runa_digital_orders')
    .select('id,user_id,item_title,item_kind,price_rappen,billing_period,customer_email,state,requested_at,resolved_at')
    .eq('id', id).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) return null;
  const order = result.data as OrderRecord;
  const rulesResult = await supabase.from('runa_email_schedule_rules')
    .select('id,title,template_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
    .in('trigger_event', [...orderEmailEvents]).is('offer_id', null).order('title').order('id').limit(100);
  if (rulesResult.error) throw rulesResult.error;
  const rules = (rulesResult.data ?? []) as OrderEmailRule[];
  if (rules.length === 0) return { order, messages: [], truncated: false, profileUnavailable: false };

  const [{ templates, placeholders }, customer] = await Promise.all([
    loadEmailRuleContent(supabase, rules.map(rule => rule.template_id)),
    order.user_id ? supabase.from('profiles').select('first_name,last_name').eq('id', order.user_id).maybeSingle() : null
  ]);
  const values = orderEmailValues(order, customer?.data ?? null);
  const now = Date.now();
  const messages = rules.map(rule => ({
    rule, ...orderEmailTiming(rule, order, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return { order, messages, truncated: (rulesResult.count ?? rules.length) > rules.length, profileUnavailable: Boolean(customer?.error) };
}

export default async function OrderEmailPreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ansicht?: string | string[]; seite?: string | string[] }>;
}) {
  const [{ id }, { ansicht, seite }, admin] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const preview = await readOrderPreview(admin, id).catch(() => false as const);
  if (preview === null) notFound();
  if (!preview) {
    return <section className={styles.members}>
      <Link href="/admin/bestellungen">Zu den Bestellanfragen</Link>
      <h1>E-Mail-Vorschau zur Bestellanfrage</h1>
      <p role="alert">Bestellanfrage oder Versandregeln konnten gerade nicht geladen werden.</p>
    </section>;
  }
  const { order, messages, truncated, profileUnavailable } = preview;
  const view = ansicht === 'offen' && order.state === 'requested' ? 'offen' : 'alle';
  const page = view === 'alle' && ansicht !== 'alle' ? 1 : readOrdersPage(seite);
  const back = `/admin/bestellungen?ansicht=${view}&seite=${page}#bestellung-${id}`;

  return (
    <section className={styles.members}>
      <Link href={back}>Zurück zu den Bestellanfragen</Link>
      <h1>E-Mail-Vorschau zur Bestellanfrage</h1>
      <h2>{order.item_title}</h2>
      <p>{orderKindLabel(order.item_kind)} · {orderPrice(order)} · {orderStateLabel[order.state]}</p>
      <p>Bestellreferenz · {order.id}</p>
      <p>{order.customer_email ? `Empfängeradresse · ${order.customer_email}` : 'Für diese Bestellanfrage ist keine Empfängeradresse hinterlegt.'}</p>
      <p>Erfasst am {emailPreviewDateTime.format(new Date(order.requested_at))}</p>
      {order.resolved_at && <p>{order.state === 'completed' ? 'Zahlung bestätigt am' : 'Geschlossen am'} {emailPreviewDateTime.format(new Date(order.resolved_at))}</p>}
      <p className={styles.notice}>Die Vorschau verwendet die gespeicherte Bestellanfrage und ihren aktuellen Status. Der automatische Versand ist deaktiviert.</p>
      <Link href="/admin/e-mail/regeln">Versandregeln verwalten</Link>
      {truncated && <p role="alert">Es werden nur die ersten 100 passenden Regeln angezeigt.</p>}
      {profileUnavailable && <p role="alert">Die Namen aus dem Kundenprofil konnten gerade nicht geladen werden.</p>}
      <EmailRulePreviewList messages={messages} empty="Für Bestelleingang, Zahlungsbestätigung oder Stornierung sind noch keine Versandregeln erfasst." />
    </section>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../../lib/admin-section-user';
import { isLessonId } from '../../../../../lib/course-curriculum';
import { readOrderEmailPreview } from '../../../../../lib/email-preview-data';
import { emailPreviewDateTime } from '../../../../../lib/email-rule-preview';
import { orderKindLabel, orderPrice, orderStateLabel, readOrdersPage } from '../../../../../lib/runa-digital-orders';
import styles from '../../../../mitglieder/members.module.css';
import EmailRulePreviewList from '../../../e-mail/EmailRulePreviewList';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'E-Mail-Vorschau zur Bestellanfrage | RUNA NATURA', robots: { index: false, follow: false } };

export default async function OrderEmailPreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ansicht?: string | string[]; seite?: string | string[] }>;
}) {
  const [{ id }, { ansicht, seite }, admin] = await Promise.all([params, searchParams, requireAdminSectionUser()]);
  if (!isLessonId(id)) notFound();
  const preview = await readOrderEmailPreview(admin, id).catch(() => false as const);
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
      <EmailRulePreviewList testContext={{ kind: 'order', contextId: id, packageId: null }} messages={messages} empty="Für Bestelleingang, Zahlungsbestätigung oder Stornierung sind noch keine Versandregeln erfasst." />
    </section>
  );
}

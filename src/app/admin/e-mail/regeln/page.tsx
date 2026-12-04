import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { offsetLabel, ruleEvents } from '../../../../lib/email-schedule';
import styles from '../../../mitglieder/members.module.css';
import RuleForm, { RemoveRule, type RuleDraft, type RuleOption } from './RuleForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Versandregeln | RUNA NATURA', robots: { index: false, follow: false } };

export default async function EmailRulesPage({ searchParams }: {
  searchParams: Promise<{ bearbeiten?: string; meldung?: string }>;
}) {
  const [{ bearbeiten, meldung }, { supabase }] = await Promise.all([searchParams, requireAdminSectionUser()]);
  const [rules, templates, offers] = await Promise.all([
    supabase.from('runa_email_schedule_rules').select('id,title,revision,template_id,offer_id,trigger_event,offset_amount,offset_unit').order('title'),
    supabase.from('runa_email_templates').select('id,title:draft->>title').is('trashed_at', null),
    supabase.from('offers').select('id,title').order('title')
  ]);
  const list = (rules.data ?? []) as RuleDraft[];
  const options = ((templates.data ?? []) as unknown as RuleOption[]).sort((a, b) => a.title.localeCompare(b.title, 'de-CH'));
  const visibleOffers = offers.data ?? [];
  const editing = list.find(rule => rule.id === bearbeiten);
  const notice = meldung === 'gespeichert' ? 'Der Regelentwurf wurde gespeichert.' : meldung === 'entfernt' ? 'Der Regelentwurf wurde entfernt.' : null;

  return (
    <section className={styles.members}>
      <Link href="/admin/e-mail">Zu den E-Mail-Vorlagen</Link>
      <h1>Versandregeln</h1>
      <p className={styles.notice}>Diese Regeln dienen der Vorbereitung. Der automatische Versand ist deaktiviert.</p>
      <nav className={styles.materialActions} aria-label="Nachrichtenvorschau">
        <Link href="/admin/buchungen">E-Mail-Vorschau bei einer Buchung öffnen</Link>
        <Link href="/admin/bestellungen">E-Mail-Vorschau bei einer Bestellung öffnen</Link>
        <Link href="/admin/mitgliedschaften#konto-vorschau">E-Mail-Vorschau für Konten und Mitgliedschaften öffnen</Link>
      </nav>
      {notice && <p role="status">{notice}</p>}
      {rules.error || templates.error || offers.error ? <p role="alert">Die Versandregeln konnten gerade nicht geladen werden.</p> : (
        <>
          <h2>{editing ? 'Regelentwurf bearbeiten' : 'Regelentwurf erstellen'}</h2>
          {editing && <Link href="/admin/e-mail/regeln">Neue Regel erstellen</Link>}
          <RuleForm key={editing?.id ?? 'new'} existing={editing ?? null} templates={options} offers={visibleOffers} />
          <section className={styles.view}>
            <h2>Gespeicherte Regeln</h2>
            {list.length === 0 ? <p>Es sind noch keine Regelentwürfe gespeichert.</p> : <ul className={styles.materialCards}>
              {list.map(rule => (
                <li className={styles.card} key={rule.id}>
                  <h3>{rule.title}</h3>
                  <p>{ruleEvents[rule.trigger_event].label} · {offsetLabel(rule.offset_amount, rule.offset_unit)}</p>
                  <p>{ruleEvents[rule.trigger_event].conditionLabel} · {visibleOffers.find(offer => offer.id === rule.offer_id)?.title ?? 'Alle passenden Angebote'}</p>
                  <p>{options.find(template => template.id === rule.template_id)?.title ?? 'Vorlage im Papierkorb'}</p>
                  <Link href={`/admin/e-mail/regeln?bearbeiten=${rule.id}`}>Regel bearbeiten</Link>
                  <details className={styles.materialActions}><summary>Regel entfernen</summary><RemoveRule rule={rule} /></details>
                </li>
              ))}
            </ul>}
          </section>
        </>
      )}
    </section>
  );
}

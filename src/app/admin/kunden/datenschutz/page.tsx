import { randomUUID } from 'node:crypto';
import type { ReportSourceSelection } from './ReportDraftSource';
import { loadEmailPlaceholders } from '../../../../lib/email-placeholder-data';
import { emailPlaceholderRenderer } from '../../../../lib/email-placeholders';
import { privacyDeadlinePlan } from '../../../../lib/privacy-deadline-plan';
import type { Metadata } from 'next';
import { revokeReportDownload } from './download-actions';
import ReportDownloadAccess from './ReportDownloadAccess';
import AccountFactorSetup from '../../../../components/AccountFactorSetup';
import PrivacyCaseNoteForm from './PrivacyCaseNoteForm';
import ReportDraftForm from './ReportDraftForm';
import DeadlineNoticePreview from './DeadlineNoticePreview';
import IntakeNoticePreview from './IntakeNoticePreview';
import PrivacyIntakeDates from './PrivacyIntakeDates';
import Link from 'next/link';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import styles from '../../admin-sections.module.css';
import layout from './privacy.module.css';
import { approvePrivacyReport, confirmPrivacyFactor, createPrivacyCase, findPrivacyCase, recordPrivacyReportDelivery, recordPrivacyReportDeliveryFeedback, saveClosureReview, savePrivacyIdentityReview, updatePrivacyCase, updatePrivacyPostalAddress } from './actions';
import { caseViews, channels, privacyReturnContext, identityMethods, kinds, path, privacyIntakeChannel, statuses, validId } from './fields';

export const metadata: Metadata = { title: 'Datenschutz & Auskunftsbegehren', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

const messages: Record<string, string> = {
  'vorgang-nummer': 'Gib eine gültige Vorgangsnummer ein.',
  'vorgang-nicht-gefunden': 'Zu dieser Vorgangsnummer wurde kein Fall gefunden.',
  'vorgang-suchfehler': 'Die Vorgangssuche konnte nicht ausgeführt werden. Versuche es erneut.',
  'anschrift-fehler': 'Die Anschrift konnte nicht gespeichert werden. Prüfe die aktuelle Fassung des Vorgangs.',
  'anschrift-gespeichert': 'Die Anschrift wurde gespeichert.',
  code: 'Der Anmeldecode konnte nicht bestätigt werden.',
  mfa: 'Bestätige zuerst den zweiten Anmeldefaktor.',
  eingaben: 'Prüfe die Pflichtfelder. Die Frist darf frühestens am Eingangstag beginnen.',
  speicherfehler: 'Der Fall konnte nicht gespeichert werden. Lade die aktuelle Fassung und prüfe die Eingaben.',
  'loeschpruefung-gespeichert': 'Die Löschprüfung wurde dokumentiert.',
  'loeschpruefung-fehler': 'Die Löschprüfung konnte nicht gespeichert werden. Prüfe die Begründung, den Fallstatus und die Identitätsprüfung.',
  'download-fehler': 'Der Downloadzugang konnte nicht widerrufen werden.',
  'download-widerrufen': 'Der offene Downloadzugang wurde widerrufen.',
  'download-kein-offener-zugang': 'Es war kein offener Downloadzugang vorhanden.',
  'bericht-freigegeben': 'Die Berichtsfassung wurde freigegeben.',
  'bericht-freigabe-fehler': 'Freigabe nicht gespeichert. Prüfe den Berichtstext, die aktuelle Identitätsprüfung und die Bestätigung.',
  'bericht-entwurf': 'Der Berichtsentwurf wurde gespeichert.',
  'zustellung-erfasst': 'Die Rückmeldung zur Zustellung wurde gespeichert.',
  'zustellung-fehler': 'Die Rückmeldung zur Zustellung konnte nicht gespeichert werden.',
  'berichtsversand-erfasst': 'Der manuelle Versand der freigegebenen Fassung wurde dokumentiert.',
  'berichtsversand-fehler': 'Der Versand konnte nicht dokumentiert werden. Prüfe das Datum und die aktuelle Berichtsfreigabe.',
  'interne-notiz-erfasst': 'Die interne Notiz wurde gespeichert.',
  'fristmitteilung-erfasst': 'Versandbestätigung und neue Frist wurden gespeichert.',
  'fristmitteilung-fehler': 'Die Fristmitteilung konnte nicht dokumentiert werden. Prüfe die aktuelle Fallfrist und die Versandbestätigung.',
  identitaet: 'Die Identitätsprüfung wurde gespeichert.',
  erfasst: 'Der Fall wurde erfasst.',
  gespeichert: 'Der Bearbeitungsstand wurde gespeichert.',
};
const deadlineLabels = {
  before_receipt: 'Vor Eingang des Begehrens',
  past: 'Termin verstrichen',
  today: 'Heute',
  upcoming: 'Bevorstehend',
} as const;
const deliveryFeedbackLabels: Record<string, string> = {
  delivered: 'Zustellung bestätigt',
  failed: 'Zustellung fehlgeschlagen',
};
const downloadStatusLabels: Record<string, string> = {
  open: 'Offen', used: 'Verwendet', revoked: 'Widerrufen',
  expired: 'Abgelaufen', locked: 'Gesperrt', invalid: 'Freigabe nicht mehr aktuell',
};
const dateTime = new Intl.DateTimeFormat('de-CH', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Zurich' });
const dateLabel = (value: string) => value.split('-').reverse().join('.');

function options(values: Record<string, string>) {
  return Object.entries(values).map(([value, label]) => <option key={value} value={value}>{label}</option>);
}

export default async function PrivacyAdminPage({ searchParams }: {
  searchParams: Promise<{ fall?: string; meldung?: string; seite?: string; ansicht?: string; notizen?: string }>;
}) {
  const { supabase } = await requireAdminSectionUser();
  const query = await searchParams;
  const message = query.meldung && Object.hasOwn(messages, query.meldung) ? messages[query.meldung] : null;
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

  if (assurance?.currentLevel !== 'aal2') {
    return <section className={styles.page}>
      <Link href="/admin">Zur Kundenverwaltung</Link>
      <h1>Datenschutz & Auskunftsbegehren</h1>
      {message && <p role="status">{message}</p>}
      {assurance?.nextLevel === 'aal2' ? <form action={confirmPrivacyFactor} className={styles.card}>
        {Array.from(privacyReturnContext(query), ([name, value]) =>
          <input key={name} type="hidden" name={name} value={value} />
        )}
        <div className={layout.fields}>
          <label>Code aus der Authenticator-App
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required />
          </label>
        </div>
        <button className="btn">Code bestätigen</button>
      </form> : assurance?.currentLevel === 'aal1' ? <AccountFactorSetup />
        : <p>Der Anmeldestatus konnte nicht geprüft werden. Melde dich erneut im Adminbereich an.</p>}
    </section>;
  }

  const current = typeof query.fall === 'string' && validId(query.fall) ? query.fall : null;
  const page = /^[1-9][0-9]{0,3}$/.test(query.seite ?? '') ? Number(query.seite) : 1;
  const offset = (page - 1) * 25;
  const notesPage = /^[1-9][0-9]{0,3}$/.test(query.notizen ?? '') ? Number(query.notizen) : 1;
  const notesOffset = (notesPage - 1) * 50;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date());
  const view = caseViews.find(item => item.key === query.ansicht)?.key ?? 'offen';
  const hrefFor = (key: typeof view, pageNumber = 1, caseId?: string) => {
    const params = new URLSearchParams();
    if (key !== 'offen') params.set('ansicht', key);
    if (pageNumber > 1) params.set('seite', String(pageNumber));
    if (caseId) params.set('fall', caseId);
    return params.size ? `${path}?${params}` : path;
  };

  let list = supabase.from('runa_privacy_cases').select('id,reference,request_kind,received_on,due_on,status');
  list = view === 'archiv' ? list.eq('status', 'closed') : list.neq('status', 'closed');
  if (view === 'heute') list = list.eq('due_on', today);
  if (view === 'ueberfaellig') list = list.lt('due_on', today);

  const [cases, detail, events, recentIntake] = await Promise.all([
    list.order('due_on', { ascending: view !== 'archiv' }).order('reference').range(offset, offset + 25),
    current && supabase.from('runa_privacy_cases')
      .select('id,reference,request_kind,first_name,last_name,contact_email,contact_address,contact_address_revision,intake_channel,received_on,due_on,status,identity_method,requester_user_id,request_message')
      .eq('id', current).maybeSingle(),
    current && supabase.from('runa_privacy_case_events').select('id,event_type,status,due_on,recorded_at,identity_method,notice_sent_on')
      .eq('case_id', current).order('id', { ascending: false }).limit(100),
    !current ? supabase.from('runa_privacy_intake_notifications')
      .select('case_id,queued_at,runa_privacy_cases!inner(reference,request_kind,status)')
      .eq('event_key', 'privacy_intake_customer').neq('runa_privacy_cases.status', 'closed')
      .order('queued_at', { ascending: false }).order('case_id').limit(10)
      .overrideTypes<Array<{
        case_id: string;
        queued_at: string;
        runa_privacy_cases: { reference: number | string; request_kind: string };
      }>, { merge: false }>() : null,
  ]);
  const selected = detail ? detail.data : null;
  const isClosure = selected && selected.request_kind === 'account_closure';
  const isAccess = selected?.request_kind === 'access';
  const canCheckAccessInventory = isAccess && selected.identity_method && selected.status !== 'closed'
    && (selected.requester_user_id || selected.identity_method === 'known_email');
  const [closureReviews, inventory, notices, report, approvals, downloadAccess, deadlineReminders, delayTemplate, caseNotes, deliveries] = await Promise.all([
    isClosure ? supabase.from('runa_privacy_closure_reviews').select('id,decision,rationale,recorded_at,inventory_snapshot,identity_review_event_id')
      .eq('case_id', selected.id).order('id', { ascending: false }).limit(100) : null,
    isClosure && selected.identity_method && selected.requester_user_id && selected.status !== 'closed'
      ? supabase.rpc('runa_account_closure_inventory', { p_case: selected.id })
      : canCheckAccessInventory ? supabase.rpc('runa_privacy_access_inventory', { p_case: selected.id }) : null,
    selected ? supabase.from('runa_privacy_intake_notifications').select('event_key,queued_at')
      .eq('case_id', selected.id).order('event_key') : null,
    selected?.identity_method ? supabase.from('runa_privacy_report_drafts').select('body,revision,updated_at')
      .eq('case_id', selected.id).maybeSingle() : null,
    selected?.identity_method ? supabase.from('runa_privacy_report_approvals')
      .select('id,report_revision,identity_review_event_id,recipient_email,approved_at')
      .eq('case_id', selected.id).order('id', { ascending: false }).limit(1) : null,
    selected ? supabase.rpc('runa_list_privacy_report_access', { p_case: selected.id }) : null,
    selected && selected.status !== 'closed'
      ? supabase.from('runa_current_privacy_deadline_reminders').select('days_relative,queued_at')
        .eq('case_id', selected.id) : null,
    selected && selected.status !== 'closed'
      ? supabase.from('runa_email_templates').select('id,draft,released')
        .eq('event_key', 'privacy_delay_customer').eq('segment', 'eigene').is('trashed_at', null).maybeSingle() : null,
    selected ? supabase.from('runa_privacy_case_notes').select('id,body,recorded_at', { count: 'exact' })
      .eq('case_id', selected.id).order('id', { ascending: false }).range(notesOffset, notesOffset + 49) : null,
    selected?.identity_method ? supabase.from('runa_privacy_report_deliveries')
      .select('id,delivery_method,sent_on,recorded_at,runa_privacy_report_approvals!inner(case_id,report_revision),runa_privacy_report_delivery_feedback(id,status,recorded_at)')
      .eq('runa_privacy_report_approvals.case_id', selected.id).order('recorded_at', { ascending: false }).limit(100) : null,
  ]);
  const delaySnapshot = delayTemplate?.data?.released ?? delayTemplate?.data?.draft;
  const delayPlaceholders = delaySnapshot ? await loadEmailPlaceholders(supabase).catch(() => null) : null;
  const renderDelay = delayPlaceholders && emailPlaceholderRenderer(delayPlaceholders, 'eigene', 'delivery');
  const delaySubject = renderDelay && typeof delaySnapshot?.subject === 'string' && renderDelay(delaySnapshot.subject);
  const delayBody = renderDelay && typeof delaySnapshot?.body === 'string' && renderDelay(delaySnapshot.body);
  const delayTextReady = delaySubject && delayBody && delaySubject.text.trim() && delayBody.text.trim()
    && ![...delaySubject.missing, ...delaySubject.invalid, ...delayBody.missing, ...delayBody.invalid].length;
  const lastReview = closureReviews?.data?.[0];
  const lastIdentityEvent = events ? events.data?.find(event => event.event_type === 'identity_reviewed') : undefined;
  const lastReportApproval = approvals?.data?.[0];
  const reportApprovalCurrent = Boolean(lastReportApproval && lastIdentityEvent &&
    lastReportApproval.report_revision === report?.data?.revision &&
    lastReportApproval.identity_review_event_id === lastIdentityEvent.id &&
    lastReportApproval.recipient_email === selected?.contact_email);
  const approvedCounts = lastReview?.inventory_snapshot;
  const currentCounts = inventory?.data;
  const additionalReportSources: ReportSourceSelection[] = !canCheckAccessInventory ? []
    : selected.requester_user_id ? [
      { source: 'profile' },
      { source: 'bookings', count: currentCounts?.bookings },
      { source: 'orders', count: currentCounts?.orders },
      { source: 'memberships', count: currentCounts?.memberships },
      { source: 'lessons', count: currentCounts?.lesson_progress },
      { source: 'ratings' },
      { source: 'lessonNotes', count: currentCounts?.lesson_notes },
      { source: 'audio', count: currentCounts?.audio_listening },
      { source: 'meditationCompletions' },
      { source: 'playlists', count: currentCounts?.audio_playlists },
      { source: 'compass', count: currentCounts?.compass_results },
      { source: 'journal', count: currentCounts?.journal_entries },
      { source: 'development', count: currentCounts
        ? currentCounts.development_goals + currentCounts.development_tasks + currentCounts.development_check_ins : undefined },
      { source: 'forum', count: currentCounts ? currentCounts.forum_posts + currentCounts.forum_replies : undefined },
      { source: 'achievements' },
      { source: 'workbook' },
      { source: 'registration' },
    ] : [
      { source: 'bookings', count: currentCounts?.possible_email_bookings, verifyMatch: true },
      { source: 'orders', count: currentCounts?.possible_email_orders, verifyMatch: true },
    ];
  const notePageHref = (number: number) => {
    const params = new URLSearchParams(hrefFor(view, page, selected?.id).split('?')[1]);
    if (number > 1) params.set('notizen', String(number));
    return `${path}?${params}#interne-fallnotizen`;
  };
  const reportSources: ReportSourceSelection[] = isAccess && selected.identity_method && selected.status !== 'closed'
    ? [{ source: 'request', count: 1 }, ...additionalReportSources] : [];
  const countsMatch = approvedCounts && currentCounts &&
    Object.keys(approvedCounts).length === Object.keys(currentCounts).length &&
    Object.entries(approvedCounts).every(([key, value]) => currentCounts[key] === value);
  const reviewStillMatches = Boolean(countsMatch && lastIdentityEvent &&
    lastReview?.identity_review_event_id === lastIdentityEvent.id);



  return <section className={styles.page}>
    <Link href="/admin">Zur Kundenverwaltung</Link>
    <h1>Datenschutz & Auskunftsbegehren</h1>
    {message && <p role="status">{message}</p>}
    <form action={findPrivacyCase} className={styles.card} aria-label="Datenschutzvorgang suchen">
      <div className={layout.fields}>
        <label>Vorgangsnummer
          <input name="reference" type="text" inputMode="numeric" autoComplete="off" maxLength={32} required />
        </label>
      </div>
      <button className="btn">Vorgang öffnen</button>
    </form>
    {recentIntake && <section className={styles.card} aria-labelledby="recent-privacy-intake">
      <h2 id="recent-privacy-intake">Letzte digitale Eingänge</h2>
      {recentIntake.error ? <p role="alert">Die letzten Eingänge konnten nicht geladen werden.</p>
        : recentIntake.data?.length ? <ul>
          {recentIntake.data.map(item => {
            const privacyCase = item.runa_privacy_cases;
            return <li key={item.case_id}>
              <Link href={`${hrefFor(view, page, item.case_id)}#eingangsnachrichten`}>Vorgang {privacyCase.reference}</Link>
              {' · '}{kinds[privacyCase.request_kind]}{' · '}
              <time dateTime={item.queued_at}>{dateTime.format(new Date(item.queued_at))}</time>
            </li>;
          })}
        </ul> : <p>Es gibt keine offenen digitalen Eingänge mit vorbereiteten Nachrichten.</p>}
    </section>}
    {cases.error ? <p role="alert">Die Datenschutzfälle konnten nicht geladen werden.</p> : <>
      <form key={query.meldung === 'erfasst' ? current : undefined} action={createPrivacyCase} className={styles.card}>
        <h2>Fall erfassen</h2>
        <div className={layout.fields}>
          <label>Art des Begehrens<select name="request_kind">{options(kinds)}</select></label>
          <label>Eingangskanal<select name="intake_channel">{options(channels)}</select></label>
          <label>Vorname<input name="first_name" required maxLength={120} /></label>
          <label>Nachname<input name="last_name" required maxLength={120} /></label>
          <label>Anschrift (freiwillig, falls erforderlich)<textarea name="contact_address" autoComplete="street-address" rows={3} maxLength={500} /></label>
          <label>Kontakt-E-Mail<input type="email" name="contact_email" required maxLength={254} /></label>
          <PrivacyIntakeDates today={today} />
          <label>Bemerkungen zum Begehren (freiwillig)
            <textarea name="request_message" rows={4} maxLength={1500} />
          </label>
        </div>
        <button className="btn">Fall erfassen</button>
      </form>
      <h2>Fälle nach Frist</h2>
      <nav className={`${styles.weekLinks} ${layout.views}`} aria-label="Fallansichten">
        {caseViews.map(item => <Link key={item.key} href={hrefFor(item.key)}
          aria-current={item.key === view ? 'page' : undefined}>{item.label}</Link>)}
      </nav>
      {cases.data?.length ? <ul>
        {cases.data.slice(0, 25).map(item => <li key={item.id}>
          <Link href={hrefFor(view, page, item.id)}>Vorgang {item.reference}</Link>
          {' · '}{kinds[item.request_kind]}{' · '}{statuses[item.status]}{' · '}{dateLabel(item.due_on)}
          {item.status !== 'closed' && item.due_on <= today && <strong> · {item.due_on === today ? 'Heute fällig' : 'Überfällig'}</strong>}
        </li>)}
      </ul> : <p>Keine Fälle in dieser Ansicht.</p>}
      <nav className={styles.weekLinks} aria-label="Fallseiten">
        {page > 1 && <Link href={hrefFor(view, page - 1)}>Zurück</Link>}
        {(cases.data?.length ?? 0) > 25 && <Link href={hrefFor(view, page + 1)}>Weitere Fälle</Link>}
      </nav>
    </>}
    {current && (selected ? <section className={styles.card}>
      <h2>Vorgang {selected.reference}</h2>
      <p>{selected.first_name} {selected.last_name} · {selected.contact_email}</p>
      <p>{kinds[selected.request_kind]} · {privacyIntakeChannel(selected.intake_channel)} · {dateLabel(selected.received_on)}</p>
      {selected.status !== 'closed' && <details>
        <summary>Fristenplanung</summary>
        <p>Bearbeitungsfrist: <time dateTime={selected.due_on}>{dateLabel(selected.due_on)}</time></p>
        <p>Vorgemerkte Erinnerungen sind in der Liste markiert. Der E-Mail-Versand ist noch nicht eingerichtet.</p>
        {deadlineReminders?.error && <p role="status">Die Vormerkungen konnten nicht geladen werden.</p>}
        <ul>{privacyDeadlinePlan(selected.received_on, selected.due_on, today).map(item => <li key={item.on}>
          <time dateTime={item.on}>{dateLabel(item.on)}</time> · {item.label} · <strong>{deadlineLabels[item.status]}</strong>
          {deadlineReminders?.data?.some(reminder => reminder.days_relative === item.offset) && ' · Vorgemerkt'}
        </li>)}</ul>
      </details>}
      {selected.status !== 'closed' && (delayTemplate?.data && delayTextReady && delaySubject && delayBody
        ? <DeadlineNoticePreview key={`${selected.id}-${selected.due_on}`} reference={selected.reference}
          caseId={selected.id} dueOn={selected.due_on} receivedOn={selected.received_on} today={today} template={{ id: delayTemplate.data.id, subject: delaySubject.text,
            body: delayBody.text, released: Boolean(delayTemplate.data.released) }} />
        : <p role="status">Die Vorschau benötigt eine eindeutige <Link href="/admin/e-mail">E-Mail-Vorlage</Link> mit Betreff, Nachricht und gültigen Platzhaltern.</p>)}
      {selected.status !== 'closed' ? <form action={updatePrivacyPostalAddress}>
        <input type="hidden" name="id" value={selected.id} />
        <input type="hidden" name="contact_address_revision" value={selected.contact_address_revision} />
        <label>Anschrift (freiwillig)
          <textarea key={`${selected.id}-${selected.contact_address_revision}`} name="contact_address" autoComplete="street-address"
            rows={3} maxLength={500} defaultValue={selected.contact_address ?? ''} />
        </label>
        <button className="btn">Anschrift speichern</button>
      </form> : selected.contact_address && <div>
        <strong>Anschrift</strong>
        <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.contact_address}</p>
      </div>}
      {selected.request_message && <div>
        <h3>Bemerkungen zum Begehren</h3>
        <p style={{ whiteSpace: 'pre-wrap' }}>{selected.request_message}</p>
      </div>}
      <form action={updatePrivacyCase}>
        <input type="hidden" name="id" value={selected.id} />
        <input type="hidden" name="previous_status" value={selected.status} />
        <input type="hidden" name="previous_due_on" value={selected.due_on} />
        <div className={layout.fields}>
          <label>Bearbeitungsstatus<select name="status" defaultValue={selected.status}>{options(statuses)}</select></label>
          <label>Frist dieses Vorgangs<input type="date" name="due_on" required min={selected.received_on} defaultValue={selected.due_on} /></label>
        </div>
        <button className="btn">Bearbeitungsstand speichern</button>
      </form>
      <form action={savePrivacyIdentityReview}>
        <h3>Identitätsprüfung</h3>
        <input type="hidden" name="id" value={selected.id} />
        <input type="hidden" name="previous_identity_method" value={selected.identity_method ?? ''} />
        <p>Wähle eine Prüfmethode erst nach abgeschlossener Prüfung.</p>
        <div className={layout.fields}>
          <label>Prüfergebnis<select name="identity_method" defaultValue={selected.identity_method ?? ''}>
            <option value="">Ausstehend</option>
            {options(identityMethods)}
          </select></label>
        </div>
        <button className="btn">Prüfergebnis speichern</button>
      </form>
      {inventory && <section aria-label={isAccess ? 'Datenquellen für den Auskunftsbericht' : 'Zugeordnete Kontodaten'}>
        <h3>{isAccess ? 'Datenquellen für den Auskunftsbericht' : 'Zugeordnete Kontodaten'}</h3>
        {inventory.error || !inventory.data ? <p role="alert">Die Datenübersicht konnte nicht geladen werden.</p> : <>
          {isAccess && <p>Die Übersicht hilft bei der Quellensuche. Der Bericht braucht die geprüften Inhalte der gefundenen Datensätze.</p>}
          {selected.requester_user_id && <><p>Gezählt werden Datensätze, die direkt mit diesem Konto verknüpft sind.</p>
          <dl>
            <dt>Profil</dt><dd>{inventory.data.profiles}</dd>
            <dt>Mitgliedschaftszuordnungen</dt><dd>{inventory.data.memberships}</dd>
            <dt>Digitale Bestellungen</dt><dd>{inventory.data.orders}</dd>
            <dt>Buchungen</dt><dd>{inventory.data.bookings}</dd>
            <dt>Lektionsfortschritte</dt><dd>{inventory.data.lesson_progress}</dd>
            <dt>Private Lektionsnotizen</dt><dd>{inventory.data.lesson_notes}</dd>
            <dt>Hörfortschritte und Favoriten</dt><dd>{inventory.data.audio_listening}</dd>
            <dt>Audiothek-Wiedergabelisten</dt><dd>{inventory.data.audio_playlists}</dd>
            <dt>Forumbeiträge</dt><dd>{inventory.data.forum_posts}</dd>
            <dt>Forumantworten</dt><dd>{inventory.data.forum_replies}</dd>
            <dt>Kompass-Auswertungen</dt><dd>{inventory.data.compass_results}</dd>
            <dt>Entwicklungsziele</dt><dd>{inventory.data.development_goals}</dd>
            <dt>Entwicklungsaufgaben</dt><dd>{inventory.data.development_tasks}</dd>
            <dt>Fortschrittseinträge zu Zielen</dt><dd>{inventory.data.development_check_ins}</dd>
            <dt>Tagebucheinträge</dt><dd>{inventory.data.journal_entries}</dd>
            <dt>Dateien im Besitz des Kontos</dt><dd>{inventory.data.owned_files}</dd>
          </dl></>}
          {(isAccess || inventory.data.possible_email_bookings > 0 || inventory.data.possible_email_orders > 0) && <div>
            <h4>Mögliche Treffer über die bestätigte E-Mail-Adresse</h4>
            <p>Diese Datensätze haben keine Konto-ID. Die Zuordnung muss separat geprüft werden.</p>
            <dl>
              <dt>Buchungen ohne Kontoverknüpfung</dt><dd>{inventory.data.possible_email_bookings}</dd>
              <dt>Digitale Bestellungen ohne Kontoverknüpfung</dt><dd>{inventory.data.possible_email_orders}</dd>
            </dl>
          </div>}
          {isClosure && (inventory.data.bookings > 0 || inventory.data.orders > 0 ||
            inventory.data.forum_posts > 0 || inventory.data.forum_replies > 0) && <div>
            <h4>Bei der Löschvorbereitung separat prüfen</h4>
            <ul>
              {inventory.data.bookings > 0 && <li>Buchungen enthalten Stammdaten und können Zahlungsreferenzen enthalten.</li>}
              {inventory.data.orders > 0 && <li>Digitale Bestellungen enthalten eine Kunden-E-Mail und können Zahlungsreferenzen enthalten.</li>}
              {(inventory.data.forum_posts > 0 || inventory.data.forum_replies > 0) &&
                <li>Forumbeiträge und Antworten enthalten Anzeigenamen und Freitext.</li>}
            </ul>
            <p>Beim Entfernen des Kontos bleiben diese Datensätze mit ihren eigenen Feldern bestehen.</p>
          </div>}

        </>}
      </section>}
      {closureReviews && <section aria-label="Kontolöschung prüfen">
        <h3>Kontolöschung prüfen</h3>
        {closureReviews.error ? <p role="alert">Die Löschprüfungen konnten nicht geladen werden.</p> : <>
          {selected.status !== 'closed' && lastReview?.decision === 'ready' && <p role="status">
            {reviewStillMatches ? 'Die Datensatz-Anzahlen und die Identitätsprüfung stimmen mit der letzten Freigabe überein.'
              : 'Die letzte Freigabe ist neu zu prüfen. Datensatz-Anzahlen oder Identitätsprüfung stimmen nicht überein oder sind derzeit nicht prüfbar.'}
          </p>}
          {selected.status !== 'closed' && <form action={saveClosureReview}>
            <input type="hidden" name="id" value={selected.id} />
            <div className={layout.fields}>
              <label>Entscheid<select name="decision" defaultValue="hold">
                <option value="hold">Weitere Abklärung erforderlich</option>
                <option value="ready" disabled={!selected.identity_method || !selected.requester_user_id}>
                  Zur Löschvorbereitung freigeben
                </option>
              </select></label>
              <label>Begründung<textarea name="rationale" required maxLength={1000} rows={3} /></label>
            </div>
            <p>Eine Freigabe dokumentiert die Prüfung. Sie löscht das Konto noch nicht.</p>
            <button className="btn">Löschprüfung speichern</button>
          </form>}
          {Boolean(closureReviews.data?.length) && <ul>
            {closureReviews.data?.map(review => <li key={review.id}>
              <time dateTime={review.recorded_at}>{dateTime.format(new Date(review.recorded_at))}</time>
              {' · '}{review.decision === 'ready' ? 'Zur Löschvorbereitung freigegeben' : 'Weitere Abklärung erforderlich'}
              <p>{review.rationale}</p>
            </li>)}
          </ul>}
        </>}
      </section>}
      {notices && <section id="eingangsnachrichten" aria-label="Eingangsnachrichten">
        <h3>Eingangsnachrichten</h3>
        {notices.error ? <p role="alert">Die vorbereiteten Nachrichten konnten nicht geladen werden.</p>
          : notices.data?.length ? <>
            <ul>{notices.data.map(item => <li key={item.event_key}>
              {item.event_key === 'privacy_intake_customer' ? 'Eingangsbestätigung' : 'Interne Eingangsmeldung'}
              {' · Vorbereitet · '}<time dateTime={item.queued_at}>{dateTime.format(new Date(item.queued_at))}</time>
              <IntakeNoticePreview eventKey={item.event_key} reference={selected.reference} />
            </li>)}</ul>
            <Link href="/admin/e-mail">E-Mail-Vorlagen verwalten</Link>
          </> : <p>Für diesen Vorgang sind keine Eingangsnachrichten vorbereitet.</p>}
      </section>}
      <section aria-label="Berichtsentwurf">
        <h3>Berichtsentwurf</h3>
        {!selected.identity_method ? <p>Bestätige zuerst die Identitätsprüfung.</p>
          : report?.error ? <p role="alert">Der Berichtsentwurf konnte nicht geladen werden.</p>
          : selected.status === 'closed' ? (
            report?.data ? <p style={{ whiteSpace: 'pre-wrap' }}>{report.data.body}</p> : <p>Kein Entwurf vorhanden.</p>
          ) : <ReportDraftForm key={`${selected.id}-${report?.data?.revision ?? 0}-${lastIdentityEvent?.id ?? selected.identity_method}`}
            caseId={selected.id} reference={selected.reference} date={dateLabel(today)}
            requestType={kinds[selected.request_kind] ?? selected.request_kind} initial={report?.data?.body ?? ''}
            revision={report?.data?.revision ?? 0} sources={reportSources} />}
      </section>
      {selected.identity_method && !report?.error && report?.data && <section aria-label="Berichtsfreigabe">
        <h3>Berichtsfreigabe</h3>
        {approvals?.error ? <p role="alert">Freigaben konnten nicht geladen werden.</p> : <>
          {reportApprovalCurrent && lastReportApproval && <>
            <p role="status">Revision {lastReportApproval.report_revision} freigegeben am {dateTime.format(new Date(lastReportApproval.approved_at))}.</p>
            <Link href={`${path}/${encodeURIComponent(selected.id)}/druck`} prefetch={false}>Druckansicht öffnen</Link>
            <ReportDownloadAccess caseId={selected.id} />
            {selected.status !== 'closed' &&
              <IntakeNoticePreview eventKey="privacy_report_customer" reference={selected.reference}
                report={{ recipient: lastReportApproval.recipient_email, firstName: selected.first_name,
                  revision: lastReportApproval.report_revision }} />}
          </>}
          {lastReportApproval && !reportApprovalCurrent && <p role="status">Die vorherige Freigabe ist nicht mehr aktuell.</p>}
          {selected.status !== 'closed' && lastIdentityEvent && !reportApprovalCurrent && (
            <form action={approvePrivacyReport}>
              <input type="hidden" name="id" value={selected.id} />
              <input type="hidden" name="revision" value={report.data.revision} />
              <input type="hidden" name="identity_event" value={lastIdentityEvent.id} />
              <p>Gespeicherte Revision {report.data.revision} · Empfängeradresse {selected.contact_email}</p>
              <details>
                <summary>Gespeicherte Fassung prüfen</summary>
                <p style={{ whiteSpace: 'pre-wrap' }}>{report.data.body}</p>
              </details>
              <label>
                <input type="checkbox" name="confirm" value="yes" required /> Ich habe die gespeicherte Fassung und die Empfängeradresse geprüft.
              </label>
              <button className="btn">Gespeicherte Fassung freigeben</button>
            </form>
          )}
        </>}
      </section>}
      {deliveries && <section aria-label="Versandhistorie des Datenschutzberichts">
        <h3>Versandhistorie</h3>
        {deliveries.error ? <p role="alert">Die Versandhistorie konnte nicht geladen werden.</p>
          : deliveries.data?.length ? <ul>{deliveries.data.map(delivery => {
            const related = delivery.runa_privacy_report_approvals;
            const approval = Array.isArray(related) ? related[0] : related;
            const feedback = [...(delivery.runa_privacy_report_delivery_feedback ?? [])].sort((a, b) => b.id - a.id);
            return <li key={delivery.id}>
              <time dateTime={delivery.sent_on}>{dateLabel(delivery.sent_on)}</time>
              {' · '}{delivery.delivery_method === 'protected_link' ? 'Geschützter Downloadlink' : 'Verschlüsseltes Dokument'}
              {approval && ` · Revision ${approval.report_revision}`}
              {' · '}{`Erfasst am ${dateTime.format(new Date(delivery.recorded_at))}`}
              {' · '}<strong>{deliveryFeedbackLabels[feedback[0]?.status] ?? 'Zustellung offen'}</strong>
              <details>
                <summary>Rückmeldung zur Zustellung</summary>
                {feedback.length > 0 && <ul>{feedback.map(item => <li key={item.id}>
                  <time dateTime={item.recorded_at}>{dateTime.format(new Date(item.recorded_at))}</time>
                  {' · '}{deliveryFeedbackLabels[item.status]}
                </li>)}</ul>}
                <form action={recordPrivacyReportDeliveryFeedback}>
                  <input type="hidden" name="id" value={selected.id} />
                  <input type="hidden" name="delivery" value={delivery.id} />
                  <div className={layout.fields}>
                    <label>Zustellung
                      <select name="delivery_status" defaultValue="" required>
                        <option value="" disabled>Rückmeldung auswählen</option>
                        <option value="delivered">Zustellung bestätigt</option>
                        <option value="failed">Zustellung fehlgeschlagen</option>
                      </select>
                    </label>
                  </div>
                  <button className="btn">Rückmeldung speichern</button>
                </form>
              </details>
            </li>;
          })}</ul> : <p>Kein Versand dokumentiert.</p>}
        {reportApprovalCurrent && lastReportApproval && selected.status !== 'closed' && <details>
          <summary>Manuellen Versand dokumentieren</summary>
          <form action={recordPrivacyReportDelivery}>
            <input type="hidden" name="id" value={selected.id} />
            <input type="hidden" name="approval" value={lastReportApproval.id} />
            <input type="hidden" name="delivery" value={randomUUID()} />
            <p>Revision {lastReportApproval.report_revision} · {lastReportApproval.recipient_email}</p>
            <div className={layout.fields}>
              <label>Versanddatum<input name="sent_on" type="date" max={today} defaultValue={today} required /></label>
              <label>Versandart
                <select name="method" defaultValue="protected_link">
                  <option value="protected_link">Geschützter Downloadlink</option>
                  <option value="encrypted_document">Verschlüsseltes Dokument</option>
                </select>
              </label>
            </div>
            <label><input type="checkbox" name="confirm" value="yes" required /> Ich habe diese freigegebene Fassung bereits versendet.</label>
            <p><button className="btn">Versand dokumentieren</button></p>
          </form>
        </details>}
      </section>}
      {downloadAccess?.error && <p role="alert">Die Downloadzugänge konnten nicht geladen werden.</p>}
      {selected && Array.isArray(downloadAccess?.data) && downloadAccess.data.length > 0 && (
        <section aria-label="Downloadzugänge">
          <h3>Downloadzugänge</h3>
          <ul>{downloadAccess.data.map((item, index) => <li key={`${item.issued_at}-${index}`}>
            <time dateTime={item.issued_at}>{dateTime.format(new Date(item.issued_at))}</time>
            {' · '}{downloadStatusLabels[item.status] ?? 'Unbekannt'}
          </li>)}</ul>
          {downloadAccess.data.some(item => item.status === 'open') && <form action={revokeReportDownload}>
            <input type="hidden" name="id" value={selected.id} />
            <button className="btn">Offenen Zugang widerrufen</button>
          </form>}
        </section>
      )}
      <section id="interne-fallnotizen" aria-label="Interne Fallnotizen">
        <h3>Interne Fallnotizen</h3>
        <p>Diese Notizen sind im Adminbereich sichtbar.</p>
        {caseNotes?.error ? <p role="alert">Die internen Notizen konnten nicht geladen werden.</p> : <>
          {caseNotes?.data?.length ? <ul>{caseNotes.data.map(note => <li key={note.id}>
            <time dateTime={note.recorded_at}>{dateTime.format(new Date(note.recorded_at))}</time>
            <p style={{ whiteSpace: 'pre-wrap' }}>{note.body}</p>
          </li>)}</ul> : <p>Keine internen Notizen auf dieser Seite.</p>}
          {(notesPage > 1 || (caseNotes?.count ?? 0) > notesOffset + 50) &&
            <nav className={styles.weekLinks} aria-label="Seiten der internen Fallnotizen">
              {notesPage > 1 && <Link href={notePageHref(notesPage - 1)}>Neuere Notizen</Link>}
              {(caseNotes?.count ?? 0) > notesOffset + 50 && <Link href={notePageHref(notesPage + 1)}>Ältere Notizen</Link>}
            </nav>}
        </>}
        {selected.status !== 'closed' && !caseNotes?.error &&
          <PrivacyCaseNoteForm key={`${selected.id}-${caseNotes?.data?.[0]?.id ?? 0}`} caseId={selected.id} />}
      </section>
      <h3>Bearbeitungsverlauf</h3>
      {events && (events.error ? <p role="alert">Der Verlauf konnte nicht geladen werden.</p> : <ul>
        {events.data?.map(item => <li key={item.id}>
          <time dateTime={item.recorded_at}>{dateTime.format(new Date(item.recorded_at))}</time>
          {item.event_type === 'identity_reviewed'
            ? ` · ${item.identity_method ? identityMethods[item.identity_method] : 'Identitätsprüfung zurückgesetzt'}`
            : ` · ${item.event_type === 'intake' ? 'Erfasst' : item.event_type === 'report_draft_saved' ? 'Berichtsentwurf gespeichert' : item.event_type === 'report_approved' ? 'Bericht freigegeben' : item.event_type === 'deadline_notice_logged' ? 'Versand der Fristmitteilung bestätigt' : 'Bearbeitungsstand geändert'} · ${statuses[item.status]} · Frist ${dateLabel(item.due_on)}`}
          {item.notice_sent_on && <> · Versendet am <time dateTime={item.notice_sent_on}>{dateLabel(item.notice_sent_on)}</time></>}
        </li>)}
      </ul>)}
    </section> : <p role="alert">Der Vorgang ist nicht verfügbar.</p>)}
  </section>;
}

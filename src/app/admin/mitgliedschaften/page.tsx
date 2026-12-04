import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAudioAdmin } from '../../../lib/runa-audio';
import { assignmentIsCurrent, getMembershipPackages, packagePrice, periodLabels, type MembershipPackage } from '../../../lib/runa-memberships';
import { formatZurichLocalTime } from '../../../lib/zurich-local-time';
import styles from '../../mitglieder/members.module.css';
import { changePackageAudio, changePackageCourse, grantPackage, openMemberEmailPreview, revokePackage, savePackage } from './actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mitgliedschaften verwalten | RUNA NATURA', robots: { index: false, follow: false } };

const messages = new Map([
  ['gespeichert', 'Das Paket wurde gespeichert.'],
  ['doppelt', 'Dieser Paketname wird bereits verwendet.'],
  ['kursinhalt', 'Die Lerninhalte im Paket wurden aktualisiert.'],
  ['inhalt', 'Die Meditationen im Paket wurden aktualisiert.'],
  ['freigeschaltet', 'Das Paket wurde für das Mitglied freigeschaltet.'],
  ['entzogen', 'Die Paketfreischaltung wurde entzogen.'],
  ['mitglied-fehlt', 'Prüfe die E-Mail-Adresse des Mitglieds und ob das Paket für Freischaltungen geöffnet ist.'],
  ['konto-vorschau-fehlt', 'Zu dieser E-Mail-Adresse wurde kein Runa-Natura-Konto gefunden.'],
  ['konto-vorschau-fehler', 'Die Konto-Vorschau konnte gerade nicht geladen werden.'],
  ['konflikt', 'Das Paket wurde zwischenzeitlich geändert. Lade die aktuelle Fassung.'],
  ['ungueltig', 'Prüfe die Eingaben.'],
  ['fehler', 'Die Änderung konnte nicht bestätigt werden.']
]);

function PackageForm({ item }: { item?: MembershipPackage }) {
  return (
    <form action={savePackage.bind(null, item?.id ?? crypto.randomUUID(), item?.revision ?? null)}>
      <label>Paketname<input name="name" defaultValue={item?.name} required maxLength={90} /></label>
      <label>Beschreibung<textarea name="description" defaultValue={item?.description} maxLength={900} rows={3} /></label>
      <label>Preis in CHF<input name="price" type="number" min="0" max="9999.99" step="0.01" required
        defaultValue={(item?.price_rappen ?? 0) / 100} /></label>
      <label>Abrechnung
        <select name="period" defaultValue={item?.billing_period ?? 'einmalig'}>
          {Object.entries(periodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {item && (
        <label className={styles.memberConsent}>
          <input name="listed" type="checkbox" defaultChecked={item.listed} />
          <span>Für Mitglieder anzeigen und für neue Freischaltungen öffnen</span>
        </label>
      )}
      <button type="submit" className={styles.primary}>{item ? 'Paket speichern' : 'Paket als Entwurf speichern'}</button>
    </form>
  );
}

export default async function MembershipAdmin({ searchParams }: { searchParams: Promise<{ meldung?: string | string[] }> }) {
  const member = await requireAudioAdmin();
  const [{ meldung }, data, ownAudio, courseDrafts] = await Promise.all([
    searchParams,
    getMembershipPackages(member).catch(() => null),
    member.supabase.from('runa_audio_entries').select('id,title,lifecycle').neq('kind','insight').order('title'),
    member.supabase.from('runa_course_drafts').select('slug,title').order('title')
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;
  const now = Date.now();

  return (
    <section className={styles.members}>
      <Link href="/admin">Administration</Link>
      <h1>Mitgliedschaftspakete</h1>
      <p><Link href="/admin/audio">Zur Meditationsbibliothek</Link></p>
      {message && <p className={styles.notice} role="status">{message}</p>}
      <section className={styles.profile} id="konto-vorschau">
        <h2>E-Mail-Vorschau zur Kontobestätigung</h2>
        <form action={openMemberEmailPreview}>
          <label>E-Mail-Adresse des Kontos<input name="email" type="email" maxLength={254} required /></label>
          <button type="submit" className={styles.secondary}>Konto-Vorschau öffnen</button>
        </form>
      </section>
      <section className={styles.profile}>
        <h2>Neues Paket</h2>
        <PackageForm />
      </section>
      {(!data || ownAudio.error || courseDrafts.error) ? <p role="alert">Pakete und Inhalte konnten nicht geladen werden.</p> : data.packages.map(item => {
        const included = data.audio.filter(row => row.package_id === item.id);
        const linkedCourses = data.courses.filter(row => row.package_id === item.id);
        const courseChoices = courseDrafts.data.filter(row => !linkedCourses.some(link => link.slug === row.slug));
        const grants = data.assignments.filter(row => row.package_id === item.id);
        const choices = ownAudio.data.filter(entry => entry.lifecycle === 'active' && !included.some(link => link.entry_id === entry.id));
        return (
          <section className={styles.profile} key={item.id} id={`paket-${item.id}`}>
            <div className={styles.materialHeader}>
              <h2>{item.name}</h2><span className={styles.materialStatus}>{item.listed ? 'Angeboten' : 'Ausgeblendet'}</span>
            </div>
            <p>{packagePrice(item)}</p>
            <details className={styles.savedPreview}>
              <summary>Paket bearbeiten</summary>
              <PackageForm item={item} />
            </details>
            <h3>Enthaltene Meditationen</h3>
            {included.length > 0 && <ul className={styles.materialList}>{included.map(link => (
              <li key={link.entry_id}>
                <span>{ownAudio.data.find(entry => entry.id === link.entry_id)?.title ?? 'Meditation'}</span>
                <form action={changePackageAudio.bind(null, item.id)}>
                  <input name="entry" type="hidden" value={link.entry_id} />
                  <button type="submit" name="operation" value="remove" className={styles.secondary}>Aus Paket entfernen</button>
                </form>
              </li>
            ))}</ul>}
            {choices.length > 0 && <form action={changePackageAudio.bind(null, item.id)}>
              <label>Meditation auswählen
                <select name="entry" required defaultValue="">
                  <option value="" disabled>Bitte auswählen</option>
                  {choices.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
                </select>
              </label>
              <button type="submit" name="operation" value="add" className={styles.secondary}>Zum Paket hinzufügen</button>
            </form>}
            <h3>Enthaltene Kurse und Lernmaterialien</h3>
            {linkedCourses.length > 0 && <ul className={styles.materialList}>{linkedCourses.map(link => (
              <li key={link.slug}>
                <Link href={`/admin/kursmaterial/${link.slug}`}>{courseDrafts.data.find(course => course.slug === link.slug)?.title ?? 'Lerninhalt'}</Link>
                <form action={changePackageCourse.bind(null, item.id)}>
                  <input name="slug" type="hidden" value={link.slug} />
                  <button type="submit" name="operation" value="remove" className={styles.secondary}>Lerninhalt aus Paket entfernen</button>
                </form>
              </li>
            ))}</ul>}
            {courseChoices.length > 0 && <form action={changePackageCourse.bind(null, item.id)}>
              <label>Lerninhalt auswählen
                <select name="slug" required defaultValue="">
                  <option value="" disabled>Bitte auswählen</option>
                  {courseChoices.map(course => <option key={course.slug} value={course.slug}>{course.title}</option>)}
                </select>
              </label>
              <button type="submit" name="operation" value="add" className={styles.secondary}>Lerninhalt zum Paket hinzufügen</button>
            </form>}
            <h3>Freischaltungen</h3>
            {item.listed && (
              <form action={grantPackage.bind(null, item.id)}>
                <label>E-Mail-Adresse des Mitglieds<input name="email" type="email" maxLength={254} required /></label>
                <label>Gültig bis (optional, Schweizer Zeit)<input name="expires" type="datetime-local" /></label>
                <button type="submit" className={styles.secondary}>Paket freischalten</button>
              </form>
            )}
            {grants.length > 0 && <ul className={styles.materialList}>{grants.map(grant => (
              <li key={grant.user_id}>
                <div>
                  <strong>{grant.email}</strong>
                  <p>{grant.revoked_at ? 'Entzogen' : assignmentIsCurrent(grant, now) ? 'Aktiv' : 'Abgelaufen'}
                    {grant.expires_at ? ` · Bis ${formatZurichLocalTime(grant.expires_at).replace('T', ' ')}` : ''}</p>
                  <Link href={`/admin/mitgliedschaften/vorschau/${grant.user_id}?paket=${item.id}`}>E-Mail-Vorschau</Link>
                </div>
                {!grant.revoked_at && <form action={revokePackage.bind(null, item.id, grant.user_id)}>
                  <button type="submit" className={styles.secondary}>Paket entziehen</button>
                </form>}
              </li>
            ))}</ul>}
          </section>
        );
      })}
    </section>
  );
}

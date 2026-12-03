import type { Metadata } from 'next';

import CommunityThreads from '../../../components/community/CommunityThreads';
import styles from '../../../components/community/community.module.css';
import { groupLimits, listCommunityGroups, parseCommunityPage, requireCommunityAdmin, type CommunityGroup } from '../../../lib/runa-community';
import { moderateCommunity, updateCommunityGroups } from './actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Community moderieren | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['post-hide', 'Der Beitrag und seine Antworten sind in der Community ausgeblendet.'],
  ['post-show', 'Der Beitrag ist wieder sichtbar.'],
  ['reply-hide', 'Die Antwort ist ausgeblendet.'],
  ['reply-show', 'Die Antwort ist wieder sichtbar.'],
  ['invalid', 'Diese Änderung ist ungültig.'],
  ['thread-unavailable', 'Der ausgewählte Beitrag oder die Antwort wurde nicht gefunden.'],
  ['group-added', 'Die Themengruppe wurde erstellt.'],
  ['group-saved', 'Die Angaben zur Themengruppe wurden gespeichert.'],
  ['group-archived', 'Die Themengruppe ist jetzt archiviert.'],
  ['group-reopened', 'Die Themengruppe ist wieder für Beiträge geöffnet.'],
  ['group-exists', 'Diesen Gruppennamen gibt es bereits. Wähle einen anderen Namen.'],
  ['group-conflict', 'Die Gruppe wurde inzwischen geändert. Prüfe die aktuellen Angaben.'],
  ['error', 'Die Änderung konnte nicht bestätigt werden. Prüfe den aktuellen Status.']
]);

function GroupFields({ group }: { group?: CommunityGroup }) {
  return (
    <>
      <label>
        <span>Gruppenname</span>
        <input name="title" defaultValue={group?.title} required maxLength={groupLimits.title} />
      </label>
      <label>
        <span>Kurzbeschreibung</span>
        <textarea name="description" defaultValue={group?.description} rows={2} maxLength={groupLimits.description} />
      </label>
    </>
  );
}

export default async function CommunityModerationPage({
  searchParams
}: {
  searchParams: Promise<{ meldung?: string | string[]; seite?: string | string[] }>;
}) {
  const member = await requireCommunityAdmin();
  const [{ meldung, seite }, groups] = await Promise.all([searchParams, listCommunityGroups(member).catch(() => null)]);
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const groupTitles = Object.fromEntries((groups ?? []).map(group => [group.slug, group.title]));

  return (
    <section className={styles.community}>
      <nav className={styles.navigation} aria-label="Community-Verwaltung">
        <a href="/admin">Administration</a>
        <a href="/mitglieder/community">Community ansehen</a>
      </nav>
      <div className={styles.intro}>
        <h1>Community moderieren</h1>
        <p>Verwalte Themengruppen und moderiere Beiträge und Antworten.</p>
      </div>

      {notice && <p className={styles.notice} role="status">{notice}</p>}

      <section className={styles.composer} aria-labelledby="community-groups">
        <h2 id="community-groups">Themengruppen</h2>
        <details className={styles.groupEdit}>
          <summary>Neue Gruppe anlegen</summary>
          <form action={updateCommunityGroups}>
            <input name="operation" type="hidden" value="new-group" />
            <GroupFields />
            <button type="submit" className={styles.primary}>Gruppe anlegen</button>
          </form>
        </details>
        {groups === null ? (
          <p role="alert">Die Gruppen konnten nicht geladen werden.</p>
        ) : (
          <ul className={styles.groupList}>
            {groups.map(group => (
              <li key={group.slug}>
                <div className={styles.controls}>
                  <h3>{group.title}</h3>
                  <span className={styles.visibility}>{group.archived ? 'Archiviert' : 'Offen'}</span>
                </div>
                {group.description && <p>{group.description}</p>}
                <details className={styles.groupEdit}>
                  <summary>Angaben bearbeiten</summary>
                  <form action={updateCommunityGroups}>
                    <input name="operation" type="hidden" value="edit-group" />
                    <input name="group" type="hidden" value={group.slug} />
                    <input name="revision" type="hidden" value={group.revision} />
                    <GroupFields group={group} />
                    <button type="submit" className={styles.secondary}>Angaben speichern</button>
                  </form>
                </details>
                <form action={updateCommunityGroups}>
                  <input name="operation" type="hidden" value={group.archived ? 'reopen-group' : 'archive-group'} />
                  <input name="group" type="hidden" value={group.slug} />
                  <input name="revision" type="hidden" value={group.revision} />
                  <button type="submit" className={styles.secondary}>{group.archived ? 'Gruppe wieder öffnen' : 'Gruppe archivieren'}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CommunityThreads action={moderateCommunity} moderation member={member} page={parseCommunityPage(seite)} groupTitles={groupTitles} />
    </section>
  );
}

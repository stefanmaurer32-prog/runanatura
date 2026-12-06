import { MemberNavigation, memberNavigationItem } from '../../../../components/navigation/MemberNavigation';
import type { Metadata } from 'next';

import CommunityThreads from '../../../../components/community/CommunityThreads';
import styles from '../../../../components/community/community.module.css';
import { getCommunityDisplayName, listCommunityGroups, MAX_DISPLAY_NAME, MAX_POST_BODY, MAX_POST_TITLE, parseCommunityGroup, parseCommunityPage } from '../../../../lib/runa-community';
import { requireRunaMember } from '../../../../lib/runa-member';
import { postToCommunity } from './actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Community | RUNA NATURA',
  robots: { index: false, follow: false }
};

const notices = new Map([
  ['post-added', 'Dein Beitrag wurde veröffentlicht.'],
  ['reply-added', 'Deine Antwort wurde hinzugefügt.'],
  ['invalid', 'Überprüfe den Text und die erlaubte Länge.'],
  ['duplicate', 'Das Formular wurde bereits verwendet. Du kannst den Text erneut eingeben.'],
  ['thread-unavailable', 'Du kannst zurzeit nicht auf diesen Beitrag antworten.'],
  ['group-joined', 'Du bist der Gruppe beigetreten.'],
  ['group-left', 'Du hast die Gruppe verlassen.'],
  ['group-unavailable', 'Die Gruppe ist archiviert oder du bist ihr noch nicht beigetreten.'],
  ['profile-saved', 'Dein Anzeigename wurde gespeichert.'],
  ['error', 'Die Änderung konnte nicht bestätigt werden. Prüfe den aktuellen Inhalt der Community.']
]);

export default async function CommunityPage({
  searchParams
}: {
  searchParams: Promise<{ meldung?: string | string[]; gruppe?: string | string[]; seite?: string | string[] }>;
}) {
  const member = await requireRunaMember();

  const [{ meldung, gruppe, seite }, groups, displayName] = await Promise.all([
    searchParams,
    listCommunityGroups(member).catch(() => null),
    getCommunityDisplayName(member).catch(() => null)
  ]);
  const notice = typeof meldung === 'string' ? notices.get(meldung) : undefined;
  const selected = groups?.find(group => group.slug === parseCommunityGroup(gruppe));
  const missingGroup = gruppe !== undefined && !selected;
  const canWrite = selected ? selected.joined && !selected.archived : !missingGroup;

  return (
    <section className={styles.community}>
      <MemberNavigation aria-label="Mitgliederbereich">
        <a href="/mitglieder" className={memberNavigationItem}>Zum Mitgliederbereich</a>
      </MemberNavigation>
      <div className={styles.intro}>
        <h1>Runa Natura Community</h1>
        <p>Ein Raum für Fragen, Erfahrungen und kleine Impulse aus der Natur.</p>
      </div>

      {notice && <p className={styles.notice} role="status">{notice}</p>}

      {displayName !== null && gruppe === undefined && (
        <details className={`${styles.composer} ${styles.groupEdit}`}>
          <summary>Meinen Anzeigenamen bearbeiten</summary>
          <form action={postToCommunity}>
            <input name="operation" type="hidden" value="save-profile" />
            <label>
              <span>Anzeigename</span>
              <input name="display-name" defaultValue={displayName} maxLength={MAX_DISPLAY_NAME} required />
            </label>
            <button type="submit" className={styles.secondary}>Anzeigenamen speichern</button>
          </form>
        </details>
      )}

      <MemberNavigation aria-label="Themengruppen">
        <a href="/mitglieder/community" aria-current={gruppe === undefined ? 'page' : undefined}>Allgemeiner Austausch</a>
        {groups?.map(group => (
          <a key={group.slug} href={`/mitglieder/community?gruppe=${group.slug}`} aria-current={selected?.slug === group.slug ? 'page' : undefined}>
            {group.title}
          </a>
        ))}
      </MemberNavigation>

      {groups === null && <p role="alert">Die Themengruppen konnten nicht geladen werden.</p>}
      {missingGroup && groups !== null && <p>Diese Gruppe wurde nicht gefunden.</p>}

      {selected && (
        <section className={styles.groupIntro} aria-labelledby="community-current-group">
          <h2 id="community-current-group">{selected.title}</h2>
          {selected.description && <p>{selected.description}</p>}
          {selected.archived && <p>Die Gruppe ist archiviert. Ihre Beiträge bleiben lesbar.</p>}
          {!selected.joined && !selected.archived && <p>Tritt der Gruppe bei, um Beiträge zu schreiben und zu antworten.</p>}
          {(selected.joined || !selected.archived) && (
            <form action={postToCommunity}>
              <input name="group" type="hidden" value={selected.slug} />
              <input name="operation" type="hidden" value={selected.joined ? 'leave-group' : 'join-group'} />
              <button type="submit" className={styles.secondary}>{selected.joined ? 'Gruppe verlassen' : 'Gruppe beitreten'}</button>
            </form>
          )}
        </section>
      )}

      {canWrite && <section className={styles.composer} aria-labelledby="new-community-post">
        <h2 id="new-community-post">Neuer Beitrag</h2>
        <form action={postToCommunity}>
          <input type="hidden" name="operation" value="new-post" />
          <input type="hidden" name="request" value={crypto.randomUUID()} />
          {selected && <input type="hidden" name="group" value={selected.slug} />}
          <label>
            <span>Titel</span>
            <input name="title" required maxLength={MAX_POST_TITLE} />
          </label>
          <label>
            <span>Beitrag</span>
            <textarea name="body" required rows={4} maxLength={MAX_POST_BODY} />
          </label>
          <button type="submit" className={styles.primary}>Beitrag veröffentlichen</button>
        </form>
      </section>}

      {!missingGroup && <CommunityThreads action={postToCommunity} group={selected?.slug} readOnly={!canWrite} member={member} page={parseCommunityPage(seite)} />}
    </section>
  );
}

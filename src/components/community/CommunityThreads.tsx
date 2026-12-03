import {
  formatCommunityDate,
  getCommunityThreads,
  MAX_REPLY_BODY
} from '../../lib/runa-community';
import styles from './community.module.css';

type BoardProps = {
  action: (form: FormData) => Promise<void>;
  moderation?: boolean;
  group?: string | null;
  readOnly?: boolean;
  member: Parameters<typeof getCommunityThreads>[0];
  page: number;
  groupTitles?: Record<string, string>;
};

function ModerationButton({
  action,
  target,
  id,
  hidden
}: {
  action: BoardProps['action'];
  target: 'post' | 'reply';
  id: string;
  hidden: boolean;
}) {
  const label = target === 'post' ? 'Beitrag' : 'Antwort';

  return (
    <form action={action}>
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="operation" value={hidden ? 'show' : 'hide'} />
      <button type="submit" className={styles.secondary}>
        {hidden ? `${label} wieder anzeigen` : `${label} ausblenden`}
      </button>
    </form>
  );
}

export default async function CommunityThreads({ action, moderation = false, group = null, readOnly = false, member, page, groupTitles = {} }: BoardProps) {
  let result: Awaited<ReturnType<typeof getCommunityThreads>>;
  try {
    result = await getCommunityThreads(member, moderation, group, page);
  } catch (error) {
    console.error('[RUNA NATURA] Community konnte nicht geladen werden', error);
    return <p role="alert">Die Community konnte nicht geladen werden. Lade die Seite erneut.</p>;
  }
  const pageHref = (next: number) => {
    const query = new URLSearchParams({ seite: String(next) });
    if (group) query.set('gruppe', group);
    return `${moderation ? '/admin/community' : '/mitglieder/community'}?${query}#community-threads`;
  };

  return (
    <section className={styles.threads} aria-labelledby="community-threads">
      <h2 id="community-threads">{moderation ? 'Beiträge und Antworten' : 'Aktuelle Beiträge'}</h2>
      {result.posts.length === 0 && <p>Hier gibt es gerade keine Beiträge.</p>}
      {result.posts.map(thread => (
        <article className={styles.thread} key={thread.id} aria-labelledby={`post-title-${thread.id}`}>
          <div className={styles.threadHeader}>
            <div>
              <h3 id={`post-title-${thread.id}`}>{thread.title}</h3>
              <p className={styles.meta}>
                {moderation && `${thread.group_slug ? groupTitles[thread.group_slug] ?? thread.group_slug : 'Allgemeiner Austausch'} · `}
                {thread.author} · <time dateTime={thread.created_at}>{formatCommunityDate(thread.created_at)}</time>
              </p>
            </div>
            {moderation && (
              <div className={styles.controls}>
                <span className={styles.visibility}>{thread.hidden ? 'Ausgeblendet' : 'Sichtbar'}</span>
                <ModerationButton action={action} target="post" id={thread.id} hidden={!!thread.hidden} />
              </div>
            )}
          </div>

          <p className={styles.body}>{thread.body}</p>

          {thread.replies.length > 0 && (
            <ul className={styles.replies} aria-label="Antworten">
              {thread.replies.map(reply => (
                <li key={reply.id}>
                  <p className={styles.meta}>{reply.author} · <time dateTime={reply.created_at}>{formatCommunityDate(reply.created_at)}</time></p>
                  <p className={styles.body}>{reply.body}</p>
                  {moderation && (
                    <div className={styles.controls}>
                      <span className={styles.visibility}>
                        {reply.hidden ? 'Ausgeblendet' : thread.hidden ? 'Beitrag ausgeblendet' : 'Sichtbar'}
                      </span>
                      <ModerationButton action={action} target="reply" id={reply.id} hidden={!!reply.hidden} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!moderation && !readOnly && (
            <form action={action} className={styles.replyForm}>
              <input type="hidden" name="operation" value="new-reply" />
              <input type="hidden" name="post" value={thread.id} />
              <input type="hidden" name="request" value={crypto.randomUUID()} />
              <input type="hidden" name="page" value={page} />
              {group && <input type="hidden" name="group" value={group} />}
              <label>
                <span>Antwort schreiben</span>
                <textarea name="body" required rows={2} maxLength={MAX_REPLY_BODY} />
              </label>
              <button type="submit" className={styles.secondary}>Antwort hinzufügen</button>
            </form>
          )}
        </article>
      ))}
      {(page > 1 || result.more) && (
        <nav className={styles.navigation} aria-label="Community-Seiten">
          {page > 1 && <a href={pageHref(page - 1)}>Neuere Beiträge</a>}
          {result.more && <a href={pageHref(page + 1)}>Ältere Beiträge</a>}
        </nav>
      )}
    </section>
  );
}

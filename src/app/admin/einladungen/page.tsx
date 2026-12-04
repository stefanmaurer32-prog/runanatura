import type { Metadata } from 'next';
import Link from 'next/link';

import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import styles from '../../mitglieder/members.module.css';
import { revokeInvitation } from './actions';
import CreateInvitation from './CreateInvitation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Einladungen | RUNA NATURA',
  robots: { index: false, follow: false }
};

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich'
});

const messages = new Map([
  ['widerrufen', 'Die Einladung wurde widerrufen.'],
  ['geschlossen', 'Die Einladung ist bereits geschlossen oder abgelaufen.'],
  ['ungueltig', 'Die Einladung konnte nicht zugeordnet werden.'],
  ['fehler', 'Die Einladung konnte nicht widerrufen werden.']
]);

export default async function AdminInvitations({
  searchParams
}: {
  searchParams: Promise<{ meldung?: string | string[] }>;
}) {
  const { supabase } = await requireAdminSectionUser();
  const [{ meldung }, { data, error }] = await Promise.all([
    searchParams,
    supabase.from('runa_member_invitations')
      .select('id, email, created_at, expires_at, redeemed_at, revoked_at')
      .order('created_at', { ascending: false }).limit(50)
  ]);
  const message = typeof meldung === 'string' ? messages.get(meldung) : undefined;
  const now = Date.now();

  return (
    <section className={styles.members}>
      <Link href="/admin">Administration</Link>
      <h1>Einladungen</h1>
      <p>Erstelle einmalige Einladungscodes für den Mitgliederbereich.</p>
      {message && <p className={styles.notice} role="status">{message}</p>}

      <CreateInvitation />

      <section className={styles.profile} aria-labelledby="invitations-heading">
        <h2 id="invitations-heading">Letzte Einladungen</h2>
        {error || !data ? (
          <p role="alert">Die Einladungen konnten gerade nicht geladen werden.</p>
        ) : data.length === 0 ? (
          <p>Es gibt noch keine Einladungen.</p>
        ) : (
          <ul className={styles.materialList}>
            {data.map(invitation => {
              const expiresAt = new Date(invitation.expires_at);
              const status = invitation.redeemed_at ? 'Eingelöst' : invitation.revoked_at
                ? 'Widerrufen' : expiresAt.getTime() <= now ? 'Abgelaufen' : 'Offen';
              return (
                <li key={invitation.id}>
                  <div>
                    <strong className={styles.invitationEmail}>{invitation.email}</strong>
                    <p>
                      {status}
                      {status === 'Offen' && <> · gültig bis <time dateTime={invitation.expires_at}>{dateFormatter.format(expiresAt)}</time></>}
                    </p>
                  </div>
                  {status === 'Offen' && (
                    <form action={revokeInvitation}>
                      <input name="id" type="hidden" value={invitation.id} />
                      <button className={styles.secondary} type="submit" aria-label={`Einladung für ${invitation.email} widerrufen`}>Widerrufen</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </section>
  );
}

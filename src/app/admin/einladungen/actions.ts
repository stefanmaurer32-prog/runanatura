'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../lib/admin-section-user';
import { createInvitationCode } from '../../../lib/runa-member-invitations';

export type IssueInvitationState =
  | { status: 'idle' }
  | { status: 'created'; code: string; email: string }
  | { status: 'error'; message: string };

export async function issueInvitation(
  _previous: IssueInvitationState,
  formData: FormData
): Promise<IssueInvitationState> {
  const { supabase, user } = await requireAdminSectionUser();
  const value = formData.get('email');
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 'error', message: 'Gib eine gültige E-Mail-Adresse ein.' };
  }

  const { code, hash } = createInvitationCode();
  const { error } = await supabase.from('runa_member_invitations').insert({
    email, code_hash: hash, created_by: user.id
  });
  if (error) {
    console.error('[RUNA NATURA] Einladung konnte nicht erstellt werden', error.code);
    return { status: 'error', message: 'Die Einladung konnte nicht erstellt werden.' };
  }

  revalidatePath('/admin/einladungen');
  return { status: 'created', code, email };
}

export async function revokeInvitation(formData: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const id = formData.get('id');
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    redirect('/admin/einladungen?meldung=ungueltig');
  }

  const { data, error } = await supabase.from('runa_member_invitations')
    .update({ revoked_at: new Date().toISOString() }).eq('id', id).select('id').maybeSingle();
  if (error) console.error('[RUNA NATURA] Einladung konnte nicht widerrufen werden', error.code);

  revalidatePath('/admin/einladungen');
  redirect(`/admin/einladungen?meldung=${error ? 'fehler' : data ? 'widerrufen' : 'geschlossen'}`);
}

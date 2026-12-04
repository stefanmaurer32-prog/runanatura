'use server';

import { redirect } from 'next/navigation';

import { readInvitationHash } from '../../../lib/runa-member-invitations';
import { createAdminClient } from '../../../lib/supabase/admin';
import { createClient } from '../../../lib/supabase/server';

export type RedeemInvitationState = { error?: string };

export async function redeemInvitation(
  _previous: RedeemInvitationState,
  formData: FormData
): Promise<RedeemInvitationState> {
  const hash = readInvitationHash(formData.get('code'));
  if (!hash) return { error: 'Prüfe den Einladungscode und gib ihn vollständig ein.' };

  const unavailable = { error: 'Der Code ist abgelaufen, widerrufen oder gehört zu einem anderen Konto.' };
  const failure = { error: 'Die Einladung konnte gerade nicht eingelöst werden. Bitte versuche es erneut.' };

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      const password = formData.get('password');
      if (typeof password !== 'string' || password.length < 12) {
        return { error: 'Wähle ein Passwort mit mindestens 12 Zeichen.' };
      }
      if (Buffer.byteLength(password, 'utf8') > 72) {
        return { error: 'Das Passwort ist zu lang. Bitte wähle ein kürzeres Passwort.' };
      }
      if (password !== formData.get('passwordConfirmation')) {
        return { error: 'Die beiden Passwörter stimmen nicht überein.' };
      }

      const authAdmin = createAdminClient();
      const { data: invitation, error: lookupError } = await authAdmin.from('runa_member_invitations')
        .select('email').eq('code_hash', hash).is('revoked_at', null)
        .is('redeemed_at', null).gt('expires_at', new Date().toISOString()).maybeSingle();

      if (lookupError) return failure;
      if (!invitation) return unavailable;

      const email = invitation.email;
      const { error: creationError } = await authAdmin.auth.admin.createUser({
        email, password, email_confirm: true
      });
      if (creationError?.code === 'weak_password') {
        return { error: 'Wähle ein stärkeres Passwort und versuche es erneut.' };
      }
      if (creationError && !['email_exists', 'user_already_exists'].includes(creationError.code ?? '')) {
        console.error('[RUNA NATURA] Mitgliedskonto konnte nicht erstellt werden', creationError.code);
        return failure;
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError || !data.session) {
        return { error: 'Die Anmeldung war nicht möglich. Wenn du schon ein Konto hast, melde dich damit an und löse den Code danach ein.' };
      }
    }

    const { data: redeemed, error: redeemError } = await supabase.rpc('redeem_runa_member_invitation', { p_code_hash: hash });
    if (redeemError) {
      console.error('[RUNA NATURA] Einladung konnte nicht eingelöst werden', redeemError.code);
      return failure;
    }
    if (redeemed !== true) return unavailable;
  } catch {
    return failure;
  }

  redirect('/mitglieder');
}

'use server';

import { redirect } from 'next/navigation';
import { getMemberAuthOrigin, readMemberEmail } from '../../../lib/runa-registration';
import { createClient } from '../../../lib/supabase/server';

export async function requestPasswordReset(form: FormData) {
  const origin = getMemberAuthOrigin();
  if (!origin) redirect('/mitglieder/anmelden');
  const email = readMemberEmail(form.get('email'));
  if (!email) redirect('/mitglieder/passwort-vergessen?status=ungueltig');

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: origin + '/mitglieder/auth/bestaetigen'
  });
  if (error && error.code !== 'user_not_found') {
    console.error('[RUNA NATURA] Passwort-Reset konnte nicht versendet werden', error.code);
  }
  redirect('/mitglieder/passwort-vergessen?status=gesendet');
}

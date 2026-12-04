'use server';

import { redirect } from 'next/navigation';
import { createAdminClient } from '../../../lib/supabase/admin';
import { createClient } from '../../../lib/supabase/server';
import { getMemberAuthOrigin, getRegistrationDocuments, readMemberEmail, readMemberPassword } from '../../../lib/runa-registration';

export type RegistrationState = { error?: string };

function readName(value: FormDataEntryValue | null) {
  if (typeof value !== 'string') return '';
  const name = value.trim();
  return name.length <= 80 && !/[\r\n\u0000]/u.test(name) ? name : '';
}

export async function registerMember(_previous: RegistrationState, form: FormData): Promise<RegistrationState> {
  const origin = getMemberAuthOrigin();
  if (!origin) return { error: 'Die Selbstregistrierung ist derzeit nicht verfügbar.' };

  if (form.get('terms') !== 'on' || form.get('privacy') !== 'on') {
    return { error: 'Bestätige die AGB und die Datenschutzerklärung.' };
  }
  const docs = await getRegistrationDocuments();
  if (!docs || docs.terms.document_id !== form.get('terms_document_id') || docs.privacy.document_id !== form.get('privacy_document_id')) {
    return { error: 'Die Dokumente haben sich geändert oder sind nicht verfügbar. Lade die Seite neu und prüfe die aktuelle Fassung.' };
  }

  const auth = await createClient();
  const email = readMemberEmail(form.get('email'));
  const firstName = readName(form.get('first_name'));
  const lastName = readName(form.get('last_name'));
  if (!email || !firstName || !lastName) return { error: 'Prüfe deinen Namen und deine E-Mail-Adresse.' };
  const credentials = readMemberPassword(form);
  if (!credentials.password) return { error: credentials.error };

  const registrationNonce = crypto.randomUUID();
  const { data, error } = await auth.auth.signUp({
    email,
    password: credentials.password,
    options: {
      emailRedirectTo: origin + '/mitglieder/auth/bestaetigen',
      data: { first_name: firstName, last_name: lastName, runa_registration_nonce: registrationNonce }
    }
  });
  if (error && ['over_email_send_rate_limit', 'over_request_rate_limit'].includes(error.code ?? '')) {
    return { error: 'Bitte warte einen Moment und versuche es danach erneut.' };
  }
  if (error && !['user_already_exists', 'email_exists'].includes(error.code ?? '')) {
    return { error: 'Die Registrierung konnte gerade nicht abgeschlossen werden.' };
  }

  if (data.session) {
    await auth.auth.signOut({ scope: 'local' });
    return { error: 'Die Registrierung ist derzeit nicht verfügbar.' };
  }

  const user = data.user;
  // Supabase can return an obfuscated response for already registered addresses.
  if (user?.identities?.length && !user.email_confirmed_at && user.email?.toLowerCase() === email
      && user.user_metadata.runa_registration_nonce === registrationNonce) {
    if (!await saveConsent(user.id, email, docs)) {
      return { error: 'Deine Zustimmung konnte gerade nicht gespeichert werden. Wende dich an Runa Natura, falls du nach der Bestätigung keinen Zugang erhältst.' };
    }
  }

  redirect('/mitglieder/registrieren?status=bestaetigen');
}

async function saveConsent(userId: string, email: string, docs: NonNullable<Awaited<ReturnType<typeof getRegistrationDocuments>>>) {
  const { error } = await createAdminClient().from('runa_registration_consents').insert({
    user_id: userId, email, terms_document_id: docs.terms.document_id, privacy_document_id: docs.privacy.document_id
  });
  if (!error || error.code === '23505') return true;
  console.error('[RUNA NATURA] Registrierungszustimmung konnte nicht gespeichert werden', error.code);
  return false;
}

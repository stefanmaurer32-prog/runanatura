import 'server-only';

import { createAdminClient } from './supabase/admin';
import type { getRegistrationDocuments } from './runa-registration';

export async function saveRegistrationConsent(
  userId: string, email: string, docs: NonNullable<Awaited<ReturnType<typeof getRegistrationDocuments>>>,
) {
  const { error } = await createAdminClient().from('runa_registration_consents').insert({
    user_id: userId, email, terms_document_id: docs.terms.document_id, privacy_document_id: docs.privacy.document_id,
  });
  if (!error || error.code === '23505') return true;
  console.error('[RUNA NATURA] Registrierungszustimmung konnte nicht gespeichert werden', error.code);
  return false;
}

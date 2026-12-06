'use server';

import { memberPrivacyKinds } from '../../lib/member-privacy-request';
import { createAdminClient } from '../../lib/supabase/admin';

function textField(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export async function submitGuestPrivacyRequest(_state: string, form: FormData) {
  const kind = textField(form, 'kind');
  const firstName = textField(form, 'firstName');
  const lastName = textField(form, 'lastName');
  const email = textField(form, 'email');
  const contactAddress = textField(form, 'contact_address');
  const message = textField(form, 'message');
  if (textField(form, 'extraContact') || !Object.hasOwn(memberPrivacyKinds, kind)
    || !firstName || firstName.length > 120 || !lastName || lastName.length > 120
    || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) || message.length > 1500 || contactAddress.length > 500) {
    return 'Bitte prüfe die eingegebenen Angaben.';
  }
  try {
    const { data, error } = await createAdminClient().rpc('runa_submit_guest_privacy_request', {
      p_kind: kind, p_first_name: firstName, p_last_name: lastName, p_email: email, p_message: message,
      p_contact_address: contactAddress || null,
    });
    if (!error && typeof data === 'string' && /^\d+$/.test(data)) {
      return `Dein Begehren wurde erfasst. Deine Vorgangsnummer lautet ${data}. Bewahre sie für Rückfragen auf.`;
    }
  } catch {
    // Keep server and request details out of the public response.
  }
  return 'Das Begehren konnte derzeit nicht erfasst werden. Versuche es später erneut oder nutze den Kontaktweg in der Datenschutzerklärung.';
}

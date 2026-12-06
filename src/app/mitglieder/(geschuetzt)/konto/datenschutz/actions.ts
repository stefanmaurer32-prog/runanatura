'use server';

import { requireRunaMember } from '../../../../../lib/runa-member';
import { memberPrivacyKinds } from '../../../../../lib/member-privacy-request';

export async function submitMemberPrivacyRequest(_state: string, form: FormData) {
  const { supabase, role } = await requireRunaMember();
  const kind = form.get('kind');
  const message = form.get('message');
  if (role !== 'member' || typeof kind !== 'string' || !Object.hasOwn(memberPrivacyKinds, kind)
      || typeof message !== 'string' || message.trim().length > 1500) return 'Prüfe die Eingaben.';
  const { data, error } = await supabase.rpc('runa_submit_member_privacy_request', {
    p_kind: kind, p_message: message.trim(),
  });
  if (error || typeof data?.reference !== 'string') return 'Das Begehren konnte nicht erfasst werden. Versuche es erneut.';
  return data.created ? `Dein Begehren wurde erfasst. Vorgang ${data.reference}.`
    : `Für diese Art von Begehren ist bereits Vorgang ${data.reference} offen.`;
}

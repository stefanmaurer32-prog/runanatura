import 'server-only';

import { getAdminSectionUser } from '../../../../lib/admin-section-user';
import { validId } from './fields';

export async function loadApprovedPrivacyReport(id: string) {
  if (!validId(id)) return null;
  const admin = await getAdminSectionUser();
  if (!admin) return null;
  const { supabase } = admin;
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== 'aal2') return null;

  const { data, error } = await supabase.rpc('runa_approved_privacy_report_for_print', { p_case: id });
  if (error || !data || typeof data.body !== 'string'
    || typeof data.reference !== 'string' || !/^\d{1,19}$/.test(data.reference)
    || !Number.isSafeInteger(data.revision) || data.revision < 1
    || typeof data.approved_at !== 'string' || !Number.isFinite(Date.parse(data.approved_at))) return null;
  return {
    reference: data.reference as string,
    revision: data.revision as number,
    body: data.body as string,
    approvedAt: data.approved_at as string,
  };
}

'use server';

import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { hashPrivacyDownloadSecret, newPrivacyDownloadSecrets } from '../../../../lib/privacy-download-secrets';
import { sitemapOrigin } from '../../../../lib/site-sitemap';
import { field, validId } from './fields';

type Result = { error: string } | { url: string; code: string };

export async function issueReportDownload(_state: Result | null, form: FormData): Promise<Result> {
  const { supabase } = await requireAdminSectionUser();
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const id = field(form, 'id');
  const origin = sitemapOrigin(process.env.RUNA_SEO_SITE_URL);
  if (assurance?.currentLevel !== 'aal2' || !origin || !validId(id) || form.get('confirm') !== 'yes') {
    return { error: 'Der geschützte Zugang konnte nicht erstellt werden. Prüfe die Bestätigung und Konfiguration.' };
  }
  const { token, code } = newPrivacyDownloadSecrets();
  const { error, data } = await supabase.rpc('runa_issue_privacy_report_access', {
    p_case: id, p_token_hash: hashPrivacyDownloadSecret(token), p_code_hash: hashPrivacyDownloadSecret(code),
  });
  if (error || !data) return { error: 'Der Zugang konnte nicht erstellt werden. Prüfe die aktuelle Freigabe.' };
  return { url: `${origin}/datenschutzbericht/download#${token}`, code };
}

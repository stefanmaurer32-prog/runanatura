'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { hashPrivacyDownloadSecret, newPrivacyDownloadSecrets } from '../../../../lib/privacy-download-secrets';
import { sitemapOrigin } from '../../../../lib/site-sitemap';
import { field, path, validId } from './fields';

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
  revalidatePath(path);
  return { url: `${origin}/datenschutzbericht/download#${token}`, code };
}


export async function revokeReportDownload(form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const id = field(form, 'id');
  if (!validId(id)) redirect(path);
  const { error, data } = await supabase.rpc('runa_revoke_privacy_report_access', { p_case: id });
  revalidatePath(path);
  const message = error ? 'download-fehler' : data ? 'download-widerrufen' : 'download-kein-offener-zugang';
  redirect(`${path}?fall=${encodeURIComponent(id)}&meldung=${message}`);
}

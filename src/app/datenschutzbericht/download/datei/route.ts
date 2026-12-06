import { createAdminClient } from '../../../../lib/supabase/admin';
import { downloadCodePattern, downloadTokenPattern, hashPrivacyDownloadSecret } from '../../../../lib/privacy-download-secrets';

export async function POST(request: Request) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  const unavailable = () => new Response('Der Download ist nicht verfügbar. Prüfe den Link und den Code oder wende dich an Runa Natura.', { status: 404, headers });
  const contentType = request.headers.get('content-type') ?? '';
  const length = request.headers.get('content-length') ?? '';
  if (!contentType.startsWith('application/x-www-form-urlencoded') || !/^[1-9][0-9]{0,3}$/.test(length)
    || Number(length) > 512) return unavailable();
  try {
    const form = await request.formData();
    const token = form.get('token');
    const code = form.get('code');
    if (typeof token !== 'string' || typeof code !== 'string'
      || !downloadTokenPattern.test(token) || !downloadCodePattern.test(code.trim())) return unavailable();
    const { data, error } = await createAdminClient().rpc('runa_redeem_privacy_report_access', {
      p_token_hash: hashPrivacyDownloadSecret(token), p_code_hash: hashPrivacyDownloadSecret(code.trim()),
    });
    if (error || !data || typeof data.body !== 'string' || typeof data.reference !== 'string'
      || !/^\d{1,19}$/.test(data.reference)) return unavailable();
    headers.set('Content-Disposition', `attachment; filename="runa-datenschutzbericht-${data.reference}.txt"`);
    return new Response(data.body, { headers });
  } catch {
    return unavailable();
  }
}

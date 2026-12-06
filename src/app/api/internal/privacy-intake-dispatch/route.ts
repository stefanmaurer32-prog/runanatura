import { dispatchPrivacyIntake, intakeDispatchAuthorized, intakeDispatchConfiguration } from '../../../../lib/privacy-intake-dispatch';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const config = intakeDispatchConfiguration(process.env);
  if (!config || !intakeDispatchAuthorized(request.headers.get('authorization'), config.secret)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const result = await dispatchPrivacyIntake(config);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Dispatch unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

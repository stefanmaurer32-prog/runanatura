import 'server-only';

import type { requireAdminSectionUser } from './admin-section-user';
import { loadEmailPlaceholders } from './email-placeholder-data';
import { emailPlaceholderRenderer } from './email-placeholders';
import { blankDraft, emailDraftIssues, renderEmailDraft, type EmailTemplate } from './email-template';
import { brevoTransactionalUrl, composeTransactionalEmail, createBrevoSandboxTransport, type TransportResult } from './transactional-email-transport';

type Database = Awaited<ReturnType<typeof requireAdminSectionUser>>['supabase'];
export type ProbeScenario = 'accepted' | 'throttled' | 'rejected' | 'timeout';
export type ProbeVersion = 'draft' | 'released';
export type ProbeResult =
  | { kind: 'issues'; issues: string[] }
  | { kind: 'transport'; version: ProbeVersion; subject: string; result: TransportResult; logged: boolean };
export type ProbeRun = {
  id: string; version: ProbeVersion; scenario: ProbeScenario; result_code: TransportResult['code'];
  http_status: number | null; created_at: string;
};

const exampleOrigin = 'https://runa-natura.example.invalid';
const probeKey = 'local-transport-probe';
const senderEmail = 'absender@example.invalid';
const recipientEmail = 'empfang@example.invalid';

export async function readProbeTemplate(supabase: Database, id: string) {
  const { data, error } = await supabase.from('runa_email_templates')
    .select('id,segment,event_key,purpose,draft,released,revision,trashed_at').eq('id', id)
    .eq('purpose', 'transactional').is('trashed_at', null).maybeSingle();
  if (error) throw error;
  return data as EmailTemplate | null;
}

export async function readProbeHistory(supabase: Database, id: string) {
  const { data, error } = await supabase.from('runa_email_transport_probe_runs')
    .select('id,version,scenario,result_code,http_status,created_at').eq('template_id', id)
    .order('created_at', { ascending: false }).order('id').limit(10);
  if (error) throw error;
  return (data ?? []) as ProbeRun[];
}

type LogFilters = {
  page: number;
  templateId?: string;
  result?: ProbeRun['result_code'];
  version?: ProbeVersion;
  since?: string;
};

type LogRun = ProbeRun & { template_id: string; retry_after: number | null };
type LogTemplate = { id: string; title: string | null; trashed_at: string | null };

export async function readProbeLog(supabase: Database, filters: LogFilters) {
  const pageSize = 20;
  const start = (filters.page - 1) * pageSize;
  const query = supabase.from('runa_email_transport_probe_runs')
    .select('id,template_id,version,scenario,result_code,http_status,retry_after,created_at');
  if (filters.templateId) query.eq('template_id', filters.templateId);
  if (filters.result) query.eq('result_code', filters.result);
  if (filters.version) query.eq('version', filters.version);
  if (filters.since) query.gte('created_at', filters.since);

  const { data, error } = await query.order('created_at', { ascending: false }).order('id')
    .range(start, start + pageSize);
  if (error && error.code !== 'PGRST103') throw error;
  const matches = (data ?? []) as LogRun[];
  const runs = matches.slice(0, pageSize);
  const ids = new Set(runs.map(run => run.template_id));
  if (filters.templateId) ids.add(filters.templateId);
  const templates = new Map<string, LogTemplate>();
  if (ids.size > 0) {
    const { data: rows, error: templateError } = await supabase.from('runa_email_templates')
      .select('id,title:draft->>title,trashed_at').in('id', [...ids]);
    if (templateError) throw templateError;
    for (const row of rows ?? []) templates.set(row.id, row as unknown as LogTemplate);
  }
  return { runs, templates, hasNext: matches.length > pageSize };
}

export async function runEmailTransportProbe(supabase: Database, id: string, version: ProbeVersion, scenario: ProbeScenario): Promise<ProbeResult> {
  const [template, placeholders] = await Promise.all([readProbeTemplate(supabase, id), loadEmailPlaceholders(supabase)]);
  const selected = template?.[version];
  if (!template || !selected) return { kind: 'issues', issues: ['Die gewählte transaktionale Vorlage oder Fassung ist nicht verfügbar.'] };
  const draft = { ...blankDraft, ...selected };
  const content = renderEmailDraft(draft, emailPlaceholderRenderer(placeholders, template.segment, 'release-check'));
  const issues = emailDraftIssues(draft, content);
  if (issues.length) return { kind: 'issues', issues };

  const mail = composeTransactionalEmail(draft, content, {
    sender: { email: senderEmail, name: draft.senderName },
    recipient: { email: recipientEmail, name: 'Runa Natura Test' },
    replyTo: draft.replyTo ? { email: senderEmail } : undefined
  }, exampleOrigin);

  // This request handler stays inside the application and never calls fetch.
  const transport = createBrevoSandboxTransport(async (url, options) => {
    const headers = new Headers(options.headers);
    const payload = typeof options.body === 'string' ? JSON.parse(options.body) : null;
    if (url !== brevoTransactionalUrl || options.method !== 'POST' || headers.get('api-key') !== probeKey ||
      headers.get('Content-Type') !== 'application/json' || payload?.headers?.['X-Sib-Sandbox'] !== 'drop' ||
      payload?.sender?.email !== senderEmail || payload?.to?.length !== 1 || payload?.to?.[0]?.email !== recipientEmail ||
      !payload?.subject || !payload?.textContent || !payload?.htmlContent) return new Response(null, { status: 400 });

    if (scenario === 'timeout') throw new DOMException('Simulated provider timeout', 'TimeoutError');
    if (scenario === 'throttled') return new Response(null, { status: 429, headers: { 'Retry-After': '30' } });
    if (scenario === 'rejected') return new Response(null, { status: 400 });
    return Response.json({ messageId: 'local-transport-probe' }, { status: 201 });
  }, probeKey);
  const result = await transport(mail);
  const { error } = await supabase.from('runa_email_transport_probe_runs').insert({
    template_id: template.id, template_revision: template.revision, version, scenario,
    result_code: result.code, http_status: result.httpStatus, retry_after: result.code === 'throttled' ? result.retryAfter : null
  });
  return { kind: 'transport', version, subject: mail.subject, result, logged: !error };
}

import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';
import { emailPlaceholderRenderer, type EmailPlaceholder } from './email-placeholders';
import { blankDraft, emailDraftIssues, renderEmailDraft, type EmailDraft } from './email-template';
import { privacyIntakeMessage } from './privacy-intake-message';
import { sitemapOrigin } from './site-sitemap';
import { createAdminClient } from './supabase/admin';
import { composeTransactionalEmail, createBrevoTransactionalTransport, type TransportResult } from './transactional-email-transport';

const intakeEvents = ['privacy_intake_customer', 'privacy_intake_admin'] as const;
type EventKey = typeof intakeEvents[number];
type DeliveryConfig = {
  templates: { eventKey: EventKey; draft: Partial<EmailDraft> | null }[];
  placeholders: EmailPlaceholder[];
};
type DeliveryClaim = { caseId: string; attemptId: string; eventKey: EventKey; reference: string; recipient: string | null };
type DispatchResult = TransportResult | { code: 'blocked'; httpStatus: null };

function usableMailbox(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function intakeDispatchConfiguration(environment: NodeJS.ProcessEnv) {
  const secret = environment.RUNA_PRIVACY_INTAKE_WORKER_SECRET;
  const start = environment.RUNA_PRIVACY_INTAKE_START_UTC;
  const sender = environment.RUNA_PRIVACY_INTAKE_SENDER;
  const admin = environment.RUNA_PRIVACY_INTAKE_ADMIN;
  const apiKey = environment.RUNA_PRIVACY_INTAKE_BREVO_KEY;
  const origin = sitemapOrigin(environment.RUNA_SEO_SITE_URL);
  if (environment.RUNA_PRIVACY_INTAKE_SEND !== 'true' || !secret || secret.length < 32 || !apiKey
    || !usableMailbox(sender) || !usableMailbox(admin) || !origin || !start
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(start)) return null;
  const startsAt = new Date(start);
  if (!Number.isFinite(startsAt.getTime()) || startsAt.toISOString() !== start.replace('Z', '.000Z')) return null;
  return { secret, start, sender, admin, apiKey, origin };
}

export function intakeDispatchAuthorized(header: string | null, secret: string) {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(header ?? ''), hash(`Bearer ${secret}`));
}

function publishedIntakeTemplates(config: DeliveryConfig) {
  return new Map(intakeEvents.flatMap(event => {
    const matches = config.templates.filter(template => template.eventKey === event);
    const released = matches.length === 1 ? matches[0].draft : null;
    return released && typeof released.subject === 'string' && typeof released.body === 'string'
      ? [[event, { ...blankDraft, ...released }] as const] : [];
  }));
}

export async function dispatchPrivacyIntake(config: NonNullable<ReturnType<typeof intakeDispatchConfiguration>>) {
  const db = createAdminClient();
  const { data, error } = await db.rpc('runa_privacy_intake_delivery_templates');
  if (error || !data) throw new Error('Could not load intake templates');
  const { templates, placeholders } = data as DeliveryConfig;
  const published = publishedIntakeTemplates({ templates, placeholders });
  if (!published.size) return { attempted: 0 };
  const render = emailPlaceholderRenderer(placeholders, 'eigene', 'delivery');
  const send = createBrevoTransactionalTransport(fetch, config.apiKey);
  let attempted = 0;
  for (let index = 0; index < 5; index += 1) {
    const { data: claimData, error: claimError } = await db.rpc('runa_claim_privacy_intake_delivery', {
      p_since: config.start, p_events: [...published.keys()],
    });
    if (claimError) throw new Error('Could not claim intake delivery');
    if (!claimData) break;
    const claim = claimData as DeliveryClaim;
    const draft = published.get(claim.eventKey);
    const recipient = claim.eventKey === 'privacy_intake_admin' ? config.admin : claim.recipient;
    let result: DispatchResult = { code: 'blocked', httpStatus: null };
    if (draft && usableMailbox(recipient) && /^\d+$/.test(claim.reference)) {
      const rendered = renderEmailDraft(draft, render);
      if (!emailDraftIssues(draft, rendered).length) {
        const message = privacyIntakeMessage(rendered.subject.text, rendered.body.text, claim.reference);
        const mail = composeTransactionalEmail(draft, {
          ...rendered,
          subject: { ...rendered.subject, text: message.subject },
          body: { ...rendered.body, text: message.body },
        }, {
          sender: { email: config.sender, name: draft.senderName },
          recipient: { email: recipient },
          replyTo: usableMailbox(draft.replyTo) ? { email: draft.replyTo } : undefined,
        }, config.origin);
        result = await send(mail);
      }
    }
    const { data: finished, error: finishError } = await db.rpc('runa_finish_privacy_intake_delivery', {
      p_case: claim.caseId, p_event: claim.eventKey, p_attempt: claim.attemptId,
      p_result: result.code, p_http: result.httpStatus,
      p_retry_seconds: result.code === 'throttled' ? Math.min(86400, Math.max(60, result.retryAfter ?? 300)) : null,
    });
    if (finishError || !finished) throw new Error('Could not record intake delivery result');
    attempted += 1;
    if (result.code === 'throttled' || result.code === 'uncertain') break;
  }
  return { attempted };
}

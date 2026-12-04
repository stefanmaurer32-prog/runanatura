'use server';

import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { readBookingEmailPreview, readMemberEmailPreview, readOrderEmailPreview } from '../../../../lib/email-preview-data';
import type { EmailRuleMessage } from '../../../../lib/email-rule-preview';
import { classifyEmailTest, emailTestQueuePath, readEmailTestContext, type EmailTestContext, type EmailTestResult } from '../../../../lib/email-test-queue';
import { readMemberEmail } from '../../../../lib/runa-registration';
import { readSessionChangeEmailContexts, readSessionChangeRuleMessages } from '../../../../lib/session-change-email';

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

function finish(status: string, id?: string, bookingId?: string, sessionChange?: boolean): never {
  const search = new URLSearchParams({ meldung: status });
  if (isLessonId(bookingId)) search.set('buchung', bookingId);
  if (sessionChange) search.set('terminwechsel', '1');
  redirect(`${emailTestQueuePath}?${search}${id ? '#test-' + id : ''}`);
}

function outcome(message: EmailRuleMessage | undefined, recipient: string | null, testBooking = false) {
  return {
    result_code: message ? classifyEmailTest(message, Boolean(readMemberEmail(recipient)), testBooking) : 'rule_unavailable' as const,
    due_at: message?.dueAt ?? null
  };
}

async function evaluateTest(admin: Admin, { kind, contextId, packageId }: EmailTestContext, ruleId: string): Promise<{
  result_code: EmailTestResult; due_at: string | null;
}> {
  if (kind === 'booking') {
    const preview = await readBookingEmailPreview(admin, contextId, ruleId);
    if (preview?.attendanceError) throw new Error('Attendance unavailable');
    if (preview) return outcome(preview.messages[0], preview.booking.email, preview.booking.is_test_booking);
  } else if (kind === 'order') {
    const preview = await readOrderEmailPreview(admin, contextId, ruleId);
    if (preview?.profileUnavailable) throw new Error('Customer profile unavailable');
    if (preview) return outcome(preview.messages[0], preview.order.customer_email);
  } else if (kind === 'session_change') {
    const rows = await readSessionChangeEmailContexts(admin.supabase, null, contextId);
    const preview = (await readSessionChangeRuleMessages(admin.supabase, rows, ruleId)).entries[0];
    if (preview) return outcome(preview.messages[0], preview.row.email, preview.row.is_test_booking);
  } else {
    const preview = await readMemberEmailPreview(admin, contextId, packageId ?? undefined, ruleId);
    if (preview) return outcome(preview.messages[0], preview.account.email);
  }
  return { result_code: 'source_unavailable', due_at: null };
}

export async function recordEmailTest(context: EmailTestContext, ruleId: string, _form: FormData) {
  const admin = await requireAdminSectionUser();
  const verified = readEmailTestContext(context?.kind, context?.contextId, context?.packageId);
  if (!verified || !isLessonId(ruleId)) finish('ungueltig');
  const sessionChange = verified.kind === 'session_change';
  const checkedAt = new Date().toISOString();
  const result = await evaluateTest(admin, verified, ruleId).catch(() => null);
  if (!result) finish('fehler', undefined, undefined, sessionChange);
  if (result.result_code === 'source_unavailable' || result.result_code === 'rule_unavailable') finish('nichtverfuegbar', undefined, undefined, sessionChange);
  const { data, error } = await admin.supabase.rpc('runa_record_email_test', {
    p_kind: verified.kind, p_context: verified.contextId, p_package: verified.packageId,
    p_rule: ruleId, p_result: result.result_code, p_due: result.due_at, p_checked: checkedAt
  });
  if (error || !isLessonId(data)) finish('fehler', undefined, undefined, sessionChange);
  finish('gespeichert', data, undefined, sessionChange);
}

export async function checkSessionChangeEmailTests(sessionId: string, page: number, _form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(sessionId) || !Number.isInteger(page) || page < 1 || page > 9999) finish('ungueltig', undefined, undefined, true);
  const checkedAt = new Date().toISOString();
  const rows = await readSessionChangeEmailContexts(supabase, sessionId, null, (page - 1) * 24).catch(() => null);
  if (!rows) finish('fehler', undefined, undefined, true);
  if (!rows.length) finish('nichtverfuegbar', undefined, undefined, true);
  const preview = await readSessionChangeRuleMessages(supabase, rows).catch(() => null);
  if (!preview) finish('fehler', undefined, undefined, true);
  if (preview.truncated) finish('zuvieleregeln', undefined, undefined, true);
  const checks = preview.entries.flatMap(({ row, messages }) => messages.map(message => ({
    response_id: row.id, rule_id: message.rule.id, ...outcome(message, row.email, row.is_test_booking)
  })));
  const { error } = await supabase.rpc('runa_record_session_change_email_tests', {
    p_responses: rows.map(row => row.id), p_checks: checks, p_checked: checkedAt
  });
  finish(error ? 'fehler' : checks.length ? 'terminwechselgeprueft' : 'terminwechselkeineregeln', undefined, undefined, true);
}

export async function checkBookingEmailTests(bookingId: string, _form: FormData) {
  const admin = await requireAdminSectionUser();
  if (!isLessonId(bookingId)) finish('ungueltig');
  const checkedAt = new Date().toISOString();
  const result = await readBookingEmailPreview(admin, bookingId).then(preview => ({ preview })).catch(() => null);
  if (!result || result.preview?.attendanceError) finish('fehler', undefined, bookingId);
  const { preview } = result;
  if (preview?.truncated) finish('zuvieleregeln', undefined, bookingId);
  const checks = preview?.messages.map(message => ({
    rule_id: message.rule.id,
    ...outcome(message, preview.booking.email, preview.booking.is_test_booking)
  })) ?? [];
  const { error } = await admin.supabase.rpc('runa_record_booking_email_tests', {
    p_booking: bookingId, p_source_available: Boolean(preview), p_checks: checks, p_checked: checkedAt
  });
  finish(error ? 'fehler' : 'sammelpruefung', undefined, bookingId);
}

export async function recheckEmailTest(id: string, bookingId: string | undefined, sessionChange: boolean, _form: FormData) {
  const admin = await requireAdminSectionUser();
  if (!isLessonId(id)) finish('ungueltig');
  const queue = admin.supabase.from('runa_email_test_queue');
  const { data, error } = await queue.select('context_kind,context_id,package_id,rule_id,checked_at').eq('id', id).maybeSingle();
  if (error) finish('fehler', id, bookingId, sessionChange);
  if (!data) finish('nichtverfuegbar', undefined, bookingId, sessionChange);
  const context = readEmailTestContext(data.context_kind, data.context_id, data.package_id);
  if (!context) finish('ungueltig', undefined, bookingId, sessionChange);
  const checkedAt = new Date().toISOString();
  const result = await evaluateTest(admin, context, data.rule_id).catch(() => null);
  if (!result) finish('fehler', id, bookingId, sessionChange);
  const saved = await queue.update({ ...result, checked_at: checkedAt })
    .eq('id', id).eq('checked_at', data.checked_at).select('id').maybeSingle();
  if (saved.error) finish('fehler', id, bookingId, sessionChange);
  if (!saved.data) finish('konflikt', id, bookingId, sessionChange);
  finish('geprueft', id, bookingId, sessionChange);
}

export async function removeEmailTest(id: string, bookingId: string | undefined, sessionChange: boolean, _form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) finish('ungueltig');
  const { error } = await supabase.from('runa_email_test_queue').delete().eq('id', id);
  finish(error ? 'fehler' : 'entfernt', error ? id : undefined, bookingId, sessionChange);
}

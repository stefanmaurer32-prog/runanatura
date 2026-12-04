'use server';

import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { isLessonId } from '../../../../lib/course-curriculum';
import { readBookingEmailPreview, readMemberEmailPreview, readOrderEmailPreview } from '../../../../lib/email-preview-data';
import type { EmailRuleMessage } from '../../../../lib/email-rule-preview';
import { classifyEmailTest, emailTestQueuePath, readEmailTestContext, type EmailTestContext, type EmailTestResult } from '../../../../lib/email-test-queue';
import { readMemberEmail } from '../../../../lib/runa-registration';

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;

function finish(status: string, id?: string, bookingId?: string): never {
  const search = new URLSearchParams({ meldung: status });
  if (isLessonId(bookingId)) search.set('buchung', bookingId);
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
  const checkedAt = new Date().toISOString();
  const result = await evaluateTest(admin, verified, ruleId).catch(() => null);
  if (!result) finish('fehler');
  if (result.result_code === 'source_unavailable' || result.result_code === 'rule_unavailable') finish('nichtverfuegbar');
  const { data, error } = await admin.supabase.rpc('runa_record_email_test', {
    p_kind: verified.kind, p_context: verified.contextId, p_package: verified.packageId,
    p_rule: ruleId, p_result: result.result_code, p_due: result.due_at, p_checked: checkedAt
  });
  if (error || !isLessonId(data)) finish('fehler');
  finish('gespeichert', data);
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

export async function recheckEmailTest(id: string, bookingId: string | undefined, _form: FormData) {
  const admin = await requireAdminSectionUser();
  if (!isLessonId(id)) finish('ungueltig');
  const queue = admin.supabase.from('runa_email_test_queue');
  const { data, error } = await queue.select('context_kind,context_id,package_id,rule_id,checked_at').eq('id', id).maybeSingle();
  if (error) finish('fehler', id, bookingId);
  if (!data) finish('nichtverfuegbar', undefined, bookingId);
  const context = readEmailTestContext(data.context_kind, data.context_id, data.package_id);
  if (!context) finish('ungueltig', undefined, bookingId);
  const checkedAt = new Date().toISOString();
  const result = await evaluateTest(admin, context, data.rule_id).catch(() => null);
  if (!result) finish('fehler', id, bookingId);
  const saved = await queue.update({ ...result, checked_at: checkedAt })
    .eq('id', id).eq('checked_at', data.checked_at).select('id').maybeSingle();
  if (saved.error) finish('fehler', id, bookingId);
  if (!saved.data) finish('konflikt', id, bookingId);
  finish('geprueft', id, bookingId);
}

export async function removeEmailTest(id: string, bookingId: string | undefined, _form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  if (!isLessonId(id)) finish('ungueltig');
  const { error } = await supabase.from('runa_email_test_queue').delete().eq('id', id);
  finish(error ? 'fehler' : 'entfernt', error ? id : undefined, bookingId);
}

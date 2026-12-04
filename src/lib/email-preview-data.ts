import 'server-only';

import type { requireAdminSectionUser } from './admin-section-user';
import { canPreviewCourseCancellation, cancellationTemplates, courseCancellationPaymentInfo } from './course-cancellation';
import { bookingEmailEvents, bookingEmailTiming, bookingEmailValues, type BookingEmailRule } from './email-booking-preview';
import { memberEmailTiming, memberEmailValues, type EmailPreviewAccount, type EmailPreviewMembership, type MemberEmailRule } from './email-member-preview';
import { orderEmailTiming, orderEmailValues, type OrderEmailRule } from './email-order-preview';
import { loadEmailPlaceholders, loadEmailRuleContent } from './email-placeholder-data';
import { previewRuleMessage } from './email-rule-preview';
import { membershipEmailEvents, orderEmailEvents } from './email-schedule';
import type { EmailTemplate } from './email-template';
import type { DigitalOrder } from './runa-digital-orders';

type Admin = Awaited<ReturnType<typeof requireAdminSectionUser>>;
type Database = Admin['supabase'];
type OrderRecord = Pick<DigitalOrder, 'id' | 'item_title' | 'item_kind' | 'price_rappen' | 'billing_period' | 'customer_email' | 'state' | 'requested_at'>
  & { resolved_at: string | null; user_id: string | null };

async function readPreviewBooking(supabase: Database, bookingId: string) {
  const bookingResult = await supabase.from('bookings')
    .select('id,booking_number,offer_id,session_id,first_name,last_name,email,status,is_test_booking,reservation_expires_at,total_price,currency,payment_status')
    .eq('id', bookingId).maybeSingle();
  if (bookingResult.error) throw bookingResult.error;
  return bookingResult.data;
}

async function readBookingPreviewDetails(supabase: Database, booking: { offer_id: string; session_id: string }) {
  const [session, offer] = await Promise.all([
    supabase.from('offer_sessions').select('id,starts_at,ends_at,location,status')
      .eq('id', booking.session_id).eq('offer_id', booking.offer_id).maybeSingle(),
    supabase.from('offers').select('title,location,requirements').eq('id', booking.offer_id).maybeSingle()
  ]);
  if (session.error || offer.error) throw session.error ?? offer.error;
  return session.data && offer.data ? { session: session.data, offer: offer.data } : null;
}

export async function readBookingEmailPreview({ supabase }: Admin, bookingId: string, ruleId?: string) {
  const booking = await readPreviewBooking(supabase, bookingId);
  if (!booking) return null;
  const rulesQuery = supabase.from('runa_email_schedule_rules')
      .select('id,title,template_id,offer_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
      .in('trigger_event', [...bookingEmailEvents]).or(`offer_id.is.null,offer_id.eq.${booking.offer_id}`)
      .order('title').order('id').limit(100);
  if (ruleId) rulesQuery.eq('id', ruleId);
  const [details, rulesResult] = await Promise.all([readBookingPreviewDetails(supabase, booking), rulesQuery]);
  if (rulesResult.error) throw rulesResult.error;
  if (!details) return null;
  const { session, offer } = details;
  const rules = (rulesResult.data ?? []) as BookingEmailRule[];
  if (rules.length === 0) return { booking, session, offer, messages: [], truncated: false, attendanceError: false };

  const [{ templates, placeholders }, attendance] = await Promise.all([
    loadEmailRuleContent(supabase, rules.map(rule => rule.template_id)),
    rules.some(rule => rule.trigger_event === 'course_end') && !booking.is_test_booking
      ? supabase.rpc('runa_workshop_attendance_for_admin', { p_booking_ids: [bookingId] })
      : null
  ]);
  const attended = !attendance?.error && Array.isArray(attendance?.data)
    && attendance.data.some(row => row.booking_id === bookingId && row.confirmed === true);
  const now = Date.now();
  const values = bookingEmailValues(booking, session, offer);
  const messages = rules.map(rule => ({
    rule, ...bookingEmailTiming(rule, booking, session, attended, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return {
    booking, session, offer, messages, truncated: (rulesResult.count ?? rules.length) > rules.length,
    attendanceError: Boolean(attendance?.error)
  };
}

export async function readBookingCancellationEmailPreview({ supabase }: Admin, bookingId: string) {
  const booking = await readPreviewBooking(supabase, bookingId);
  if (!booking) return null;
  const details = await readBookingPreviewDetails(supabase, booking);
  if (!details || !canPreviewCourseCancellation(details.session.status, booking.status, booking.is_test_booking)) return null;

  const [templateResult, placeholders] = await Promise.all([
    supabase.from('runa_email_templates')
      .select('id,segment,event_key,purpose,draft,released,revision,trashed_at')
      .in('event_key', Object.keys(cancellationTemplates)).eq('segment', 'kurse').eq('purpose', 'transactional')
      .is('trashed_at', null).order('event_key').order('id'),
    loadEmailPlaceholders(supabase)
  ]);
  if (templateResult.error) throw templateResult.error;
  const values = {
    ...bookingEmailValues(booking, details.session, details.offer),
    rueckerstattungsinformationen: courseCancellationPaymentInfo(booking.payment_status)
  };
  const messages = (templateResult.data as EmailTemplate[]).map(template => ({
    id: template.id, event: template.event_key as keyof typeof cancellationTemplates,
    ...previewRuleMessage(template, placeholders, values)
  }));
  return { booking, ...details, messages };
}

export async function readOrderEmailPreview({ supabase }: Admin, id: string, ruleId?: string) {
  const result = await supabase.from('runa_digital_orders')
    .select('id,user_id,item_title,item_kind,price_rappen,billing_period,customer_email,state,requested_at,resolved_at')
    .eq('id', id).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) return null;
  const order = result.data as OrderRecord;
  const rulesQuery = supabase.from('runa_email_schedule_rules')
    .select('id,title,template_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
    .in('trigger_event', [...orderEmailEvents]).is('offer_id', null).order('title').order('id').limit(100);
  if (ruleId) rulesQuery.eq('id', ruleId);
  const rulesResult = await rulesQuery;
  if (rulesResult.error) throw rulesResult.error;
  const rules = (rulesResult.data ?? []) as OrderEmailRule[];
  if (rules.length === 0) return { order, messages: [], truncated: false, profileUnavailable: false };

  const [{ templates, placeholders }, customer] = await Promise.all([
    loadEmailRuleContent(supabase, rules.map(rule => rule.template_id)),
    order.user_id ? supabase.from('profiles').select('first_name,last_name').eq('id', order.user_id).maybeSingle() : null
  ]);
  const values = orderEmailValues(order, customer?.data ?? null);
  const now = Date.now();
  const messages = rules.map(rule => ({
    rule, ...orderEmailTiming(rule, order, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return { order, messages, truncated: (rulesResult.count ?? rules.length) > rules.length, profileUnavailable: Boolean(customer?.error) };
}

export async function readMemberEmailPreview({ supabase }: Admin, id: string, packageId?: string, ruleId?: string) {
  const [accountResult, assignmentResult, packageResult] = await Promise.all([
    supabase.rpc('runa_email_preview_member', { p_user: id, p_email: null }),
    packageId ? supabase.from('runa_membership_assignments').select('starts_at,expires_at,revoked_at')
      .eq('user_id', id).eq('package_id', packageId).maybeSingle() : null,
    packageId ? supabase.from('runa_membership_packages').select('name').eq('id', packageId).maybeSingle() : null
  ]);
  const error = accountResult.error ?? assignmentResult?.error ?? packageResult?.error;
  if (error) throw error;
  const account = accountResult.data?.[0] as EmailPreviewAccount | undefined;
  const membership: EmailPreviewMembership | null = assignmentResult?.data && packageResult?.data
    ? { ...assignmentResult.data, name: packageResult.data.name } : null;
  if (!account || (packageId && !membership)) return null;

  const events = membership ? [...membershipEmailEvents] : ['member_confirmed'];
  const rulesQuery = supabase.from('runa_email_schedule_rules')
    .select('id,title,template_id,trigger_event,offset_amount,offset_unit', { count: 'exact' })
    .in('trigger_event', events).is('offer_id', null).order('title').order('id').limit(100);
  if (ruleId) rulesQuery.eq('id', ruleId);
  const rulesResult = await rulesQuery;
  if (rulesResult.error) throw rulesResult.error;
  const rules = (rulesResult.data ?? []) as MemberEmailRule[];
  if (rules.length === 0) return { account, membership, messages: [], truncated: false };

  const { templates, placeholders } = await loadEmailRuleContent(supabase, rules.map(rule => rule.template_id));
  const values = memberEmailValues(account, membership);
  const now = Date.now();
  const messages = rules.map(rule => ({
    rule, ...memberEmailTiming(rule, account, membership, now),
    ...previewRuleMessage(templates.get(rule.template_id), placeholders, values)
  }));
  return { account, membership, messages, truncated: (rulesResult.count ?? rules.length) > rules.length };
}

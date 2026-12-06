'use server';

import { privacyReportRequest } from '../../../../lib/privacy-report-request';
import { privacyReportRatings } from '../../../../lib/privacy-report-ratings';
import { privacyReportProfile } from '../../../../lib/privacy-report-profile';
import { privacyReportRegistration } from '../../../../lib/privacy-report-registration';
import { privacyReportWorkbook } from '../../../../lib/privacy-report-workbook';
import { privacyReportAchievements } from '../../../../lib/privacy-report-achievements';
import { privacyReportForum } from '../../../../lib/privacy-report-forum';
import { privacyReportDevelopment } from '../../../../lib/privacy-report-development';
import { privacyReportJournal } from '../../../../lib/privacy-report-journal';
import { privacyReportCompass } from '../../../../lib/privacy-report-compass';
import { privacyReportPlaylists } from '../../../../lib/privacy-report-playlists';
import { privacyReportMeditationCompletions } from '../../../../lib/privacy-report-meditation-completions';
import { privacyReportAudio } from '../../../../lib/privacy-report-audio';
import { privacyReportLessonNotes } from '../../../../lib/privacy-report-lesson-notes';
import { privacyReportLessons } from '../../../../lib/privacy-report-lessons';
import { privacyReportMemberships } from '../../../../lib/privacy-report-memberships';
import { privacyReportOrders } from '../../../../lib/privacy-report-orders';
import { privacyReportBookings } from '../../../../lib/privacy-report-bookings';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { channels, field, identityMethods, kinds, path, privacyIntakeChannel, privacyReturnContext, readPrivacyReference, statuses, validDate, validId } from './fields';

function finish(message: string, id?: string): never {
  const query = new URLSearchParams({ meldung: message });
  if (id) query.set('fall', id);
  redirect(`${path}?${query}`);
}

export async function confirmPrivacyFactor(form: FormData) {
  const { supabase } = await requireAdminSectionUser();
  const params = privacyReturnContext({
    fall: field(form, 'fall'), ansicht: field(form, 'ansicht'),
    seite: field(form, 'seite'), notizen: field(form, 'notizen'),
  });
  const invalidCode = () => {
    params.set('meldung', 'code');
    redirect(`${path}?${params}`);
  };
  const code = field(form, 'code');
  if (!/^[0-9]{6}$/.test(code)) invalidCode();
  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp.find(item => item.status === 'verified');
  if (!factor) return invalidCode();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) invalidCode();
  redirect(params.size ? `${path}?${params}` : path);
}

async function requirePrivacyClient() {
  const { supabase } = await requireAdminSectionUser();
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel !== 'aal2') finish('mfa');
  return supabase;
}

export async function createPrivacyCase(form: FormData) {
  const supabase = await requirePrivacyClient();
  const request_kind = field(form, 'request_kind');
  const intake_channel = field(form, 'intake_channel');
  const first_name = field(form, 'first_name');
  const last_name = field(form, 'last_name');
  const contact_address = field(form, 'contact_address');
  const contact_email = field(form, 'contact_email');
  const request_message = field(form, 'request_message');
  const received_on = field(form, 'received_on');
  const due_on = field(form, 'due_on');

  if (!Object.hasOwn(kinds, request_kind) || !Object.hasOwn(channels, intake_channel)
    || !first_name || first_name.length > 120 || !last_name || last_name.length > 120
    || contact_email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(contact_email)
    || contact_address.length > 500 || request_message.length > 1500
    || !validDate(received_on) || !validDate(due_on) || due_on < received_on) finish('eingaben');

  const { data, error } = await supabase.from('runa_privacy_cases')
    .insert({ request_kind, intake_channel, first_name, last_name, contact_email, contact_address: contact_address || null,
      request_message: request_message || null, received_on, due_on })
    .select('id').single();
  if (error || !data) finish('speicherfehler');
  finish('erfasst', data.id);
}

export async function updatePrivacyPostalAddress(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const revision = field(form, 'contact_address_revision');
  const rawAddress = form.get('contact_address');
  if (!validId(id)) finish('anschrift-fehler');
  if (!/^\d{1,10}$/.test(revision) || Number(revision) > 2147483647
    || typeof rawAddress !== 'string' || rawAddress.trim().length > 500) finish('anschrift-fehler', id);

  const { data, error } = await supabase.from('runa_privacy_cases')
    .update({ contact_address: rawAddress.trim() || null })
    .eq('id', id).eq('contact_address_revision', Number(revision)).neq('status', 'closed')
    .select('id').maybeSingle();
  if (error || !data) finish('anschrift-fehler', id);
  finish('anschrift-gespeichert', id);
}

export async function updatePrivacyCase(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const status = field(form, 'status');
  const due_on = field(form, 'due_on');
  const previousStatus = field(form, 'previous_status');
  const previousDueOn = field(form, 'previous_due_on');
  if (!validId(id)) finish('eingaben');
  if (!Object.hasOwn(statuses, status) || !validDate(due_on)
    || !Object.hasOwn(statuses, previousStatus) || !validDate(previousDueOn)) finish('eingaben', id);

  const { data, error } = await supabase.from('runa_privacy_cases')
    .update({ status, due_on }).eq('id', id).eq('status', previousStatus).eq('due_on', previousDueOn)
    .lte('received_on', due_on).select('id').maybeSingle();
  if (error || !data) finish('speicherfehler', id);
  finish('gespeichert', id);
}

export async function savePrivacyIdentityReview(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const method = field(form, 'identity_method');
  const previous = field(form, 'previous_identity_method');
  if (!validId(id)) finish('eingaben');
  if ((method && !Object.hasOwn(identityMethods, method))
    || (previous && !Object.hasOwn(identityMethods, previous))) finish('eingaben', id);

  const update = supabase.from('runa_privacy_cases')
    .update({ identity_method: method || null }).eq('id', id);
  const { data, error } = await (previous ? update.eq('identity_method', previous) : update.is('identity_method', null))
    .select('id').maybeSingle();
  if (error || !data) finish('speicherfehler', id);
  finish('identitaet', id);
}

export async function saveClosureReview(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const decision = field(form, 'decision');
  const rationale = field(form, 'rationale');
  if (!validId(id)) finish('eingaben');
  if (!['hold', 'ready'].includes(decision) || !rationale || rationale.length > 1000) finish('loeschpruefung-fehler', id);

  const { error } = await supabase.rpc('runa_record_closure_review', {
    p_case: id, p_decision: decision, p_rationale: rationale,
  });
  if (error) finish('loeschpruefung-fehler', id);
  finish('loeschpruefung-gespeichert', id);
}

export async function savePrivacyReportDraft(_state: string, form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const body = field(form, 'body');
  const expected = field(form, 'revision');
  if (!validId(id) || !body || body.length > 24000 || !/^\d{1,9}$/.test(expected)) {
    return 'Prüfe den Berichtstext und die Eingaben.';
  }
  const { error } = await supabase.rpc('runa_save_privacy_report_draft', {
    p_case: id, p_body: body, p_revision: Number(expected),
  });
  if (error) {
    return error.code === '40001' ? 'Der Bericht wurde zwischenzeitlich geändert. Lade den aktuellen Entwurf, bevor du speicherst.'
      : 'Der Berichtsentwurf konnte nicht gespeichert werden.';
  }
  finish('bericht-entwurf', id);
}

export async function approvePrivacyReport(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const revision = field(form, 'revision');
  const identityEvent = field(form, 'identity_event');
  if (!validId(id)) finish('eingaben');
  if (form.get('confirm') !== 'yes' || !/^\d{1,9}$/.test(revision) || !/^\d{1,18}$/.test(identityEvent)) {
    finish('bericht-freigabe-fehler', id);
  }
  const { error } = await supabase.rpc('runa_approve_privacy_report', {
    p_case: id, p_revision: Number(revision), p_identity_event: identityEvent,
  });
  finish(error ? 'bericht-freigabe-fehler' : 'bericht-freigegeben', id);
}

export async function logPrivacyDeadlineNotice(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const previous = field(form, 'previous_due_on');
  const next = field(form, 'new_due_on');
  const sentOn = field(form, 'notice_sent_on');
  if (!validId(id)) finish('eingaben');
  if (field(form, 'confirm') !== 'yes' || !validDate(previous) || !validDate(next) || !validDate(sentOn) || next <= previous) {
    finish('fristmitteilung-fehler', id);
  }

  const { error } = await supabase.rpc('runa_log_privacy_deadline_notice', {
    p_case: id, p_previous_due: previous, p_new_due: next, p_sent_on: sentOn,
  });
  finish(error ? 'fristmitteilung-fehler' : 'fristmitteilung-erfasst', id);
}


export async function loadPrivacyReportSourcePage(caseId: string, source: 'request' | 'profile' | 'bookings' | 'orders' | 'memberships' | 'lessons' | 'lessonNotes' | 'audio' | 'meditationCompletions' | 'playlists' | 'compass' | 'journal' | 'development' | 'forum' | 'achievements' | 'workbook' | 'registration' | 'ratings', offset: number) {
  const sources = {
    request: null,
    profile: { rpc: 'runa_privacy_access_profile', format: (data: unknown) => {
      const text = privacyReportProfile(data);
      return text ? [{ title: 'Profil- und Kontodaten', text }] : [];
    } },
    bookings: { rpc: 'runa_privacy_access_bookings', format: privacyReportBookings },
    orders: { rpc: 'runa_privacy_access_orders', format: privacyReportOrders },
    ratings: { rpc: 'runa_privacy_access_ratings', format: privacyReportRatings },
    registration: { rpc: 'runa_privacy_access_registration', format: privacyReportRegistration },
    workbook: { rpc: 'runa_privacy_access_workbook', format: privacyReportWorkbook },
    achievements: { rpc: 'runa_privacy_access_achievements', format: privacyReportAchievements },
    forum: { rpc: 'runa_privacy_access_forum', format: privacyReportForum },
    development: { rpc: 'runa_privacy_access_development', format: privacyReportDevelopment },
    journal: { rpc: 'runa_privacy_access_journal', format: privacyReportJournal },
    compass: { rpc: 'runa_privacy_access_compass', format: privacyReportCompass },
    playlists: { rpc: 'runa_privacy_access_playlists', format: privacyReportPlaylists },
    meditationCompletions: { rpc: 'runa_privacy_access_meditation_completions', format: privacyReportMeditationCompletions },
    audio: { rpc: 'runa_privacy_access_audio', format: privacyReportAudio },
    lessonNotes: { rpc: 'runa_privacy_access_lesson_notes', format: privacyReportLessonNotes },
    lessons: { rpc: 'runa_privacy_access_lessons', format: privacyReportLessons },
    memberships: { rpc: 'runa_privacy_access_memberships', format: privacyReportMemberships },
  };
  if (!Object.hasOwn(sources, source) || !validId(caseId) || !Number.isSafeInteger(offset) || offset < 0 || offset > 2147483647 || offset % 25 !== 0) {
    return null;
  }

  const supabase = await requirePrivacyClient();
  if (source === 'request') {
    if (offset !== 0) return [];
    const { data, error } = await supabase.from('runa_privacy_cases')
      .select('first_name,last_name,contact_email,contact_address,received_on,intake_channel,request_message')
      .eq('id', caseId).eq('request_kind', 'access').in('status', ['received', 'in_review'])
      .not('identity_method', 'is', null).maybeSingle();
    return error || !data ? null : privacyReportRequest(data, privacyIntakeChannel(data.intake_channel));
  }
  const { rpc, format } = sources[source];
  if (source === 'profile' && offset !== 0) return [];
  const args = source === 'profile' ? { p_case: caseId } : { p_case: caseId, p_offset: offset };
  const { data, error } = await supabase.rpc(rpc, args);
  return error ? null : format(data);
}

export async function savePrivacyCaseNote(_: string, form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const body = field(form, 'body');
  if (!validId(id) || !body || body.length > 2000) return 'Gib eine interne Notiz mit höchstens 2000 Zeichen ein.';
  const { error } = await supabase.rpc('runa_add_privacy_case_note', { p_case: id, p_body: body });
  if (error) return 'Die interne Notiz konnte nicht gespeichert werden. Prüfe, ob der Fall noch offen ist.';
  finish('interne-notiz-erfasst', id);
}


export async function findPrivacyCase(form: FormData) {
  const supabase = await requirePrivacyClient();
  const reference = readPrivacyReference(field(form, 'reference'));
  if (!reference) finish('vorgang-nummer');
  const { data, error } = await supabase.from('runa_privacy_cases')
    .select('id,status').eq('reference', reference).maybeSingle();
  if (error) finish('vorgang-suchfehler');
  if (!data) finish('vorgang-nicht-gefunden');

  const params = new URLSearchParams({ fall: data.id });
  if (data.status === 'closed') params.set('ansicht', 'archiv');
  redirect(`${path}?${params}`);
}

export async function recordPrivacyReportDelivery(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const approval = field(form, 'approval');
  const delivery = field(form, 'delivery');
  const method = field(form, 'method');
  const sentOn = field(form, 'sent_on');
  if (!validId(id)) finish('eingaben');
  if (!/^[1-9]\d{0,18}$/.test(approval) || !validId(delivery) || !validDate(sentOn)
    || !['protected_link', 'encrypted_document'].includes(method) || field(form, 'confirm') !== 'yes') {
    finish('berichtsversand-fehler', id);
  }
  const { error } = await supabase.rpc('runa_record_privacy_report_delivery', {
    p_case: id, p_approval: approval, p_delivery: delivery, p_method: method, p_sent_on: sentOn,
  });
  finish(error ? 'berichtsversand-fehler' : 'berichtsversand-erfasst', id);
}

export async function recordPrivacyReportDeliveryFeedback(form: FormData) {
  const supabase = await requirePrivacyClient();
  const id = field(form, 'id');
  const delivery = field(form, 'delivery');
  const status = field(form, 'delivery_status');
  if (!validId(id)) finish('eingaben');
  if (!validId(delivery) || !['delivered', 'failed'].includes(status)) finish('zustellung-fehler', id);

  const { error } = await supabase.rpc('runa_record_privacy_report_delivery_feedback', {
    p_case: id, p_delivery: delivery, p_status: status,
  });
  finish(error ? 'zustellung-fehler' : 'zustellung-erfasst', id);
}

import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { readCourseDetails, type CourseDetails } from './course-details';

export type PublicLearningOffer = {
  title: string;
  summary: string;
  is_workbook: boolean;
  details: CourseDetails;
};

export const publicLearningCatalogPath = '/lernwerkstatt';

export function publicLearningOfferPath(slug: string) {
  return `/lernwerkstatt/${slug}`;
}

export function learningOfferLogin(slug: string, lessonId?: string) {
  const query = new URLSearchParams({ weiter: 'lernangebot', kurs: slug });
  if (lessonId) query.set('lektion', lessonId);
  return `/mitglieder/anmelden?${query}`;
}

export function publicLearningOfferDetails(details: CourseDetails): CourseDetails {
  const { coverImage, audience, prerequisites, offerHighlights, offerFlow, previewTitle, previewText } = details;
  return { coverImage, audience, prerequisites, offerHighlights, offerFlow, previewTitle, previewText };
}

function createLearningOfferClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase-Konfiguration fehlt.');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) }
  });
}

export async function getPublicLearningOffer(slug: string): Promise<(PublicLearningOffer & { listed: boolean }) | null> {
  const { data, error } = await createLearningOfferClient().rpc('runa_get_public_learning_offer', { p_slug: slug }).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const offer = data as PublicLearningOffer & { listed: boolean };
  return { ...offer, details: publicLearningOfferDetails(readCourseDetails(offer.details) ?? {}) };
}

export async function hasPublicLearningOffers() {
  const { data, error } = await createLearningOfferClient().from('runa_public_learning_offers')
    .select('slug').eq('listed', true).limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

export async function listPublicLearningOffers(workbook?: boolean) {
  const supabase = createLearningOfferClient();
  const items: (PublicLearningOffer & { slug: string })[] = [];
  const size = 200;
  for (let start = 0; ; start += size) {
    let query = supabase.from('runa_public_learning_offers')
      .select('slug,title,summary,is_workbook,details').eq('listed', true);
    if (workbook !== undefined) query = query.eq('is_workbook', workbook);
    const { data, error } = await query.order('title').order('slug').range(start, start + size - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      items.push({ ...row, details: publicLearningOfferDetails(readCourseDetails(row.details) ?? {}) });
    }
    if (!data || data.length < size) return items;
  }
}

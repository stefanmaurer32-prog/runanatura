import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { readCourseDetails, type CourseDetails } from './course-details';

export type PublicLearningOffer = {
  title: string;
  summary: string;
  is_workbook: boolean;
  details: CourseDetails;
};

export function publicLearningOfferPath(slug: string) {
  return `/lernwerkstatt/${slug}`;
}

export function learningOfferLogin(slug: string) {
  return `/mitglieder/anmelden?${new URLSearchParams({ weiter: 'lernangebot', kurs: slug })}`;
}

export function publicLearningOfferDetails(details: CourseDetails): CourseDetails {
  const { coverImage, audience, prerequisites, offerHighlights, offerFlow, previewTitle, previewText } = details;
  return { coverImage, audience, prerequisites, offerHighlights, offerFlow, previewTitle, previewText };
}

export async function getPublicLearningOffer(slug: string): Promise<PublicLearningOffer | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('Supabase-Konfiguration fehlt.');
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) }
  });
  const { data, error } = await supabase.from('runa_public_learning_offers')
    .select('title,summary,is_workbook,details').eq('slug', slug).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, details: publicLearningOfferDetails(readCourseDetails(data.details) ?? {}) };
}

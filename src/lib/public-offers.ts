
import 'server-only';

import { createClient } from '@supabase/supabase-js';


// ============================================
// RUNA NATURA
// ÖFFENTLICHE ANGEBOTSDATEN
// ============================================

export type PublicSession = {

  id: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  max_participants: number;
  price: number;

  booking_state:
    | 'open'
    | 'closed'
    | 'not_open'
    | 'disabled';

};

export type PublicCategory = {

  name: string;
  slug: string;
  icon: string | null;
  sort_order: number;

};

export type PublicOffer = {

  id: string;
  title: string;
  slug: string;
  subtitle: string | null;
  short_description: string | null;
  description: string | null;
  image_url: string | null;
  price: number;
  currency: string;
  duration_minutes: number;
  min_participants: number;
  max_participants: number;
  location: string | null;
  location_type: string;
  booking_enabled: boolean;
  booking_type: string;
  requirements: string | null;
  included_services: string | null;
  what_to_bring: string | null;
  featured: boolean;
  seo_title: string | null;
  seo_description: string | null;
  category: PublicCategory;
  sessions: PublicSession[];

};


// ============================================
// ÖFFENTLICHE ANGEBOTE LADEN
// ============================================

export async function getPublicOffers():
  Promise<PublicOffer[]> {

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {

    throw new Error(
      'Supabase-Konfiguration fehlt.'
    );

  }

  const supabase = createClient(

    url,

    key,

    {

      auth: {
        persistSession: false,
        autoRefreshToken: false
      },

      global: {

        fetch: (input, init) =>

          fetch(input, {

            ...init,

            cache: 'no-store'

          })

      }

    }

  );

  const { data, error } = await supabase

    .rpc('get_public_offers');

  if (error) {

    console.error(
      'Öffentliche Angebote:',
      error.message
    );

    throw new Error(
      'Angebote konnten nicht geladen werden.'
    );

  }

  if (!Array.isArray(data)) {

    throw new Error(
      'Ungültige Angebotsdaten.'
    );

  }

  return data as PublicOffer[];

}


// ============================================
// EINZELNES ANGEBOT LADEN
// ============================================

export async function getPublicOffer(
  slug: string
): Promise<PublicOffer | null> {

  const offers = await getPublicOffers();

  return offers.find(

    offer => offer.slug === slug

  ) || null;

}


// ============================================
// KATEGORIE LADEN
// ============================================

export async function getOffersByCategory(
  slug: string
): Promise<PublicOffer[]> {

  const offers = await getPublicOffers();

  return offers.filter(

    offer => offer.category.slug === slug

  );

}


// ============================================
// PREISE FORMATIEREN
// ============================================

export function formatPrice(
  price: number
): string {

  if (Number(price) === 0) {

    return 'Kostenlos';

  }

  return new Intl.NumberFormat(

    'de-CH',

    {
      style: 'currency',
      currency: 'CHF'
    }

  ).format(Number(price));

}


// ============================================
// SCHWEIZER DATUM
// ============================================

export function formatDate(
  value: string
): string {

  return new Intl.DateTimeFormat(

    'de-CH',

    {
      timeZone: 'Europe/Zurich',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }

  ).format(new Date(value));

}


// ============================================
// SCHWEIZER UHRZEIT
// ============================================

export function formatTime(
  value: string
): string {

  return new Intl.DateTimeFormat(

    'de-CH',

    {
      timeZone: 'Europe/Zurich',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }

  ).format(new Date(value));

}


// ============================================
// DAUER FORMATIEREN
// ============================================

export function formatDuration(
  minutes: number
): string {

  const hours = Math.floor(minutes / 60);

  const remaining = minutes % 60;

  if (hours === 0) {

    return `${remaining} Minuten`;

  }

  if (remaining === 0) {

    return `${hours} ${
      hours === 1 ? 'Stunde' : 'Stunden'
    }`;

  }

  return `${hours} Std. ${remaining} Min.`;

}


// ============================================
// BILDADRESSEN PRÜFEN
// ============================================

export function safeOfferImage(

  value: string | null

): string {

  const fallback = '/images/atelier.png';

  if (!value) return fallback;

  if (

    value !== value.trim() ||

    /[\u0000-\u001f\u007f\\]/.test(value)

  ) {

    return fallback;

  }

  if (

    value.startsWith('/') &&

    !value.startsWith('//')

  ) {

    return value;

  }

  try {

    const url = new URL(value);

    if (

      url.protocol === 'https:' &&

      !url.username &&

      !url.password

    ) {

      return value;

    }

  } catch {

    return fallback;

  }

  return fallback;

}

import 'server-only';

import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';

export const getPublishedCmsSnapshot = cache(async (slug: string) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) }
    });
    const { data, error } = await supabase.from('cms_published_pages')
      .select('snapshot').eq('slug', slug).maybeSingle();
    if (error) {
      console.error('CMS:', error.message);
      return null;
    }
    const snapshot = data?.snapshot;
    return snapshot && Array.isArray(snapshot.sections) ? snapshot : null;
  } catch (error) {
    console.error('CMS:', error);
    return null;
  }
});

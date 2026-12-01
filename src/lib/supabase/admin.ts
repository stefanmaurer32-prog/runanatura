
import 'server-only';

import { createClient } from '@supabase/supabase-js';

/**
 * RUNA NATURA
 *
 * Geschützte Supabase-Serververbindung.
 *
 * Ausschliesslich für serverseitige Funktionen.
 * Niemals in Client-Komponenten importieren.
 */

export function createAdminClient() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL;

  const supabaseSecretKey =
    process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_URL fehlt.'
    );
  }

  if (!supabaseSecretKey) {
    throw new Error(
      'SUPABASE_SECRET_KEY fehlt.'
    );
  }

  return createClient(
    supabaseUrl,
    supabaseSecretKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      },
      global: {
        fetch: (url, options) =>
          fetch(url, {
            ...options,
            cache: 'no-store'
          })
      }
    }
  );
}

import { cache } from 'react';
import { redirect } from 'next/navigation';

import { createClient } from './supabase/server';

export const getRunaMember = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data, error: roleError } = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  if (roleError || !data || !['member', 'admin', 'superadmin'].includes(data.role)) return null;

  return { supabase, user, role: data.role as 'member' | 'admin' | 'superadmin' };
});

export async function requireRunaMember() {
  const member = await getRunaMember();
  if (!member) redirect('/mitglieder/anmelden');
  return member;
}

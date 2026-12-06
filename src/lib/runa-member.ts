import { cache } from 'react';
import { redirect } from 'next/navigation';

import { hasOAuthAuthentication } from './account-mfa';
import { getMemberAuthOrigin } from './runa-registration';
import { createClient } from './supabase/server';

export const getRunaMember = cache(async () => {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data, error: roleError } = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  if (roleError) return null;
  if (data && ['member', 'admin', 'superadmin'].includes(data.role)) {
    if (data.role !== 'member') {
      const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError || hasOAuthAuthentication(assurance?.currentAuthenticationMethods)) return null;
    }
    return { supabase, user, role: data.role as 'member' | 'admin' | 'superadmin' };
  }
  if (!data && user.email_confirmed_at && getMemberAuthOrigin()) {
    const { error } = await supabase.rpc('activate_runa_registration');
    if (error) return null;
    const { data: granted } = await supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
    if (granted?.role === 'member') {
      return { supabase, user, role: 'member' as const };
    }
  }
  return null;
});

export async function requireRunaMember() {
  const member = await getRunaMember();
  if (!member) redirect('/mitglieder/anmelden');
  return member;
}

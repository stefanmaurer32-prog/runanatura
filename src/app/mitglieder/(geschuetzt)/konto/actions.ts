'use server';

import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../lib/runa-member';
import { profileFields, validBirthday } from './profile-fields';

export async function saveProfile(form: FormData) {
  const { supabase, user } = await requireRunaMember();
  const updates: Record<string, string | null> = {};
  for (const field of profileFields) {
    const value = form.get(field.name);
    if (typeof value !== 'string' || value.trim().length > field.max || /[\r\n\u0000]/u.test(value)) {
      redirect('/mitglieder/konto?meldung=ungueltig');
    }
    updates[field.name] = value.trim() || null;
  }

  const birthday = form.get('birth_date');
  if (birthday !== null) {
    if (typeof birthday !== 'string' || (birthday !== '' && !validBirthday(birthday))) {
      redirect('/mitglieder/konto?meldung=ungueltig');
    }
    updates.birth_date = birthday || null;
  }

  const { data, error } = await supabase.from('profiles').update(updates).eq('id', user.id).select('id').maybeSingle();
  redirect('/mitglieder/konto?meldung=' + (!error && data ? 'gespeichert' : 'fehler'));
}

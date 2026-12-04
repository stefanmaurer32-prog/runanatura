'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireRunaMember } from '../../../../lib/runa-member';
import { developmentId } from '../../../../lib/runa-development-plan';
import { growthPath,journalKinds,journalMoods } from '../../../../lib/runa-growth';
import { calendarDateKey } from '../../../../lib/zurich-calendar';

function finish(status: string): never {
  revalidatePath(growthPath);
  redirect(growthPath+'?meldung='+status+'#tagebuch');
}

const clean = (field: FormDataEntryValue|null)=>typeof field==='string' ? field.trim() : '';

export async function saveJournal(id: string,form: FormData) {
  const {supabase,user} = await requireRunaMember();
  const kind = clean(form.get('kind'));
  const day = clean(form.get('day'));
  const title = clean(form.get('title'));
  const note = clean(form.get('note'));
  const mood = clean(form.get('mood'));
  const parsed = new Date(day+'T12:00:00Z');
  if ((id&&!developmentId(id))||!Object.hasOwn(journalKinds,kind)
    || !/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==day
    || day<'1900-01-01'||day>calendarDateKey(new Date())||!title||title.length>140||note.length>2500
    || (mood && !Object.hasOwn(journalMoods,mood))) finish('eingaben');
  const values = {kind,title,note,recorded_on:day,mood:mood||null};
  const result = id
    ? await supabase.from('runa_growth_journal').update(values).eq('id',id).eq('user_id',user.id).select('id').maybeSingle()
    : await supabase.from('runa_growth_journal').insert(values).select('id').maybeSingle();
  finish(result.error||!result.data ? 'fehler' : 'gespeichert');
}

export async function deleteJournal(id: string) {
  const {supabase,user} = await requireRunaMember();
  if (!developmentId(id)) finish('eingaben');
  const {data,error} = await supabase.from('runa_growth_journal').delete().eq('id',id).eq('user_id',user.id).select('id').maybeSingle();
  finish(error||!data ? 'fehler' : 'entfernt');
}

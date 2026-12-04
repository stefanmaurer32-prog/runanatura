'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdminSectionUser } from '../../../../lib/admin-section-user';
import { developmentId } from '../../../../lib/runa-development-plan';
import { awardAdminPath,growthMetrics } from '../../../../lib/runa-growth';

const value = (form: FormData,key: string)=>String(form.get(key)??'').trim();

function finish(code: string): never {
  revalidatePath(awardAdminPath);
  redirect(awardAdminPath+'?meldung='+code);
}

export async function saveAwardRule(id: string,revision: number,form: FormData) {
  const {supabase} = await requireAdminSectionUser();
  const title=value(form,'title'),message=value(form,'message'),symbol=value(form,'symbol'),metric=value(form,'metric');
  const threshold=Number(value(form,'threshold'));
  if ((id&&(!developmentId(id)||revision<1))||!title||title.length>90||!message||message.length>220
    || symbol.length>12||!Object.hasOwn(growthMetrics,metric)||!Number.isInteger(threshold)||threshold<1||threshold>10000) finish('eingaben');
  const fields = {title,message,symbol,metric,threshold,active:form.get('active')==='on'};
  const result = id
    ? await supabase.from('runa_growth_award_rules').update({...fields,revision:revision+1}).eq('id',id).eq('revision',revision).select('id').maybeSingle()
    : await supabase.from('runa_growth_award_rules').insert(fields).select('id').maybeSingle();
  finish(result.error ? 'fehler' : result.data ? 'gespeichert' : 'konflikt');
}

export async function deleteAwardRule(id: string,revision: number) {
  const {supabase} = await requireAdminSectionUser();
  if (!developmentId(id)||revision<1) finish('eingaben');
  const {data,error} = await supabase.from('runa_growth_award_rules').delete().eq('id',id).eq('revision',revision).select('id').maybeSingle();
  finish(error?.code==='23503' ? 'vergeben' : error ? 'fehler' : data ? 'entfernt' : 'konflikt');
}

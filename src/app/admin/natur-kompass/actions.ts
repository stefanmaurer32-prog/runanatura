'use server';

import { redirect } from 'next/navigation';
import { compassCanPublish, compassSlugValid, readCompass, type CompassDefinition } from '../../../lib/compass-definition';
import { isAudioUuid, requireAudioAdmin } from '../../../lib/runa-audio';
import { audiences, compassDraftTable } from '../../../lib/runa-compass';

const root='/admin/natur-kompass';
const revisionOk=(revision: number)=>Number.isSafeInteger(revision) && revision>0 && revision<2147483647;

function go(slug: string, message: string): never {
  redirect(`${root}/${slug}?meldung=${message}`);
}

export async function createCompass(form: FormData) {
  const { supabase }=await requireAudioAdmin();
  const slug=form.get('slug');
  const title=form.get('title');
  const from=form.get('from');
  if (!compassSlugValid(slug) || typeof title!=='string' || !title.trim() || title.trim().length>120) redirect(root+'?meldung=ungueltig');

  const blank: CompassDefinition={
    title:title.trim(),subtitle:'',intro:'',closing:'',image:'',button:'Kompass starten',resultLimit:3,
    questions:[],themes:[],goals:[],recommendations:[]
  };
  let definition=blank;
  if (compassSlugValid(from)) {
    const {data,error}=await supabase.from(compassDraftTable).select('definition').eq('slug',from).maybeSingle();
    const original=readCompass(data?.definition);
    if (error || !original) redirect(root+'?meldung=fehler');
    definition={...original,title:title.trim()};
  }

  const {error}=await supabase.from(compassDraftTable).insert({slug,definition});
  if (error) redirect(root+'?meldung='+(error.code==='23505' ? 'doppelt' : 'fehler'));
  go(slug,'gespeichert');
}

export async function saveCompass(slug: string, revision: number, form: FormData) {
  const {supabase}=await requireAudioAdmin();
  if (!compassSlugValid(slug) || !revisionOk(revision)) redirect(root);
  const raw=form.get('definition');
  const audience=form.get('audience');
  const pkg=form.get('package');
  if (typeof raw!=='string' || new TextEncoder().encode(raw).length>145000
    || typeof audience!=='string' || !Object.hasOwn(audiences,audience) || (audience==='package' && !isAudioUuid(pkg))) go(slug,'ungueltig');

  let definition;
  try { definition=readCompass(JSON.parse(raw)); } catch { go(slug,'ungueltig'); }
  if (!definition) go(slug,'ungueltig');
  const {data,error}=await supabase.from(compassDraftTable).update({
    definition,audience,package_id:audience==='package'?pkg:null,
    in_navigation:form.get('navigation')==='on',on_home:form.get('home')==='on',revision:revision+1
  }).eq('slug',slug).eq('revision',revision).select('slug').maybeSingle();
  go(slug,error?'fehler':data?'gespeichert':'konflikt');
}

export async function publishCompass(slug: string, revision: number, form: FormData) {
  const {supabase}=await requireAudioAdmin();
  if (!compassSlugValid(slug) || !revisionOk(revision)) redirect(root);
  const operation=form.get('operation');
  if (operation!=='publish' && operation!=='hide') go(slug,'ungueltig');
  if (operation==='publish') {
    const {data:draft,error}=await supabase.from(compassDraftTable).select('definition')
      .eq('slug',slug).eq('revision',revision).maybeSingle();
    const def=readCompass(draft?.definition);
    if (error) go(slug,'fehler');
    if (!def || !compassCanPublish(def)) go(slug,'unvollstaendig');
  }
  const {data,error}=await supabase.rpc('runa_publish_compass',{p_slug:slug,p_revision:revision,p_visible:operation==='publish'});
  go(slug,error?'fehler':!data?'konflikt':operation==='publish'?'veroeffentlicht':'deaktiviert');
}

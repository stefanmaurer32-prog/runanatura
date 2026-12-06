import 'server-only';

import { readCompassAlignment } from './compass-alignment';
import { cache } from 'react';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { compassHref, compassSlugValid, readCompass, type CompassDefinition, type CompassDestination } from './compass-definition';
import { createClient } from './supabase/server';
import { createAdminClient } from './supabase/admin';
import { getRunaMember } from './runa-member';
import { getCourseCatalogue, isMaterialSlug } from './runa-courses';
import { listPlayableAudio, requireAudioAdmin } from './runa-audio';
import { formatPrice, getPublicOffers } from './public-offers';

export const audiences = { public: 'Öffentlich', members: 'Nur für Mitglieder', package: 'Nur mit bestimmtem Paket' } as const;
export type CompassAudience = keyof typeof audiences;
export type CompassRecord = {
  slug: string;
  audience: CompassAudience;
  definition: CompassDefinition;
  package_id: string | null;
  in_navigation: boolean;
  on_home: boolean;
};
export type CompassDraft = CompassRecord & { revision: number };
export type CompassPublication = CompassRecord & { source_revision: number; visible: boolean };
export const compassDraftTable = 'runa_compass_drafts';
export const compassPublicationTable = 'runa_compass_publications';
const fields = 'slug,definition,audience,package_id,in_navigation,on_home';

function publicClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, opts) => fetch(url, { ...opts, cache: 'no-store' }) }
  });
}

export { compassHref } from './compass-definition';

export async function getPublishedCompass(slug: string) {
  if (!compassSlugValid(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from(compassPublicationTable)
    .select(`${fields},visible,source_revision`).eq('slug',slug).eq('visible',true).maybeSingle();
  if (error) throw error;
  if (!data || !readCompass(data.definition)) return null;
  return data as CompassPublication;
}

export async function publicCompassLinkOptions(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase.from(compassPublicationTable)
    .select('slug,title:definition->>title').eq('audience', 'public').eq('visible', true).order('slug');
  if (error) return null;
  return data.flatMap(row => compassSlugValid(row.slug) && typeof row.title === 'string' && row.title.trim()
    ? [{ href: compassHref(row.slug), title: row.title }] : []);
}

export const publicCompassFeatures = cache(async () => {
  try {
    const { data, error } = await publicClient().from(compassPublicationTable)
      .select('slug,title:definition->>title,subtitle:definition->>subtitle,home_alignment:definition->>homeAlignment,in_navigation,on_home')
      .eq('audience','public').eq('visible',true).or('in_navigation.eq.true,on_home.eq.true').order('slug');
    if (error) throw error;
    return data.flatMap(row=>compassSlugValid(row.slug) && typeof row.title==='string' && row.title.trim() ? [{
      href:compassHref(row.slug),title:row.title,subtitle:typeof row.subtitle==='string' ? row.subtitle : '',
      navigation:row.in_navigation === true,home:row.on_home === true,homeAlignment:readCompassAlignment(row.home_alignment)
    }] : []);
  } catch {
    return [];
  }
});

const staticPages = new Set(['/naturatelier','/wegbegleitung','/seelenschwestern-kreis','/kontakt','/ueber-runa-natura']);

export async function compassEditorTargets() {
  const {supabase}=await requireAudioAdmin();
  const [pages,offers,courses,audio,packages]=await Promise.all([
    supabase.from('cms_published_pages').select('slug').order('slug'),
    getPublicOffers().catch(()=>[]),
    supabase.from('runa_course_publications').select('slug,title,is_workbook').eq('visible',true).order('title'),
    supabase.from('runa_audio_entries').select('id,title').eq('visible',true).eq('lifecycle','active')
      .not('uploaded_at','is',null).or(`release_at.is.null,release_at.lte.${new Date().toISOString()}`).order('title'),
    supabase.from('runa_membership_packages').select('id,name').eq('listed',true).order('name')
  ]);
  const publicPaths=[...new Set([...staticPages,...(pages.data??[]).map(item=>'/'+item.slug)])]
    .filter(path=>/^\/[a-z0-9-]+$/i.test(path));
  return {
    page:publicPaths.map(path=>({value:path,label:path})),
    offer:offers.map(item=>({value:item.slug,label:item.title})),
    course:(courses.data??[]).filter(item=>!item.is_workbook).map(item=>({value:item.slug,label:item.title})),
    workbook:(courses.data??[]).filter(item=>item.is_workbook).map(item=>({value:item.slug,label:item.title})),
    audio:(audio.data??[]).map(item=>({value:item.id,label:item.title})),
    package:(packages.data??[]).map(item=>({value:item.id,label:item.name}))
  };
}

async function memberOfferDestinations(rules: CompassDefinition['recommendations']) {
  const ids=(kind: 'course'|'audio'|'package')=>[...new Set(rules.filter(rule=>rule.kind===kind).map(rule=>rule.reference))];
  const courseIds=[...new Set(rules.filter(rule=>rule.kind==='course'||rule.kind==='workbook').map(rule=>rule.reference))].filter(isMaterialSlug);
  const audioIds=ids('audio'), packageIds=ids('package')
    .filter(id=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id));
  if (!courseIds.length && !audioIds.length && !packageIds.length) return {};

  const admin=createAdminClient();
  const member=await getRunaMember();
  const [courses,courseRules,audio,packages,courseAccess,audioAccess,assignments,linkedCourses,linkedAudio]=await Promise.all([
    courseIds.length ? admin.from('runa_course_publications').select('slug,is_workbook').in('slug',courseIds).eq('visible',true) : null,
    courseIds.length ? admin.from('runa_course_access_settings').select('slug,price_rappen,package_only').in('slug',courseIds) : null,
    audioIds.length ? admin.from('runa_audio_entries').select('id,price_rappen,package_only,sound_track_id,runa_sound_tracks(reviewed,stored,paid)').in('id',audioIds)
      .eq('visible',true).eq('lifecycle','active').not('uploaded_at','is',null)
      .or(`release_at.is.null,release_at.lte.${new Date().toISOString()}`)
      .overrideTypes<Array<{
        id:string; price_rappen:number; package_only:boolean; sound_track_id:string|null;
        runa_sound_tracks:{reviewed:boolean;stored:boolean;paid:boolean}|null;
      }>,{merge:false}>() : null,
    packageIds.length ? admin.from('runa_membership_packages').select('id,price_rappen').in('id',packageIds).eq('listed',true) : null,
    member && courseIds.length ? getCourseCatalogue(member).catch(()=>[]) : [],
    member && audioIds.length ? listPlayableAudio(member).catch(()=>new Set<string>()) : new Set<string>(),
    member && packageIds.length ? member.supabase.from('runa_membership_assignments').select('package_id')
      .eq('user_id',member.user.id).in('package_id',packageIds).is('revoked_at',null).lte('starts_at',new Date().toISOString())
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`) : null,
    courseIds.length ? admin.from('runa_membership_courses').select('slug,runa_membership_packages!inner(listed)')
      .in('slug',courseIds).eq('runa_membership_packages.listed',true) : null,
    audioIds.length ? admin.from('runa_membership_audio').select('entry_id,runa_membership_packages!inner(listed)')
      .in('entry_id',audioIds).eq('runa_membership_packages.listed',true) : null
  ]);
  const availableCourses=new Map(courses?.data?.map(row=>[row.slug,row]));
  const prices=new Map(courseRules?.data?.map(row=>[row.slug,row]));
  const clips=new Map(audio?.data?.filter(row=>{
    if (!row.sound_track_id) return true;
    const track=row.runa_sound_tracks;
    return track?.reviewed && track.stored && (track.paid || (!row.package_only && row.price_rappen===0));
  }).map(row=>[row.id,row]));
  const packs=new Map(packages?.data?.map(row=>[row.id,row]));
  const activePackages=new Set(assignments?.data?.map(row=>row.package_id));
  const allowedCourses=new Set(courseAccess.filter(row=>row.can_open).map(row=>row.slug));
  const destinations:Record<string,CompassDestination>={};

  for (const rule of rules) {
    const reference=rule.reference;
    const course=rule.kind==='course' || rule.kind==='workbook' ? availableCourses.get(reference) : null;
    const clip=rule.kind==='audio'?clips.get(reference):null;
    const pack=rule.kind==='package'?packs.get(reference):null;
    if (!course && !clip && !pack) continue;
    if (course && courseRules?.error) continue;
    if (rule.kind==='workbook' && !course?.is_workbook) continue;
    const settings=course?prices.get(reference):null;
    const price=settings?.price_rappen ?? clip?.price_rappen ?? pack?.price_rappen ?? 0;
    const unlocked=course?allowedCourses.has(reference):clip?audioAccess.has(reference):activePackages.has(reference);
    const packageOnly=settings?.package_only || clip?.package_only;
    if (packageOnly && !unlocked && !(course
      ? linkedCourses?.data?.some(link=>link.slug===reference)
      : linkedAudio?.data?.some(link=>link.entry_id===reference))) continue;
    const href=course ? '/mitglieder/kursmaterial/'+reference : clip ? '/mitglieder/audiothek' : '/mitglieder/mitgliedschaften';
    const orderPath='/mitglieder/bestellungen/anfragen?art='+(course?'course':rule.kind)+'&angebot='+reference;
    destinations[rule.id]={
      href:unlocked || price===0 || packageOnly ? href : orderPath,
      label:unlocked ? 'Im Mitgliederbereich öffnen' : rule.label.trim() || (price>0?'Angebot anfragen':course?.is_workbook?'Arbeitsbuch entdecken':'Mehr erfahren'),
      price:price>0&&!unlocked?formatPrice(price/100):undefined,
      unlocked
    };
  }
  return destinations;
}

export async function compassDestinations(definition: CompassDefinition): Promise<Record<string, CompassDestination>> {
  const rules=definition.recommendations.filter(r=>r.enabled && r.reference);
  const paths=[...new Set(rules.filter(r=>r.kind==='page').map(r=>r.reference))]
    .filter(url=>/^\/[a-z0-9-]+$/i.test(url)).map(url=>url.slice(1));
  const [pages, offers, destinations] = await Promise.all([
    paths.length ? publicClient().from('cms_published_pages').select('slug').in('slug',paths) : null,
    rules.some(r=>r.kind==='offer') ? getPublicOffers().catch(()=>[]) : [],
    memberOfferDestinations(rules).catch(()=>({} as Record<string,CompassDestination>))
  ]);
  const published=new Set([...staticPages,...(pages?.data?.map(page=>'/'+page.slug)??[])]);
  for (const rule of rules) {
    if (rule.kind==='page' && published.has(rule.reference)) {
      destinations[rule.id]={href:rule.reference,label:rule.label};
    }
    if (rule.kind==='offer') {
      const offer=offers.find(item=>item.slug===rule.reference);
      if (!offer) continue;
      const next=process.env.BOOKING_ENABLED==='true' && offer.booking_enabled
        ? offer.sessions.find(session=>session.booking_state==='open' && Date.parse(session.starts_at)>Date.now()) : null;
      destinations[rule.id]={
        href:next ? '/buchen/'+next.id : '/angebote/'+offer.slug,
        label:rule.label.trim() || (next ? 'Termin buchen' : 'Mehr erfahren'),
        price:formatPrice(next ? next.price : offer.price)
      };
    }
  }
  return destinations;
}

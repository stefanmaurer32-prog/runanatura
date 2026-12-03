import 'server-only';

import { redirect } from 'next/navigation';
import { getRunaMember, requireRunaMember } from './runa-member';

export type MaterialContent = { title: string; summary: string; text: string };
export const materialLimits = { title: 120, summary: 360, text: 16000 };

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type Draft = { slug: string; title: string; summary: string; body: string; revision: number };
type Publication = { slug: string; title: string; summary: string; body: string; visible: boolean; published_at: string; version: number };

const drafts = 'runa_course_drafts';
const publications = 'runa_course_publications';
const progress = 'runa_course_progress';
const draftFields = 'slug,title,summary,body,revision';
const publicationFields = 'slug,title,summary,body,visible,published_at,version';

export async function requireCourseAdmin() {
  const member = await getRunaMember();
  if (!member) redirect('/admin/login');
  if (member.role === 'member') redirect('/mitglieder/kursmaterial');
  return member;
}

export function isMaterialSlug(value: unknown): value is string {
  return typeof value === 'string' && (value === 'naturimpuls' || /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value));
}

function readText(value: FormDataEntryValue | null, limit: number) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized.length <= limit ? normalized : null;
}

export function parseMaterialContent(form: FormData): MaterialContent | null {
  const title = readText(form.get('title'), materialLimits.title);
  const summary = readText(form.get('summary'), materialLimits.summary);
  const text = readText(form.get('text'), materialLimits.text);
  return title && summary !== null && text ? { title, summary, text } : null;
}

function materialContent(row: Pick<Draft, 'title' | 'summary' | 'body'>): MaterialContent {
  return { title: row.title, summary: row.summary, text: row.body };
}

function readAdminMaterial(draft: Draft, publication: Publication | null) {
  return {
    slug: draft.slug,
    revision: draft.revision,
    draft: materialContent(draft),
    published: publication ? materialContent(publication) : null,
    publishedAt: publication?.published_at,
    visible: publication?.visible ?? false,
    hasUnpublishedChanges: draft.title !== publication?.title || draft.summary !== publication?.summary || draft.body !== publication?.body
  };
}

export async function listAdminMaterials({ supabase }: Member) {
  const [draftResult, publishedResult] = await Promise.all([
    supabase.from(drafts).select(draftFields).order('created_at', { ascending: false }),
    supabase.from(publications).select(publicationFields)
  ]);
  if (draftResult.error || publishedResult.error) throw draftResult.error ?? publishedResult.error;
  const bySlug = new Map(publishedResult.data.map(publication => [publication.slug, publication]));
  return draftResult.data.map(draft => readAdminMaterial(draft, bySlug.get(draft.slug) ?? null));
}

export async function getAdminMaterial({ supabase }: Member, slug: string) {
  const [draftResult, publishedResult] = await Promise.all([
    supabase.from(drafts).select(draftFields).eq('slug', slug).maybeSingle(),
    supabase.from(publications).select(publicationFields).eq('slug', slug).maybeSingle()
  ]);
  if (draftResult.error || publishedResult.error) throw draftResult.error ?? publishedResult.error;
  return draftResult.data ? readAdminMaterial(draftResult.data, publishedResult.data) : null;
}

export async function saveMaterialDraft({ supabase }: Member, slug: string, revision: number | null, content: MaterialContent) {
  const fields = { title: content.title, summary: content.summary, body: content.text };
  if (revision === null) {
    const { error } = await supabase.from(drafts).insert({ slug, ...fields });
    if (!error) return true;
    if (error.code !== '23505') throw error;
    const existing = await supabase.from(drafts).select('title,summary,body').eq('slug', slug).maybeSingle();
    if (existing.error) throw existing.error;
    return existing.data?.title === fields.title && existing.data.summary === fields.summary && existing.data.body === fields.body;
  }

  const { data, error } = await supabase.from(drafts).update({ ...fields, revision: revision + 1 })
    .eq('slug', slug).eq('revision', revision).select('slug').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function setMaterialPublication({ supabase }: Member, slug: string, revision: number, publish: boolean) {
  const { data, error } = await supabase.rpc('runa_set_course_publication', { p_slug: slug, p_revision: revision, p_publish: publish });
  if (error) throw error;
  return data === true;
}

export async function listVisibleMaterials({ supabase, user }: Member) {
  const [materials, completed] = await Promise.all([
    supabase.from(publications).select('slug,title,summary,version').eq('visible', true).order('published_at', { ascending: false }).order('slug'),
    supabase.from(progress).select('slug,version').eq('user_id', user.id)
  ]);
  if (materials.error || completed.error) throw materials.error ?? completed.error;
  const versions = new Map(completed.data.map(row => [row.slug, row.version]));
  return materials.data.map(row => ({
    slug: row.slug,
    content: { title: row.title, summary: row.summary },
    completed: versions.get(row.slug) === row.version
  }));
}

export async function getVisibleMaterial({ supabase, user }: Member, slug: string) {
  const [material, completed] = await Promise.all([
    supabase.from(publications).select(publicationFields).eq('visible', true).eq('slug', slug).maybeSingle(),
    supabase.from(progress).select('version').eq('user_id', user.id).eq('slug', slug).maybeSingle()
  ]);
  if (material.error || completed.error) throw material.error ?? completed.error;
  if (!material.data) return null;
  return {
    content: materialContent(material.data),
    version: material.data.version,
    completed: completed.data?.version === material.data.version
  };
}

export async function setMaterialCompletion({ supabase }: Member, slug: string, version: number, completed: boolean) {
  const result = await supabase.rpc('runa_set_course_progress', { p_slug: slug, p_version: version, p_completed: completed });
  if (result.error) throw result.error;
  return result.data === true;
}

export async function downloadCourseMaterial(slug: string, filename = `runa-kursmaterial-${slug}.txt`) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  if (!isMaterialSlug(slug)) return new Response('Material nicht gefunden', { status: 404, headers });

  try {
    const { data, error } = await member.supabase.from(publications).select('title,summary,body')
      .eq('visible', true).eq('slug', slug).maybeSingle();
    if (error) throw error;
    if (!data) return new Response('Material nicht gefunden', { status: 404, headers });
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
    return new Response([data.title, data.summary, data.body].filter(Boolean).join('\n\n'), { headers });
  } catch (error) {
    console.error('[RUNA NATURA] Kursmaterial-Download fehlgeschlagen', error);
    return new Response('Der Download ist vorübergehend nicht verfügbar.', { status: 503, headers });
  }
}

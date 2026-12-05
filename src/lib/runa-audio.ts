import 'server-only';

import { redirect } from 'next/navigation';
import { getRunaMember, requireRunaMember } from './runa-member';
import { isAudioUuid, type RecordingFormat } from './meditation-format';
import type { AudioFilters, AudioLifecycle } from './audio-admin-filters';
import { parseZurichLocalTime } from './zurich-local-time';

export const AUDIO_TITLE_LIMIT = 140;
export const AUDIO_AUTHOR_LIMIT = 100;
export const AUDIO_DESCRIPTION_LIMIT = 700;
export const INSIGHT_EMBED_LIMIT = 4500;
export { AUDIO_UPLOAD_LIMIT, isAudioId, isAudioUuid } from './meditation-format';
export const COVER_UPLOAD_LIMIT = 2 * 1024 * 1024;
export const AUDIO_BUCKET = 'meditations';

export type AudioEntry = {
  id: string;
  kind: 'insight' | RecordingFormat;
  title: string;
  author: string;
  description: string;
  source_url: string | null;
  widget_url: string | null;
  audio_key: string | null;
  visible: boolean;
  uploaded_at: string | null;
  revision: number;
  category_id: string | null;
  duration_seconds: number | null;
  cover_key: string | null;
  release_at: string | null;
  price_rappen: number;
  package_only: boolean;
  sound_track_id: string | null;
};

export type ManagedAudioEntry = AudioEntry & { lifecycle: AudioLifecycle; created_at: string };

type AudioMetadata = Pick<AudioEntry, 'title' | 'author' | 'description' | 'category_id'>;
export type AudioCategory = { id: string; name: string };
type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type AudioSource = { kind: 'insight'; sourceUrl: string | null; widgetUrl: string } | { kind: RecordingFormat; audioKey: string; duration: number; soundTrackId?: string };
const entryFields = 'id, kind, title, author, description, source_url, widget_url, audio_key, visible, uploaded_at, revision, category_id, cover_key, duration_seconds, release_at, price_rappen, package_only, sound_track_id';
const managedEntryFields = `${entryFields}, lifecycle, created_at` as const;
const entries = 'runa_audio_entries';

export function isAudioAdmin(member: Awaited<ReturnType<typeof getRunaMember>>): member is Member & { role: 'admin' | 'superadmin' } {
  return member?.role === 'admin' || member?.role === 'superadmin';
}

export async function requireAudioAdmin() {
  const member = await getRunaMember();
  if (!member) redirect('/admin/login');
  if (!isAudioAdmin(member)) redirect('/mitglieder/audiothek');
  return member;
}

function readText(value: FormDataEntryValue | null, limit: number) {
  if (value === null) return '';
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length <= limit ? trimmed : null;
}

export function readAudioMetadata(form: FormData, suggestedTitle = ''): AudioMetadata | null {
  const title = readText(form.get('title'), AUDIO_TITLE_LIMIT);
  const author = readText(form.get('author'), AUDIO_AUTHOR_LIMIT);
  const description = readText(form.get('description'), AUDIO_DESCRIPTION_LIMIT);
  if (title === null || author === null || description === null) return null;

  const resolvedTitle = title || suggestedTitle.trim();
  if (!resolvedTitle || resolvedTitle.length > AUDIO_TITLE_LIMIT) return null;
  const categoryId = form.get('category');
  if (categoryId !== null && categoryId !== '' && !isAudioUuid(categoryId)) return null;
  return { title: resolvedTitle, author, description, category_id: categoryId || null };
}

function readHttpsUrl(value: string, allowedHosts: string[]) {
  if (!value || value.length > 1600 || /[\s\\\u0000-\u001f]/u.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowedHosts.includes(url.hostname)) return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

export function readInsightEmbed(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || value.length > INSIGHT_EMBED_LIMIT) return null;
  const input = value.trim();
  let source = input;
  let suggestedTitle = '';

  if (input.startsWith('<')) {
    const frame = input.match(/^<iframe\s+([^<>]+)>\s*<\/iframe\s*>$/i);
    if (!frame) return null;
    const attributes = frame[1];
    const sources = [...attributes.matchAll(/(?:^|\s)src\s*=\s*(["'])([^"'<>]+)\1/gi)];
    if (sources.length !== 1) return null;
    source = sources[0][2].replace(/&amp;/gi, '&');
    suggestedTitle = attributes.match(/(?:^|\s)title\s*=\s*(["'])([^"'<>]*)\1/i)?.[2]
      .replace(/^Insight Timer Embed:\s*/i, '').replace(/&amp;/gi, '&') ?? '';
  }

  const url = readHttpsUrl(source, ['widgets.insighttimer.com']);
  if (!url || !/^\/(publisher|track|playlist|course|retreat)\/[a-zA-Z0-9_.-]{1,180}\/?$/.test(url.pathname)) return null;
  url.searchParams.set('track-event', 'false');
  if (url.href.length > 1800) return null;
  return { widgetUrl: url.toString(), suggestedTitle };
}

export function readInsightSource(value: FormDataEntryValue | null, widgetUrl: string) {
  const [, widgetKind, widgetId] = new URL(widgetUrl).pathname.split('/');
  if (value === null || (typeof value === 'string' && !value.trim())) {
    return widgetKind === 'playlist' ? `https://insighttimer.com/playlists/${widgetId}` : null;
  }
  if (typeof value !== 'string') return undefined;

  const url = readHttpsUrl(value.trim(), ['insighttimer.com', 'www.insighttimer.com']);
  if (!url) return undefined;
  const path = url.pathname.replace(/^\/[a-z]{2}(?=\/)/i, '').replace(/\/$/, '');
  const matchingPaths: Record<string, boolean> = {
    track: /^\/[\w.-]+\/(guided-meditations|gefuehrte-meditation)\/[\w.-]+$/i.test(path)
      && path.split('/').at(-1) === widgetId,
    playlist: path === `/playlists/${widgetId}`,
    publisher: /^\/(?:meditationslehrer\/)?[\w.-]+$/i.test(path),
    course: /^\/meditation-courses\/[\w.-]+$/i.test(path),
    retreat: /^\/retreat\/[\w.-]+$/i.test(path)
  };
  return matchingPaths[widgetKind] ? url.toString() : undefined;
}

export function needsTrackLink(widgetUrl: string | null, sourceUrl: string | null) {
  return Boolean(widgetUrl?.startsWith('https://widgets.insighttimer.com/track/') && !readInsightSource(sourceUrl, widgetUrl));
}

export async function listAudioEntries({ supabase }: Member, allowDrafts = false, focus?: string) {
  let query = supabase.from(entries).select(entryFields).order('created_at', { ascending: false }).order('id', { ascending: false });
  if (!allowDrafts) query = query.eq('visible', true).or(`release_at.is.null,release_at.lte.${new Date().toISOString()}`);
  if (focus) query = query.eq('id', focus).eq('lifecycle', 'active');
  const { data, error } = await query;
  if (error) throw error;
  return data as AudioEntry[];
}

export type CourseAudioChoice = {
  id: string;
  title: string;
  category: string | null;
  status: 'visible' | 'draft' | 'scheduled';
  access: 'member' | 'purchase' | 'package';
};

export async function listCourseAudioChoices(member: Member) {
  const { supabase } = member;
  const categories = new Map((await listAudioCategories(member).catch(() => []))
    .map(category => [category.id, category.name]));
  const choices: CourseAudioChoice[] = [];
  const batchSize = 200;
  const now = Date.now();
  while (true) {
    const { data, error } = await supabase.from(entries).select('id,title,visible,release_at,category_id,price_rappen,package_only')
      .eq('lifecycle', 'active').order('title').order('id').range(choices.length, choices.length + batchSize - 1);
    if (error) throw error;
    choices.push(...data.map((entry): CourseAudioChoice => ({
      id: entry.id, title: entry.title,
      category: categories.get(entry.category_id) ?? null,
      access: entry.package_only ? 'package' : entry.price_rappen > 0 ? 'purchase' : 'member',
      status: !entry.visible ? 'draft' : entry.release_at && Date.parse(entry.release_at) > now ? 'scheduled' : 'visible'
    })));
    if (data.length < batchSize) return choices;
  }
}

export async function getCourseAudioTitles({ supabase }: Member, ids: string[]) {
  const titles = new Map<string, string>();
  const now = new Date().toISOString();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await supabase.from(entries).select('id,title').in('id', ids.slice(offset, offset + 100))
      .eq('lifecycle', 'active').eq('visible', true).or(`release_at.is.null,release_at.lte.${now}`);
    if (error) throw error;
    for (const row of data) titles.set(row.id, row.title);
  }
  return titles;
}

const audioPageSize = 24;

export async function listManagedAudio({ supabase }: Member, filters: AudioFilters, now: number) {
  let query = supabase.from(entries).select(managedEntryFields, { count: 'exact' });
  const time = new Date(now).toISOString();

  switch (filters.view) {
    case 'archiv': query = query.eq('lifecycle', 'archived'); break;
    case 'papierkorb': query = query.eq('lifecycle', 'trash'); break;
    case 'entwuerfe': query = query.eq('lifecycle', 'active').eq('visible', false); break;
    case 'geplant': query = query.eq('lifecycle', 'active').eq('visible', true).gt('release_at', time); break;
    case 'veroeffentlicht':
      query = query.eq('lifecycle', 'active').eq('visible', true).or(`release_at.is.null,release_at.lte.${time}`);
      break;
    default: query = query.neq('lifecycle', 'trash');
  }
  if (filters.query) {
    const title = filters.query.replace(/[\\%_]/g, '\\$&');
    query = query.ilike('title', `%${title}%`);
  }
  if (filters.category === 'ohne') query = query.is('category_id', null);
  else if (isAudioUuid(filters.category)) query = query.eq('category_id', filters.category);
  if (filters.access === 'kostenlos') query = query.eq('price_rappen', 0).eq('package_only', false);
  if (filters.access === 'kostenpflichtig') query = query.gt('price_rappen', 0);
  if (filters.access === 'paket') query = query.eq('package_only', true);

  const from = parseZurichLocalTime(filters.from ? filters.from + 'T00:00' : null);
  if (from) query = query.gte('created_at', from);
  if (filters.until) {
    const tomorrow = new Date(Date.parse(filters.until + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
    const exclusiveEnd = parseZurichLocalTime(tomorrow + 'T00:00');
    if (exclusiveEnd) query = query.lt('created_at', exclusiveEnd);
  }

  const start = (filters.page - 1) * audioPageSize;
  const { data, error, count } = await query.order('created_at', { ascending: false })
    .order('id', { ascending: false }).range(start, start + audioPageSize - 1);
  if (error && error.code !== 'PGRST103') throw error;
  return { entries: (data ?? []) as ManagedAudioEntry[], pages: Math.max(1, Math.ceil((count ?? 0) / audioPageSize)) };
}

export async function getAudioEntry({ supabase }: Member, id: string, allowDraft = false) {
  let query = supabase.from(entries).select(managedEntryFields).eq('id', id);
  if (!allowDraft) query = query.eq('visible', true).or(`release_at.is.null,release_at.lte.${new Date().toISOString()}`);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data as ManagedAudioEntry | null;
}

export async function createAudioEntry(member: Member, id: string, metadata: AudioMetadata, source: AudioSource) {
  const fields = {
    ...metadata,
    kind: source.kind,
    source_url: source.kind === 'insight' ? source.sourceUrl : null,
    widget_url: source.kind === 'insight' ? source.widgetUrl : null,
    audio_key: source.kind === 'insight' ? null : source.audioKey,
    duration_seconds: source.kind === 'insight' ? null : source.duration,
    sound_track_id: source.kind === 'insight' ? null : source.soundTrackId ?? null
  };
  const { error } = await member.supabase.from(entries).insert({ id, ...fields });
  if (!error) return true;
  if (error.code !== '23505') throw error;

  const existing = await getAudioEntry(member, id, true);
  return existing !== null && existing.kind === fields.kind && existing.title === fields.title
    && existing.author === fields.author && existing.description === fields.description
    && existing.category_id === fields.category_id && existing.source_url === fields.source_url && existing.widget_url === fields.widget_url && existing.audio_key === fields.audio_key
    && (existing.sound_track_id ?? null) === fields.sound_track_id;
}

export async function confirmAudioUpload({ supabase }: Member, id: string, key: string) {
  const { data, error } = await supabase.rpc('runa_confirm_audio_upload', { p_id: id, p_key: key });
  if (error) throw error;
  return data === true;
}

export async function editAudioEntry({ supabase }: Member, id: string, revision: number, metadata: AudioMetadata & { price_rappen: number; package_only: boolean; release_at: string | null }, sourceUrl?: string | null) {
  const { data, error } = await supabase.from(entries).update({
    ...metadata, ...(sourceUrl === undefined ? {} : { source_url: sourceUrl }), revision: revision + 1
  }).eq('id', id).eq('revision', revision).eq('lifecycle', 'active').select('id').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function setAudioVisibility({ supabase }: Member, id: string, revision: number, visible: boolean) {
  const { data, error } = await supabase.from(entries).update({ visible, revision: revision + 1 })
    .eq('id', id).eq('revision', revision).eq('lifecycle', 'active').neq('visible', visible).select('id').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function listAudioCategories({ supabase }: Member) {
  const { data, error } = await supabase.from('runa_audio_categories').select('id,name').order('name');
  if (error) throw error;
  return data as AudioCategory[];
}

export async function listAudioEntitlements({ supabase, user }: Member, admin = false) {
  let query = supabase.from('runa_audio_entitlements').select('entry_id,email');
  if (!admin) query = query.eq('user_id', user.id);
  const { data, error } = await query;
  if (error) throw error;
  return data as { entry_id: string; email: string }[];
}

export async function listPlayableAudio({ supabase }: Member, id?: string) {
  const { data, error } = await supabase.rpc('runa_playable_audio', id ? { p_entry: id } : {});
  if (error) throw error;
  return new Set<string>((data as { entry_id: string }[]).map(row => row.entry_id));
}

export async function canPlayAudio(member: Member, entry: AudioEntry) {
  if ((!entry.price_rappen && !entry.package_only) || isAudioAdmin(member)) return true;
  return (await listPlayableAudio(member, entry.id)).has(entry.id);
}

export async function replaceAudioAsset({ supabase }: Member, id: string, revision: number,
  key: string, kind: RecordingFormat | 'cover', duration: number | null
) {
  const { error, data } = await supabase.rpc('runa_replace_audio_asset', {
    p_id: id, p_revision: revision, p_key: key, p_kind: kind, p_duration_seconds: duration
  });
  if (error) throw error;
  return data === true;
}

export async function moveAudioEntry({ supabase }: Member, id: string, revision: number, operation: 'archive' | 'trash' | 'restore') {
  const targets: Record<typeof operation, AudioLifecycle> = { archive: 'archived', trash: 'trash', restore: 'active' };
  const allowed: Record<typeof operation, AudioLifecycle[]> = {
    archive: ['active'], trash: ['active', 'archived'], restore: ['archived', 'trash']
  };
  const { data, error } = await supabase.from(entries)
    .update({ lifecycle: targets[operation], visible: false, release_at: null, revision: revision + 1 })
    .eq('id', id).eq('revision', revision).in('lifecycle', allowed[operation]).select('id').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function removeAudioCover({ supabase }: Member, id: string, revision: number) {
  const { data, error } = await supabase.from(entries).update({ cover_key: null, revision: revision + 1 })
    .eq('id', id).eq('revision', revision).eq('lifecycle', 'active').select('id').maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function duplicateAudioEntry(member: Member, id: string, revision: number, copyId: string) {
  const entry = await getAudioEntry(member, id, true);
  if (!entry || entry.revision !== revision || entry.lifecycle === 'trash' || (entry.audio_key && !entry.uploaded_at)) return false;

  const storage = member.supabase.storage.from(AUDIO_BUCKET);
  for (const key of [entry.audio_key, entry.cover_key]) {
    if (!key) continue;
    const target = `audiothek/${copyId}/${key.split('/').at(-1)}`;
    const { error } = await storage.copy(key, target);
    if (error && !(await storage.exists(target)).data) throw error;
  }

  const { data, error } = await member.supabase.rpc('runa_duplicate_audio_entry', {
    p_original: id, p_revision: revision, p_copy: copyId
  });
  if (error) throw error;
  return data === true;
}

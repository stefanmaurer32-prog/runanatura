import 'server-only';

import { redirect } from 'next/navigation';
import { requireRunaMember } from './runa-member';

export const MAX_POST_TITLE = 120;
export const MAX_POST_BODY = 2000;
export const MAX_REPLY_BODY = 1000;
export const MAX_DISPLAY_NAME = 60;
export const groupLimits = { title: 80, description: 320 };
export const THREADS_PER_PAGE = 24;

type RunaMember = Awaited<ReturnType<typeof requireRunaMember>>;
type Reply = { id: string; post_id: string; author: string; body: string; hidden: boolean; created_at: string };
type Post = Omit<Reply, 'post_id'> & { title: string; group_slug: string | null };
export type CommunityGroup = { slug: string; title: string; description: string; archived: boolean; revision: number; joined: boolean };

const dateFormatter = new Intl.DateTimeFormat('de-CH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Zurich'
});

export function formatCommunityDate(value: string) {
  return dateFormatter.format(new Date(value));
}

export function parseCommunityGroup(value: unknown) {
  return typeof value === 'string' && value.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : null;
}

export function parseCommunityPage(value: unknown) {
  return typeof value === 'string' && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

function recordId(value: FormDataEntryValue | null) {
  return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value) ? value : null;
}

function readText(value: FormDataEntryValue | null, limit: number) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length <= limit ? text : null;
}

export async function requireCommunityAdmin() {
  const member = await requireRunaMember();
  if (member.role === 'member') redirect('/mitglieder/community');
  return member;
}

export async function listCommunityGroups(member: RunaMember) {
  const [{ data: groups, error }, { data: membership, error: membershipError }] = await Promise.all([
    member.supabase.from('runa_community_groups').select('slug,title,description,archived,revision').order('archived').order('title'),
    member.supabase.from('runa_community_memberships').select('group_slug').eq('user_id', member.user.id)
  ]);
  if (error || membershipError) throw error ?? membershipError;
  const joined = new Set(membership?.map(row => row.group_slug));
  return (groups ?? []).map(group => ({ ...group, joined: joined.has(group.slug) })) as CommunityGroup[];
}

export async function getCommunityThreads(member: RunaMember, moderation: boolean, group: string | null, page: number) {
  const start = (page - 1) * THREADS_PER_PAGE;
  let query = member.supabase.from('runa_community_posts').select('id,group_slug,author,title,body,hidden,created_at');
  if (!moderation) {
    query = query.eq('hidden', false);
    query = group ? query.eq('group_slug', group) : query.is('group_slug', null);
  }
  const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(start, start + THREADS_PER_PAGE);
  if (error) throw error;
  const posts = (data as Post[]).slice(0, THREADS_PER_PAGE);
  if (!posts.length) return { posts: [], more: false };

  let repliesQuery = member.supabase.from('runa_community_replies').select('id,post_id,author,body,hidden,created_at')
    .in('post_id', posts.map(post => post.id));
  if (!moderation) repliesQuery = repliesQuery.eq('hidden', false);
  const { data: replies, error: replyError } = await repliesQuery.order('created_at').order('id');
  if (replyError) throw replyError;

  const repliesByPost = new Map<string, Reply[]>();
  for (const reply of replies as Reply[]) {
    const list = repliesByPost.get(reply.post_id) ?? [];
    list.push(reply);
    repliesByPost.set(reply.post_id, list);
  }
  return {
    posts: posts.map(post => ({ ...post, replies: repliesByPost.get(post.id) ?? [] })),
    more: data.length > THREADS_PER_PAGE
  };
}

export async function writeCommunityContent(member: RunaMember, form: FormData, group: string | null, reply: boolean) {
  const id = recordId(form.get('request'));
  const body = readText(form.get('body'), reply ? MAX_REPLY_BODY : MAX_POST_BODY);
  if (!id || !body) return 'invalid';

  const post = reply ? recordId(form.get('post')) : null;
  const title = reply ? null : readText(form.get('title'), MAX_POST_TITLE);
  if (reply ? !post : !title) return 'invalid';

  const { error } = reply
    ? await member.supabase.from('runa_community_replies').insert({ id, post_id: post, body })
    : await member.supabase.from('runa_community_posts').insert({ id, title, body, group_slug: group });
  if (error?.code === '42501' || error?.code === '23503') return reply ? 'thread-unavailable' : 'group-unavailable';
  if (error?.code === '23505') return 'duplicate';
  if (error) throw error;
  return reply ? 'reply-added' : 'post-added';
}

export async function changeGroupMembership(member: RunaMember, group: string, join: boolean) {
  const membership = { group_slug: group, user_id: member.user.id };
  const { error } = join
    ? await member.supabase.from('runa_community_memberships').insert(membership)
    : await member.supabase.from('runa_community_memberships').delete().match(membership);
  if (error?.code === '42501' || error?.code === '23503') return 'group-unavailable';
  if (error && error.code !== '23505') throw error;
  return join ? 'group-joined' : 'group-left';
}

export async function getCommunityDisplayName(member: RunaMember) {
  const { data, error } = await member.supabase.from('runa_community_profiles').select('display_name')
    .eq('user_id', member.user.id).maybeSingle();
  if (error) throw error;
  return data?.display_name ?? '';
}

export async function saveCommunityDisplayName(member: RunaMember, value: FormDataEntryValue | null) {
  const name = readText(value, MAX_DISPLAY_NAME);
  if (!name) return 'invalid';
  const { error } = await member.supabase.from('runa_community_profiles').insert({ display_name: name });
  if (!error) return 'profile-saved';
  if (error.code !== '23505') throw error;
  const updated = await member.supabase.from('runa_community_profiles').update({ display_name: name })
    .eq('user_id', member.user.id).select('display_name').single();
  if (updated.error) throw updated.error;
  return 'profile-saved';
}

export async function moderateCommunityRecord(member: RunaMember, form: FormData) {
  const target = form.get('target');
  const id = recordId(form.get('id'));
  const operation = form.get('operation');
  if (!id || (target !== 'post' && target !== 'reply') || (operation !== 'hide' && operation !== 'show')) return 'invalid';

  const table = target === 'post' ? 'runa_community_posts' : 'runa_community_replies';
  const { data, error } = await member.supabase.from(table).update({ hidden: operation === 'hide' }).eq('id', id).select('id').maybeSingle();
  if (error) throw error;
  return data ? `${target}-${operation}` : 'thread-unavailable';
}

export async function manageCommunityGroup(member: RunaMember, form: FormData) {
  const operation = form.get('operation');
  const table = 'runa_community_groups';
  if (operation === 'new-group') {
    const title = readText(form.get('title'), groupLimits.title);
    const description = readText(form.get('description'), groupLimits.description);
    const slug = title && parseCommunityGroup(title.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
      .replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    if (!title || !slug || description === null) return 'invalid';
    const { error } = await member.supabase.from(table).insert({ slug, title, description });
    if (error?.code === '23505') return 'group-exists';
    if (error) throw error;
    return 'group-added';
  }

  const slug = parseCommunityGroup(form.get('group'));
  const revision = Number(form.get('revision'));
  if (!slug || !Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647) return 'invalid';
  if (operation === 'archive-group' || operation === 'reopen-group') {
    const archived = operation === 'archive-group';
    const { data, error } = await member.supabase.from(table).update({ archived, revision: revision + 1 })
      .eq('slug', slug).eq('revision', revision).neq('archived', archived).select('slug').maybeSingle();
    if (error) throw error;
    if (!data) return 'group-conflict';
    return archived ? 'group-archived' : 'group-reopened';
  }

  if (operation !== 'edit-group') return 'invalid';
  const title = readText(form.get('title'), groupLimits.title);
  const description = readText(form.get('description'), groupLimits.description);
  if (!title || description === null) return 'invalid';
  const { data, error } = await member.supabase.from(table).update({ title, description, revision: revision + 1 })
    .eq('slug', slug).eq('revision', revision).select('slug').maybeSingle();
  if (error) throw error;
  return data ? 'group-saved' : 'group-conflict';
}

import 'server-only';

import { isDeepStrictEqual } from 'node:util';
import { redirect } from 'next/navigation';
import { getRunaMember, requireRunaMember } from './runa-member';
import { courseAudioIds, courseCurriculumByteLimit, courseDocuments, courseMaterialText, courseStudyTime, readCourseCurriculum, selectCoursePrintChapters, type CourseChapter, type CourseLesson } from './course-curriculum';
import { courseFileReferences, courseFileTypes, courseImageReferences, coursePageMediaReferences, type CourseFileReference, type CoursePageMediaField } from './course-media-references';
import type { CourseAccessWindow } from './course-access-window';
import { getCourseAudioTitles } from './runa-audio';
import { readCourseDetails, type CourseDetails } from './course-details';

export type MaterialContent = { title: string; summary: string; text: string; chapters: CourseChapter[] | null; workbook: boolean; details: CourseDetails };
export const materialLimits = { title: 120, summary: 360, text: 16000 };

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type MaterialRow = { title: string; summary: string; body: string; curriculum: unknown; is_workbook: boolean; details: unknown };
type Draft = MaterialRow & { slug: string; revision: number; is_template: boolean };
type Publication = MaterialRow & { visible: boolean; published_at: string; version: number };

const drafts = 'runa_course_drafts';
const draftVersions = 'runa_course_draft_versions';
const releaseSchedule = 'runa_course_release_schedule';
const publications = 'runa_course_publications';
const progress = 'runa_course_progress';
const favorites = 'runa_course_favorites';
const readingPositions = 'runa_course_reading_positions';
const contentFields = 'title,summary,body,curriculum,is_workbook,details';
const draftFields = `slug,revision,is_template,${contentFields}` as const;
const publicationFields = `slug,visible,published_at,version,${contentFields}` as const;
const scheduleFields = 'slug,version_id,release_at,failed_at';

export type CourseReleaseSchedule = { slug: string; version_id: number; release_at: string; failed_at: string | null };

export async function requireCourseAdmin() {
  const member = await getRunaMember();
  if (!member) redirect('/admin/login');
  if (member.role === 'member') redirect('/mitglieder/kursmaterial');
  return member;
}

type CourseCatalogueItem = {
  slug: string;
  title: string;
  summary: string;
  is_course: boolean;
  is_workbook: boolean;
  price_rappen: number;
  package_only: boolean;
  can_open: boolean;
  package_names: string[];
  details: unknown;
};

export async function getCourseCatalogue({ supabase }: Member, slug?: string) {
  const { data, error } = await supabase.rpc('runa_course_catalog', slug ? { p_slug: slug } : {});
  if (error) throw error;
  return data as CourseCatalogueItem[];
}

export type LinkableWorkbook = { slug: string; title: string };

export async function listLinkableWorkbooks({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.from(drafts).select('slug,title')
    .eq('is_workbook', true).eq('is_template', false).neq('slug', slug).order('title');
  if (error) throw error;
  return data as LinkableWorkbook[];
}

export async function getAdminCourseAccess({ supabase }: Member, slug: string) {
  const [rule, grants, linked, windows, start] = await Promise.all([
    supabase.from('runa_course_access_settings').select('price_rappen,package_only,revision').eq('slug', slug).maybeSingle(),
    supabase.from('runa_course_entitlements').select('user_id,email').eq('slug', slug).order('email'),
    supabase.from('runa_membership_courses').select('package_id').eq('slug', slug),
    supabase.from('runa_course_access_windows').select('user_id,email,starts_on,ends_on').eq('slug', slug).order('email'),
    supabase.from('runa_common_course_starts').select('starts_on').eq('slug', slug).maybeSingle()
  ]);
  if (rule.error || grants.error || linked.error) throw rule.error ?? grants.error ?? linked.error;
  return { rule: rule.data, grants: grants.data, linked: linked.data,
    windows: windows.error ? null : windows.data as (CourseAccessWindow & { user_id: string; email: string })[],
    commonStart: start.error ? undefined : start.data?.starts_on ?? null };
}

export async function getUpcomingCourseStart({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.rpc('runa_get_upcoming_course_start', { p_slug: slug }).maybeSingle();
  if (error) throw error;
  return data as { starts_on: string; has_access: boolean } | null;
}

export async function getOwnCourseAccessWindow({ supabase, user }: Member, slug: string) {
  const { data, error } = await supabase.from('runa_course_access_windows').select('starts_on,ends_on')
    .eq('slug', slug).eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data as CourseAccessWindow | null;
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
  const format = form.get('format');
  if (format !== null && format !== 'lesson' && format !== 'workbook') return null;
  const workbook = format === 'workbook';
  const details = readCourseDetails({
    coverImage: form.get('coverImage') ?? '',
    audience: form.get('audience') ?? '',
    prerequisites: form.get('prerequisites') ?? '',
    introVideo: form.get('introVideo') ?? '',
    linkedWorkbook: workbook || !form.get('curriculum') ? '' : form.get('linkedWorkbook') ?? '',
    previewTitle: form.get('previewTitle') ?? '',
    previewText: form.get('previewText') ?? '',
    offerHighlights: form.get('offerHighlights') ?? '',
    offerFlow: form.get('offerFlow') ?? ''
  });
  const input = form.get('curriculum');
  let chapters: CourseChapter[] | null = null;
  if (input !== null && input !== '') {
    if (typeof input !== 'string' || new TextEncoder().encode(input).length > courseCurriculumByteLimit) return null;
    try { chapters = readCourseCurriculum(JSON.parse(input)); } catch { return null; }
    if (!chapters) return null;
  }
  return title && summary !== null && text && details && (!(workbook || details.previewText) || chapters) ? { title, summary, text, chapters, workbook, details } : null;
}

function materialContent(row: MaterialRow): MaterialContent {
  return { title: row.title, summary: row.summary, text: row.body, chapters: readCourseCurriculum(row.curriculum),
    workbook: row.is_workbook === true, details: readCourseDetails(row.details) ?? {} };
}

function sameCourseDetails(a: CourseDetails, b: CourseDetails) {
  return a.coverImage === b.coverImage && a.audience === b.audience
    && a.prerequisites === b.prerequisites && a.introVideo === b.introVideo && a.linkedWorkbook === b.linkedWorkbook
    && a.previewTitle === b.previewTitle && a.previewText === b.previewText
    && a.offerHighlights === b.offerHighlights && a.offerFlow === b.offerFlow;
}

export function sameCourseContent(a: MaterialContent, b: MaterialContent) {
  return a.title === b.title && a.summary === b.summary && a.text === b.text && a.workbook === b.workbook
    && sameCourseDetails(a.details, b.details) && JSON.stringify(a.chapters) === JSON.stringify(b.chapters);
}

function readAdminMaterial(draft: Draft, publication: Publication | null) {
  const draftContent = materialContent(draft);
  const published = publication ? materialContent(publication) : null;
  return {
    slug: draft.slug,
    revision: draft.revision,
    isTemplate: draft.is_template === true,
    draft: draftContent,
    published,
    draftCurriculum: draft.curriculum,
    publishedCurriculum: publication?.curriculum ?? null,
    publishedAt: publication?.published_at,
    visible: publication?.visible ?? false,
    hasUnpublishedChanges: draft.title !== publication?.title || draft.summary !== publication?.summary || draft.body !== publication?.body
      || draft.is_workbook !== publication?.is_workbook
      || !sameCourseDetails(draftContent.details, published?.details ?? {})
      || !isDeepStrictEqual(draft.curriculum, publication?.curriculum ?? null)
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

export type CourseLessonSource = { slug: string; title: string; is_template: boolean };

export async function listCourseLessonSources({ supabase }: Member) {
  const sources: CourseLessonSource[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(drafts).select('slug,title,is_template')
      .not('curriculum', 'is', null).order('title').order('slug').range(offset, offset + pageSize - 1);
    if (error) throw error;
    sources.push(...data);
    if (data.length < pageSize) return sources;
  }
}

export async function getCourseLessonSource({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.from(drafts).select('curriculum').eq('slug', slug).maybeSingle();
  if (error) throw error;
  return data ? readCourseCurriculum(data.curriculum) : null;
}

type CourseProgressSummary = {
  title: string;
  version: number;
  members_with_completions: number;
  members_finished: number;
  lessons: { id: string; title: string; completed: number }[];
};

export async function getAdminCourseProgressSummary({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.rpc('runa_admin_course_progress_summary', { p_slug: slug });
  if (error) throw error;
  return data as CourseProgressSummary | null;
}

const historyPageSize = 15;

export function readMaterialVersionId(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export async function listMaterialVersions({ supabase }: Member, slug: string, before: number | null) {
  const query = supabase.from(draftVersions).select('id,saved_at,title').eq('slug', slug)
    .order('id', { ascending: false }).limit(historyPageSize + 1);
  const { data, error } = await (before === null ? query : query.lt('id', before));
  if (error) throw error;
  const versions = data.slice(0, historyPageSize);
  return { versions, olderThan: data.length > historyPageSize ? versions[historyPageSize - 1].id : null };
}

export async function getMaterialVersion({ supabase }: Member, slug: string, id: number) {
  const { data, error } = await supabase.from(draftVersions).select(`id,saved_at,${contentFields}`)
    .eq('slug', slug).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? { id: data.id, savedAt: data.saved_at, content: materialContent(data), curriculum: data.curriculum as unknown } : null;
}

export async function restoreMaterialVersion({ supabase }: Member, slug: string, revision: number, versionId: number) {
  const { data, error } = await supabase.rpc('runa_restore_course_draft_version', {
    p_slug: slug, p_revision: revision, p_version_id: versionId
  });
  if (error) throw error;
  return data === true;
}

export async function listMaterialReleaseSchedules({ supabase }: Member) {
  const pageSize = 200;
  const schedules: CourseReleaseSchedule[] = [];
  let after: string | undefined;
  for (;;) {
    const query = supabase.from(releaseSchedule).select(scheduleFields).order('slug').limit(pageSize);
    if (after) query.gt('slug', after);
    const { data, error } = await query;
    if (error) throw error;
    const rows: CourseReleaseSchedule[] = data;
    schedules.push(...rows);
    if (rows.length < pageSize) return schedules;
    after = rows[rows.length - 1].slug;
  }
}

export async function listPlannedMaterialVersionTitles({ supabase }: Member, schedules: CourseReleaseSchedule[]) {
  const ids = [...new Set(schedules.map(schedule => schedule.version_id))];
  const batchSize = 100;
  const titles = new Map<number, { slug: string; title: string }>();
  for (let index = 0; index < ids.length; index += batchSize) {
    const { data, error } = await supabase.from(draftVersions).select('id,slug,title')
      .in('id', ids.slice(index, index + batchSize));
    if (error) throw error;
    for (const { id, slug, title } of data) titles.set(id, { slug, title });
  }
  return titles;
}

export async function getMaterialReleaseSchedule({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.from(releaseSchedule).select(scheduleFields).eq('slug', slug).maybeSingle();
  if (error) throw error;
  return data as CourseReleaseSchedule | null;
}

export async function setMaterialReleaseSchedule({ supabase }: Member, slug: string, revision: number, releaseAt: string | null) {
  const { data, error } = await supabase.rpc('runa_set_course_release_schedule', {
    p_slug: slug, p_revision: revision, p_release_at: releaseAt
  });
  if (error) throw error;
  return data === true;
}

export async function checkCourseMedia({ supabase }: Member, chapters: CourseChapter[] | null, {
  firstMissingOnly = false, includeImages = false, coursePage
}: { firstMissingOnly?: boolean; includeImages?: boolean; coursePage?: CourseDetails } = {}) {
  const files = [...courseFileReferences(chapters ?? []), ...(includeImages ? courseImageReferences(chapters ?? []) : [])];
  const referencesByFile = new Map(files.map(file =>
    [`${file.kind}:${file.url}`, { ...file, pageFields: [] as CoursePageMediaField[] }]));
  for (const { kind, url, field } of coursePage ? coursePageMediaReferences(coursePage) : []) {
    const key = `${kind}:${url}`;
    const existing = referencesByFile.get(key);
    if (existing) existing.pageFields.push(field);
    else referencesByFile.set(key, { kind, url, usages: [], pageFields: [field] });
  }
  const referencesToCheck = [...referencesByFile.values()];
  const missing: {
    kind: keyof typeof courseFileTypes;
    url: string;
    type: 'PDF' | 'Video' | 'Bild';
    usages: CourseFileReference['usages'];
    pageFields: CoursePageMediaField[];
  }[] = [];
  let checked = 0;
  const batchSize = 5;
  for (const kind of ['document', 'video', 'image'] as const) {
    const references = referencesToCheck.filter(file => file.kind === kind);
    const { label } = courseFileTypes[kind];
    for (let start = 0; start < references.length; start += batchSize) {
      const batch = references.slice(start, start + batchSize);
      const query = supabase.from('cms_media').select('file_url')
        .eq('folder', 'cms-media').in('file_url', batch.map(file => file.url));
      const { data, error } = await (kind === 'image'
        ? query.like('file_type', 'image/%') : query.eq('file_type', courseFileTypes[kind].mime));
      if (error) throw error;
      checked += batch.length;
      const registered = new Set((data ?? []).map(row => row.file_url));
      for (const { url, usages, pageFields } of batch) {
        if (registered.has(url)) continue;
        missing.push({ kind, url, type: label, usages, pageFields });
        if (firstMissingOnly) return { checked, missing };
      }
    }
  }
  return { checked, missing };
}

export async function saveMaterialDraft({ supabase }: Member, slug: string, revision: number | null, content: MaterialContent, asTemplate = false) {
  const fields = { title: content.title, summary: content.summary, body: content.text, curriculum: content.chapters,
    is_workbook: content.workbook, details: content.details };
  if (revision === null) {
    const { error } = await supabase.from(drafts).insert({ slug, ...fields, ...(asTemplate && { is_template: true }) });
    if (!error) return true;
    if (error.code !== '23505') throw error;
    const existing = await supabase.from(drafts).select(draftFields).eq('slug', slug).maybeSingle();
    if (existing.error) throw existing.error;
    return existing.data?.title === fields.title && existing.data.summary === fields.summary && existing.data.body === fields.body
      && (existing.data.is_template === true) === asTemplate
      && (existing.data.is_workbook === true) === fields.is_workbook
      && sameCourseDetails(readCourseDetails(existing.data.details) ?? {}, fields.details)
      && JSON.stringify(readCourseCurriculum(existing.data.curriculum)) === JSON.stringify(fields.curriculum);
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

export type CourseReadingPosition = { lesson_id: string; opened_at: string };

export async function getCourseReadingPositions({ supabase, user }: Member, slug?: string) {
  const query = supabase.from(readingPositions).select('slug,lesson_id,opened_at').eq('user_id', user.id);
  const { data, error } = await (slug ? query.eq('slug', slug) : query);
  if (error) throw error;
  return new Map((data as (CourseReadingPosition & { slug: string })[]).map(row => [row.slug, row]));
}

export async function recordCourseOpening({ supabase }: Member, slug: string, lessonId: string, version: number) {
  const { error } = await supabase.rpc('runa_record_course_opening', {
    p_slug: slug, p_lesson: lessonId, p_version: version
  });
  if (error) throw error;
}

export function selectCourseReadingLesson(lessons: CourseLesson[], completedIds: Set<string> | undefined, position?: CourseReadingPosition) {
  const previous = position && lessons.find(lesson => lesson.id === position.lesson_id);
  const lastOpened = previous && position
    ? { id: previous.id, title: previous.title, openedAt: position.opened_at }
    : null;
  const next = previous && !completedIds?.has(previous.id) ? previous
    : lessons.find(lesson => !completedIds?.has(lesson.id));
  return { lastOpened, next };
}

export async function listVisibleMaterials(member: Member, includeDownloadDetails = false) {
  const { supabase, user } = member;
  const [catalogue, materials, completed, lessonProgress, positions] = await Promise.all([
    getCourseCatalogue(member),
    supabase.from(publications).select('slug,version,curriculum').eq('visible', true),
    supabase.from(progress).select('slug,version').eq('user_id', user.id),
    supabase.rpc('runa_completed_course_lessons'),
    getCourseReadingPositions(member).catch(() => null)
  ]);
  if (materials.error || completed.error || lessonProgress.error) throw materials.error ?? completed.error ?? lessonProgress.error;
  const versions = new Map(completed.data.map(row => [row.slug, row.version]));
  const completedByCourse = new Map<string, Set<string>>();
  for (const row of lessonProgress.data ?? []) {
    const ids = completedByCourse.get(row.slug) ?? new Set<string>();
    ids.add(row.lesson_id);
    completedByCourse.set(row.slug, ids);
  }
  const published = new Map(materials.data.map(row => [row.slug, row]));
  const items = catalogue.map(item => {
    const row = published.get(item.slug);
    const canOpen = item.can_open && Boolean(row);
    const chapters = canOpen ? readCourseCurriculum(row?.curriculum) : null;
    const lessons = chapters?.flatMap(chapter => chapter.lessons);
    const completedIds = completedByCourse.get(item.slug);
    const reading = lessons ? selectCourseReadingLesson(lessons, completedIds, positions?.get(item.slug)) : null;
    return {
      slug: item.slug,
      content: { title: item.title, summary: item.summary, details: readCourseDetails(item.details) ?? {} },
      canOpen,
      isCourse: item.is_course,
      isWorkbook: item.is_workbook === true,
      documents: includeDownloadDetails && lessons ? courseDocuments(lessons) : [],
      printableChapters: includeDownloadDetails && item.is_workbook === true
        ? (chapters ?? []).filter(chapter => chapter.lessons.length > 0)
          .map(({ id, title }) => ({ id, title }))
        : [],
      price: item.price_rappen,
      packageOnly: item.package_only,
      packageNames: item.package_names,
      completed: canOpen && versions.get(item.slug) === row?.version,
      course: lessons && reading ? {
        total: lessons.length,
        studyTime: courseStudyTime(lessons),
        remainingStudyTime: courseStudyTime(lessons, completedIds),
        completed: lessons.filter(lesson => completedIds?.has(lesson.id)).length,
        lastOpened: reading.lastOpened,
        upcoming: reading.next ? { id: reading.next.id, title: reading.next.title, minutes: reading.next.minutes } : null
      } : null
    };
  });
  return { items, readingAvailable: positions !== null };
}

export async function getVisibleMaterial({ supabase, user }: Member, slug: string, { includeRevisedLessons = false } = {}) {
  const [material, completed] = await Promise.all([
    supabase.from(publications).select(publicationFields).eq('visible', true).eq('slug', slug).maybeSingle(),
    supabase.from(progress).select('version').eq('user_id', user.id).eq('slug', slug).maybeSingle()
  ]);
  if (material.error || completed.error) throw material.error ?? completed.error;
  if (!material.data) return null;
  const content = materialContent(material.data);
  const version = material.data.version;
  const status = content.chapters && includeRevisedLessons
    ? await supabase.rpc('runa_course_lesson_completion_status', { p_slug: slug, p_version: version })
    : null;
  const statuses: { lesson_id: string; completed: boolean }[] | null = status && !status.error ? status.data ?? [] : null;
  const lessons = content.chapters && statuses === null
    ? await supabase.rpc('runa_completed_course_lessons', { p_slug: slug })
    : null;
  if (lessons?.error) throw lessons.error;
  const completedLessons = statuses
    ? statuses.filter(row => row.completed).map(row => row.lesson_id)
    : (lessons?.data ?? []).map((row: { lesson_id: string }) => row.lesson_id);
  return {
    content,
    completedLessons,
    revisedLessons: statuses?.filter(row => !row.completed).map(row => row.lesson_id) ?? [],
    version,
    completed: completed.data?.version === version
  };
}

export async function getVisibleWorkbook({ supabase }: Member, slug: string) {
  const { data, error } = await supabase.from(publications).select(contentFields)
    .eq('slug', slug).eq('visible', true).eq('is_workbook', true).maybeSingle();
  if (error) throw error;
  if (data?.is_workbook !== true) return null;
  const chapters = readCourseCurriculum(data.curriculum);
  return chapters ? { title: data.title, summary: data.summary, text: data.body, chapters } : null;
}

export async function setMaterialCompletion({ supabase }: Member, slug: string, version: number, completed: boolean) {
  const result = await supabase.rpc('runa_set_course_progress', { p_slug: slug, p_version: version, p_completed: completed });
  if (result.error) throw result.error;
  return result.data === true;
}

export async function getCourseFavorites({ supabase, user }: Member, slug?: string) {
  const query = supabase.from(favorites).select('slug').eq('user_id', user.id);
  const { data, error } = await (slug ? query.eq('slug', slug) : query);
  if (error) throw error;
  return new Set(data.map(item => item.slug as string));
}

export async function setCourseFavorite({ supabase, user }: Member, slug: string, favorite: boolean) {
  const { error } = favorite
    ? await supabase.from(favorites).upsert({ slug }, { onConflict: 'user_id,slug', ignoreDuplicates: true })
    : await supabase.from(favorites).delete().eq('user_id', user.id).eq('slug', slug);
  if (error) throw error;
}

export async function downloadCourseMaterial(
  slug: string,
  filename = `runa-kursmaterial-${slug}.txt`,
  { chapterId, lessonId, showSolutions = true }: { chapterId?: string; lessonId?: string; showSolutions?: boolean } = {}
) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  const member = await getRunaMember();
  if (!member) return new Response('Anmeldung erforderlich', { status: 403, headers });
  if (!isMaterialSlug(slug)) return new Response('Material nicht gefunden', { status: 404, headers });

  try {
    const { data, error } = await member.supabase.from(publications).select('title,summary,body,curriculum')
      .eq('visible', true).eq('slug', slug).maybeSingle();
    if (error) throw error;
    if (!data) return new Response('Material nicht gefunden', { status: 404, headers });
    const curriculum = readCourseCurriculum(data.curriculum) ?? [];
    const chapters = selectCoursePrintChapters(curriculum, { chapterId, lessonId });
    if (!chapters) return new Response('Auswahl nicht gefunden', { status: 404, headers });
    headers.set('Content-Type', 'text/plain; charset=utf-8');
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
    const lessons = chapters.flatMap(chapter => chapter.lessons);
    const audioTitles = await getCourseAudioTitles(member, courseAudioIds(lessons)).catch(() => undefined);
    return new Response(courseMaterialText({
      title: data.title, introduction: chapterId === undefined && lessonId === undefined ? [data.summary, data.body] : [],
      chapters, audioTitles, showSolutions
    }), { headers });
  } catch (error) {
    console.error('[RUNA NATURA] Kursmaterial-Download fehlgeschlagen', error);
    return new Response('Der Download ist vorübergehend nicht verfügbar.', { status: 503, headers });
  }
}

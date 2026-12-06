'use server';

import { redirect } from 'next/navigation';
import { copyCourseChapter, courseCurriculumByteLimit, courseCurriculumBytes } from '../../../lib/course-curriculum';
import type { CourseMediaReviewScope } from '../../../lib/course-media-references';
import { readZurichLocalTimeInput, zurichLocalTimeInstants } from '../../../lib/zurich-local-time';

import {
  checkCourseMedia,
  getAdminMaterial,
  getMaterialReleaseSchedule,
  getMaterialVersion,
  getCourseLessonSource,
  isMaterialSlug,
  listCourseLessonSources,
  parseMaterialContent,
  readMaterialVersionId,
  requireCourseAdmin,
  restoreMaterialVersion,
  saveMaterialDraft,
  setMaterialPublication,
  setMaterialReleaseSchedule
} from '../../../lib/runa-courses';

export type SaveMaterialState = { error: string | null; conflict?: true };

export async function inspectCourseMedia(slug: string, scope?: CourseMediaReviewScope, draftRevision?: number) {
  const member = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) return null;
  if (scope === undefined || scope?.kind === 'veroeffentlicht') {
    const course = await getAdminMaterial(member, slug);
    if (scope === undefined && course?.revision !== draftRevision) return 'entwurf-geaendert' as const;
    const content = scope === undefined ? course?.draft
      : course?.visible && course.publishedAt === scope.publishedAt ? course.published : null;
    return content ? checkCourseMedia(member, content.chapters, { includeImages: true, coursePage: content.details }) : null;
  }
  if (!scope || (scope.kind !== 'planung' && scope.kind !== 'verlauf')) return null;
  const versionId = scope.id;
  if (typeof versionId !== 'number'
    || readMaterialVersionId(String(versionId)) === null) return null;
  if (scope.kind === 'planung' && (await getMaterialReleaseSchedule(member, slug))?.version_id !== versionId) return null;
  const version = await getMaterialVersion(member, slug, versionId);
  return version ? checkCourseMedia(member, version.content.chapters, { includeImages: true, coursePage: version.content.details }) : null;
}

export async function readLessonImportSources() {
  const member = await requireCourseAdmin();
  return listCourseLessonSources(member);
}

export async function readLessonImportChapters(slug: string) {
  const member = await requireCourseAdmin();
  return isMaterialSlug(slug) ? getCourseLessonSource(member, slug) : null;
}

export async function saveMaterial(
  slug: string,
  revision: number | null,
  asTemplate: boolean,
  _previous: SaveMaterialState,
  form: FormData
): Promise<SaveMaterialState> {
  const member = await requireCourseAdmin();

  if (!isMaterialSlug(slug) || (revision !== null && (!Number.isSafeInteger(revision) || revision < 1 || revision >= 2147483647))) {
    return { error: 'Das Material konnte nicht zugeordnet werden.' };
  }

  const curriculum = form.get('curriculum');
  if (typeof curriculum === 'string' && courseCurriculumBytes(curriculum) > courseCurriculumByteLimit) {
    return { error: 'Kapitel und Lektionen überschreiten die Speichergrenze. Kürze Inhalte und speichere den Entwurf erneut.' };
  }
  const content = parseMaterialContent(form);
  if (!content) return { error: 'Überprüfe Titel, Kurzbeschreibung, Lerninhalt und Inhaltsblöcke.' };
  if (content.details.linkedWorkbook === slug) return { error: 'Wähle für die Verknüpfung ein anderes Arbeitsbuch.' };

  try {
    const { missing: [missing] } = await checkCourseMedia(member, content.chapters, { firstMissingOnly: true });
    if (missing) {
      const [usage] = missing.usages;
      return { error: `Das ${missing.type} «${usage.label}» in der Lektion «${usage.lesson}» wurde in der Medienbibliothek nicht gefunden. Wähle die Datei erneut aus.` };
    }
    const changed = await saveMaterialDraft(member, slug, revision, content, asTemplate && revision === null);
    if (!changed) {
      return { error: 'Der Entwurf wurde inzwischen geändert. Deine Eingaben sind noch in diesem Tab verfügbar.', conflict: true };
    }
  } catch (error) {
    console.error('[RUNA NATURA] Kursmaterial konnte nicht gespeichert werden', error);
    return { error: 'Der Entwurf konnte nicht gespeichert werden.' };
  }

  redirect(`/admin/kursmaterial/${slug}?meldung=gespeichert`);
}

export async function changeMaterialVisibility(slug: string, revision: number, form: FormData) {
  const member = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect('/admin/kursmaterial');

  const operation = form.get('operation');
  let status = 'konflikt';

  try {
    if (Number.isSafeInteger(revision) && revision > 0 && revision < 2147483647 && (operation === 'publish' || operation === 'hide')) {
      const publish = operation === 'publish';
      if (await setMaterialPublication(member, slug, revision, publish)) status = publish ? 'veroeffentlicht' : 'ausgeblendet';
    }
  } catch (error) {
    console.error('[RUNA NATURA] Sichtbarkeit des Kursmaterials konnte nicht geändert werden', error);
    status = 'fehler';
  }

  redirect(`/admin/kursmaterial/${slug}?meldung=${status}`);
}

export async function restoreVersion(slug: string, revision: number, versionId: number) {
  const member = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect('/admin/kursmaterial');

  let result = 'fassung-konflikt';
  try {
    if (Number.isSafeInteger(revision) && revision > 0 && revision < 2147483647
      && Number.isSafeInteger(versionId) && versionId > 0
      && await restoreMaterialVersion(member, slug, revision, versionId)) {
      result = 'fassung-wiederhergestellt';
    }
  } catch (error) {
    console.error('[RUNA NATURA] Kursfassung konnte nicht wiederhergestellt werden', error);
    result = 'fassung-fehler';
  }

  redirect(`/admin/kursmaterial/${slug}?meldung=${result}`);
}

export async function changeReleaseSchedule(slug: string, revision: number, form: FormData) {
  const member = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) redirect('/admin/kursmaterial');
  const operation = form.get('operation');
  const cancel = operation === 'cancel';
  const entered = operation === 'schedule' ? readZurichLocalTimeInput(form.get('releaseAt')) : null;
  const rawChoice = form.get('releaseChoice');
  const choice = rawChoice === 'first' || rawChoice === 'second' ? rawChoice : undefined;
  const instants = zurichLocalTimeInstants(entered);
  const releaseAt = instants.length === 2 ? (choice ? instants[choice === 'first' ? 0 : 1] : undefined) : instants[0];
  let status = 'freigabe-konflikt';

  if (!cancel && !entered) {
    status = 'freigabe-datum';
  } else if (!cancel && instants.length === 0) {
    status = 'freigabe-zeitwechsel';
  } else if (!cancel && !releaseAt) {
    status = 'freigabe-zeitwahl';
  } else if (releaseAt && Date.parse(releaseAt) <= Date.now()) {
    status = 'freigabe-datum';
  } else if (Number.isSafeInteger(revision) && revision > 0 && revision < 2147483647) {
    try {
      if (await setMaterialReleaseSchedule(member, slug, revision, releaseAt ?? null)) {
        status = cancel ? 'freigabe-aufgehoben' : 'freigabe-geplant';
      }
    } catch (error) {
      console.error('[RUNA NATURA] Geplante Kursfreigabe konnte nicht gespeichert werden', error);
      status = 'freigabe-fehler';
    }
  }
  const query = new URLSearchParams({ meldung: status });
  if (entered && status !== 'freigabe-geplant') {
    query.set('termin', entered);
    if (instants.length === 2 && choice) query.set('zeitwahl', choice);
  }
  redirect(`/admin/kursmaterial/${slug}?${query}#freigabeplanung`);
}

export async function duplicateMaterial(source: string, target: string, expectedRevision: number, asTemplate: boolean) {
  const member=await requireCourseAdmin();
  if (!isMaterialSlug(source)||!isMaterialSlug(target)||source===target||target==='naturimpuls') redirect('/admin/kursmaterial');

  const existing=await getAdminMaterial(member,target);
  const success = asTemplate ? 'vorlage-gespeichert' : 'dupliziert';
  if (existing) {
    if (existing.isTemplate !== asTemplate) redirect(`/admin/kursmaterial/${source}?meldung=kopie-fehler`);
    redirect(`/admin/kursmaterial/${target}?meldung=${success}`);
  }

  const original=await getAdminMaterial(member,source);
  if (!original||original.revision!==expectedRevision) redirect(`/admin/kursmaterial/${source}?meldung=konflikt`);
  const {draft}=original;
  try {
    const suffix = asTemplate ? ' (Vorlage)' : ' (Kopie)';
    const saved=await saveMaterialDraft(member,target,null,{
      ...draft,title:draft.title.slice(0,120-suffix.length).trimEnd()+suffix,
      chapters:draft.chapters?.map(chapter=>copyCourseChapter(chapter))??null
    }, asTemplate);
    if (!saved && (await getAdminMaterial(member,target))?.isTemplate !== asTemplate) {
      throw new Error('Course draft was not duplicated');
    }
  } catch (error) {
    console.error('[RUNA NATURA] Kurs konnte nicht dupliziert werden',error);
    redirect(`/admin/kursmaterial/${source}?meldung=kopie-fehler`);
  }
  redirect(`/admin/kursmaterial/${target}?meldung=${success}`);
}

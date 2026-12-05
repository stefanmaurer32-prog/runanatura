'use server';

import { notFound } from 'next/navigation';
import { isMaterialSlug, requireCourseAdmin } from '../../../../../lib/runa-courses';
import { getAdminCourseParticipants, readParticipantFilters, type ParticipantSearch } from '../../../../../lib/runa-course-participants';

export async function searchParticipants(slug: string, previous: ParticipantSearch, form: FormData): Promise<ParticipantSearch> {
  const admin = await requireCourseAdmin();
  if (!isMaterialSlug(slug)) notFound();
  const filters = readParticipantFilters(form.get('filter-reset') === 'yes' ? {} : {
    suche: form.get('suche'), status: form.get('status'), seite: form.get('seite')
  });
  if (filters.search !== previous.filters.search || filters.state !== previous.filters.state) {
    filters.page = 1;
  }
  const overview = await getAdminCourseParticipants(admin, slug, filters).catch(() => null);
  return { overview, filters };
}

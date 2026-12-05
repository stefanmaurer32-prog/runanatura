import 'server-only';

import type { requireRunaMember } from './runa-member';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
type AccessSource = 'individual' | 'window' | 'scheduled_window' | 'package' | 'scheduled_package';

export type ParticipantOverview = {
  title: string;
  version: number;
  lesson_count: number;
  starts_on: string | null;
  free: boolean;
  total: number;
  lessons: { id: string; title: string; chapter: string; chapter_position: number }[];
  participants: { name: string; email: string; completed: number; completed_lessons: string[]; sources: AccessSource[] }[];
};

export function readParticipantFilters(query: { suche?: unknown; status?: unknown; seite?: unknown }) {
  return {
    search: typeof query.suche === 'string' ? query.suche.trim().slice(0, 120) : '',
    state: query.status === 'offen' || query.status === 'abgeschlossen' ? query.status : 'alle',
    page: typeof query.seite === 'string' && /^[1-9]\d{0,3}$/.test(query.seite) ? Number(query.seite) : 1
  };
}

export type ParticipantFilters = ReturnType<typeof readParticipantFilters>;
export type ParticipantSearch = { overview: ParticipantOverview | null; filters: ParticipantFilters };

export async function getAdminCourseParticipants({ supabase }: Member, slug: string, filters: ReturnType<typeof readParticipantFilters>) {
  const { data, error } = await supabase.rpc('runa_admin_course_participants', {
    p_slug: slug, p_search: filters.search, p_state: filters.state, p_page: filters.page
  });
  if (error) throw error;
  return data as ParticipantOverview | null;
}

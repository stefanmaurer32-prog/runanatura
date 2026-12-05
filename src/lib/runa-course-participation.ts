import 'server-only';

import type { requireRunaMember } from './runa-member';

type Member = Awaited<ReturnType<typeof requireRunaMember>>;
const table = 'runa_course_participation_confirmations';
const fields = 'id,slug,course_version,course_title,participant_name,is_workbook,lesson_count,issued_at';
export const participationPath = '/mitglieder/kursmaterial/teilnahmebestaetigungen';

export type ParticipationConfirmation = {
  id: string;
  slug: string;
  course_version: number;
  course_title: string;
  participant_name: string;
  is_workbook: boolean;
  lesson_count: number;
  issued_at: string;
};

export async function getParticipationConfirmation({ supabase, user }: Member, id: string) {
  const { data, error } = await supabase.from(table).select(fields).eq('user_id', user.id).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as ParticipationConfirmation | null;
}

export async function listParticipationConfirmations({ supabase, user }: Member, page: number) {
  const size = 20;
  const start = (page - 1) * size;
  const { data, count, error } = await supabase.from(table).select(fields, { count: 'exact' }).eq('user_id', user.id)
    .order('issued_at', { ascending: false }).order('id', { ascending: false }).range(start, start + size - 1);
  if (error && error.code !== 'PGRST103') throw error;
  return { confirmations: (data ?? []) as ParticipationConfirmation[], pages: Math.max(1, Math.ceil((count ?? 0) / size)) };
}

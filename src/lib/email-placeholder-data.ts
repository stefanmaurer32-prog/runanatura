import 'server-only';

import type { requireAdminSectionUser } from './admin-section-user';
import type { EmailPlaceholder } from './email-placeholders';

type Database = Awaited<ReturnType<typeof requireAdminSectionUser>>['supabase'];
export const emailPlaceholderColumns = 'id,key,aliases,label,description,source,kind,segments,sample,fixed_value,on_missing,fallback,builtin,archived,revision';

export async function loadEmailPlaceholders(supabase: Database, includeArchived = false) {
  const placeholders: EmailPlaceholder[] = [];
  const pageSize = 200;
  for (let from = 0; ; from += pageSize) {
    const query = supabase.from('runa_email_placeholders').select(emailPlaceholderColumns).order('id').range(from, from + pageSize - 1);
    if (!includeArchived) query.eq('archived', false);
    const { data, error } = await query;
    if (error) throw error;
    placeholders.push(...data as EmailPlaceholder[]);
    if (data.length < pageSize) break;
  }
  return placeholders.sort((a, b) => a.label.localeCompare(b.label, 'de-CH') || a.key.localeCompare(b.key));
}
